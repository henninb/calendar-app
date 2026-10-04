from __future__ import annotations

import logging
from datetime import date

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import settings
from ..crud import (
    apply_patch, duplicate_task_error, find_duplicate_task, get_or_404,
    load_occurrence, load_task, OCCURRENCE_LOAD_OPTIONS,
)
from ..database import get_db
from ..limiter import limiter
from ..models import Event, Occurrence, OccurrenceStatus, Task, TaskStatus
from ..schemas import GenerateResult, OccurrenceOut, OccurrenceUpdate, TaskOut
from ..services.recurrence import generate_all_occurrences, mark_overdue
from ..services.task_generation import cancel_tasks_for_occurrence, quadrant_from_priority

log = logging.getLogger(__name__)

router = APIRouter(prefix="/occurrences", tags=["occurrences"])


@router.get("", response_model=list[OccurrenceOut])
def list_occurrences(
    start_date: date | None = Query(None),
    end_date: date | None = Query(None),
    status: OccurrenceStatus | None = Query(None),
    category_id: int | None = Query(None),
    event_id: int | None = Query(None),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
) -> list[Occurrence]:
    q = (
        db.query(Occurrence)
        .options(*OCCURRENCE_LOAD_OPTIONS)
        .order_by(Occurrence.occurrence_date)
    )
    if start_date:
        q = q.filter(Occurrence.occurrence_date >= start_date)
    if end_date:
        q = q.filter(Occurrence.occurrence_date <= end_date)
    if status:
        q = q.filter(Occurrence.status == status)
    if event_id:
        q = q.filter(Occurrence.event_id == event_id)
    if category_id:
        q = q.join(Occurrence.event).filter(Event.category_id == category_id)
    return q.offset(offset).limit(limit).all()


@router.get("/{occurrence_id}", response_model=OccurrenceOut)
def get_occurrence(occurrence_id: int, db: Session = Depends(get_db)) -> Occurrence:
    return load_occurrence(db, occurrence_id)


@router.patch("/{occurrence_id}", response_model=OccurrenceOut)
def update_occurrence(
    occurrence_id: int, body: OccurrenceUpdate, db: Session = Depends(get_db)
) -> Occurrence:
    occ = get_or_404(db, Occurrence, occurrence_id, "Occurrence not found")
    changes = body.model_dump(exclude_unset=True)
    new_status = changes.get("status")
    apply_patch(occ, changes)
    if new_status == OccurrenceStatus.skipped:
        cancel_tasks_for_occurrence(db, occ)
    db.commit()
    # Reload with eager joins — db.commit() expires all attributes and the
    # OccurrenceOut schema accesses occ.event.category, causing N+1 lazy loads
    # without an explicit joinedload here.
    occ = load_occurrence(db, occurrence_id)
    log.info("Updated occurrence %d → status=%s", occurrence_id, occ.status)
    return occ


@router.post("/{occurrence_id}/task", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task_from_occurrence(occurrence_id: int, db: Session = Depends(get_db)) -> Task:
    """Create a task linked to this occurrence, or return the existing one if already created."""
    occ = load_occurrence(db, occurrence_id)
    existing = db.query(Task).filter(Task.occurrence_id == occurrence_id).first()
    if existing:
        log.info(
            "Task %d already exists for occurrence %d — returning existing",
            existing.id,
            occurrence_id,
        )
        return load_task(db, existing.id)
    clash = find_duplicate_task(db, occ.event.title, occ.occurrence_date, TaskStatus.todo)
    if clash:
        raise duplicate_task_error(clash)
    task = Task(
        occurrence_id=occ.id,
        title=occ.event.title,
        description=occ.event.description,
        **quadrant_from_priority(occ.event.priority),
        due_date=occ.occurrence_date,
        category_id=occ.event.category_id,
    )
    db.add(task)
    try:
        db.flush()
        task_id = task.id
        db.commit()
    except IntegrityError:
        db.rollback()
        # Concurrent request (e.g. the scheduler) created it first — hand back that one.
        existing = db.query(Task).filter(Task.occurrence_id == occurrence_id).first()
        if existing is None:
            clash = find_duplicate_task(db, occ.event.title, occ.occurrence_date, TaskStatus.todo)
            if clash is None:
                raise
            raise duplicate_task_error(clash)
        return load_task(db, existing.id)
    task = load_task(db, task_id)
    log.info(
        "Created task %d (%s) from occurrence %d (event %d, date %s)",
        task.id,
        task.title,
        occurrence_id,
        occ.event_id,
        occ.occurrence_date,
    )
    return task


@router.delete("/{occurrence_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_occurrence(occurrence_id: int, db: Session = Depends(get_db)) -> None:
    occ = get_or_404(db, Occurrence, occurrence_id, "Occurrence not found")
    log.info("Deleted occurrence %d (event_id=%d, date=%s)", occ.id, occ.event_id, occ.occurrence_date)
    db.delete(occ)
    db.commit()


@router.post("/generate-all", response_model=GenerateResult)
@limiter.limit("10/minute")
def generate_all(
    request: Request,
    lookahead_days: int = Query(settings.occurrence_lookahead_days, ge=1, le=1825),
    db: Session = Depends(get_db),
) -> GenerateResult:
    """Generate occurrences for all active events and mark overdue ones."""
    mark_overdue(db)
    result = generate_all_occurrences(db, lookahead_days)
    return GenerateResult(**result)
