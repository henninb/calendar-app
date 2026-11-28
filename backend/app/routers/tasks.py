from __future__ import annotations

import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..crud import (
    apply_patch, assert_exists, duplicate_task_error, find_duplicate_task,
    get_or_404, load_task, TASK_LOAD_OPTIONS,
)
from ..database import get_db
from ..models import Category, Occurrence, OccurrenceStatus, Subtask, Task, TaskStatus
from ..schemas import SubtaskCreate, SubtaskOut, SubtaskUpdate, TaskCreate, TaskOut, TaskUpdate
from ..services.task_generation import spawn_recurring_task

log = logging.getLogger(__name__)

router = APIRouter(prefix="/tasks", tags=["tasks"])


def _update_completed_at(obj: Task | Subtask, new_status: TaskStatus | None) -> None:
    """Set or clear completed_at based on the incoming status transition."""
    if new_status == TaskStatus.done and obj.completed_at is None:
        obj.completed_at = datetime.now(timezone.utc)
    elif new_status is not None and new_status != TaskStatus.done:
        obj.completed_at = None


_TERMINAL = (TaskStatus.done, TaskStatus.cancelled)


def _discard_untouched_successors(db: Session, task: Task) -> None:
    """Delete the recurring successor spawned when `task` was completed/cancelled.

    Called when the task is reopened (e.g. undo). Only successors nobody has
    started working on are removed; anything touched stays put.
    """
    for child in db.query(Task).filter(Task.parent_task_id == task.id).all():
        untouched = child.status == TaskStatus.todo and all(
            s.status == TaskStatus.todo for s in child.subtasks
        )
        if untouched:
            log.info("Removing untouched successor task %d of reopened task %d", child.id, task.id)
            db.delete(child)


def _get_subtask_or_404(db: Session, task_id: int, subtask_id: int) -> Subtask:
    subtask = db.query(Subtask).filter(
        Subtask.id == subtask_id, Subtask.task_id == task_id
    ).first()
    if not subtask:
        raise HTTPException(status_code=404, detail="Subtask not found")
    return subtask


# ── Tasks ─────────────────────────────────────────────────────────────────────

@router.get("", response_model=list[TaskOut])
def list_tasks(
    status: TaskStatus | None = Query(None),
    assignee_id: int | None = Query(None),
    category_id: int | None = Query(None),
    occurrence_id: int | None = Query(None),
    include_archived: bool = Query(False),
    include_terminal: bool = Query(False),
    limit: int = Query(1000, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
) -> list[Task]:
    q = (
        db.query(Task)
        .options(*TASK_LOAD_OPTIONS)
        .order_by(Task.due_date.asc().nullslast(), Task.created_at)
    )
    if not include_archived:
        q = q.filter(Task.is_archived.is_(False))
    if status:
        q = q.filter(Task.status == status)
    elif not include_terminal:
        q = q.filter(Task.status.notin_([TaskStatus.done, TaskStatus.cancelled]))
    if assignee_id:
        q = q.filter(Task.assignee_id == assignee_id)
    if category_id:
        q = q.filter(Task.category_id == category_id)
    if occurrence_id:
        q = q.filter(Task.occurrence_id == occurrence_id)
    return q.offset(offset).limit(limit).all()


@router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(body: TaskCreate, db: Session = Depends(get_db)) -> Task:
    if body.category_id is not None:
        assert_exists(db, Category, body.category_id, "Category not found")
    data = body.model_dump()
    # Auto-populate anchor from due_date when recurrence is set and anchor not given
    if (
        data.get("recurrence") and data["recurrence"] != "none"
        and data.get("due_date")
        and data.get("recurrence_anchor_day") is None
    ):
        data["recurrence_anchor_day"] = data["due_date"].day
        if data["recurrence"] == "yearly" and data.get("recurrence_anchor_month") is None:
            data["recurrence_anchor_month"] = data["due_date"].month
    existing = find_duplicate_task(db, body.title, body.due_date, body.status)
    if existing:
        raise duplicate_task_error(existing)
    task = Task(**data)
    db.add(task)
    try:
        db.flush()
        task_id, task_title = task.id, task.title
        db.commit()
    except IntegrityError:
        # Lost a race with a concurrent identical request — the index is the source of truth.
        db.rollback()
        existing = find_duplicate_task(db, body.title, body.due_date, body.status)
        if existing is None:
            raise
        raise duplicate_task_error(existing)
    log.info("Created task %d (%s)", task_id, task_title)
    return load_task(db, task_id)


@router.get("/{task_id}", response_model=TaskOut)
def get_task(task_id: int, db: Session = Depends(get_db)) -> Task:
    return load_task(db, task_id)


@router.patch("/{task_id}", response_model=TaskOut)
def update_task(task_id: int, body: TaskUpdate, db: Session = Depends(get_db)) -> Task:
    task = load_task(db, task_id)
    changes = body.model_dump(exclude_unset=True)
    new_status = changes.get("status")
    if changes.keys() & {"title", "due_date", "status"}:
        existing = find_duplicate_task(
            db,
            changes.get("title", task.title),
            changes.get("due_date", task.due_date),
            changes.get("status", task.status),
            exclude_id=task.id,
        )
        if existing:
            raise duplicate_task_error(existing)
    was_terminal = task.status in _TERMINAL
    apply_patch(task, changes)
    _update_completed_at(task, new_status)
    if was_terminal and new_status is not None and new_status not in _TERMINAL:
        _discard_untouched_successors(db, task)
    task_title, task_status = task.title, task.status
    # Spawn before commit so the status change and the new task are atomic.
    # Cancelling a recurring task should also advance the chain, not terminate it.
    if new_status in (TaskStatus.done, TaskStatus.cancelled):
        spawn_recurring_task(db, task)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = find_duplicate_task(
            db, changes.get("title", task.title), changes.get("due_date", task.due_date),
            changes.get("status", task.status), exclude_id=task_id,
        )
        if existing is None:
            raise
        raise duplicate_task_error(existing)
    log.info("Updated task %d (%s) → status=%s", task_id, task_title, task_status)
    return load_task(db, task_id)


@router.delete("/{task_id}", status_code=204)
def delete_task(task_id: int, db: Session = Depends(get_db)) -> None:
    task = get_or_404(db, Task, task_id, "Task not found")
    # A task generated from a calendar event is re-created by generate_pending_tasks for any
    # upcoming occurrence that has no task. Skip the occurrence so deleting really removes it.
    if task.occurrence_id is not None:
        occ = db.get(Occurrence, task.occurrence_id)
        if occ is not None and occ.status == OccurrenceStatus.upcoming:
            occ.status = OccurrenceStatus.skipped
            log.info("Skipped occurrence %d after deleting its task %d", occ.id, task.id)
    log.info("Deleted task %d (%s)", task.id, task.title)
    db.delete(task)
    db.commit()


# ── Subtasks ──────────────────────────────────────────────────────────────────

@router.post("/{task_id}/subtasks", response_model=SubtaskOut, status_code=status.HTTP_201_CREATED)
def create_subtask(task_id: int, body: SubtaskCreate, db: Session = Depends(get_db)) -> Subtask:
    get_or_404(db, Task, task_id, "Task not found")
    subtask = Subtask(task_id=task_id, **body.model_dump())
    db.add(subtask)
    db.commit()
    db.refresh(subtask)
    return subtask


@router.patch("/{task_id}/subtasks/{subtask_id}", response_model=SubtaskOut)
def update_subtask(
    task_id: int, subtask_id: int, body: SubtaskUpdate, db: Session = Depends(get_db)
) -> Subtask:
    subtask = _get_subtask_or_404(db, task_id, subtask_id)
    update_data = body.model_dump(exclude_unset=True)
    new_status = update_data.get("status")
    _update_completed_at(subtask, new_status)
    apply_patch(subtask, update_data)
    db.commit()
    db.refresh(subtask)
    return subtask


@router.delete("/{task_id}/subtasks/{subtask_id}", status_code=204)
def delete_subtask(task_id: int, subtask_id: int, db: Session = Depends(get_db)) -> None:
    subtask = _get_subtask_or_404(db, task_id, subtask_id)
    db.delete(subtask)
    db.commit()
