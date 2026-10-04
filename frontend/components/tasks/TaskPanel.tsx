'use client'
import { useState, useEffect, useRef } from 'react'
import { STATUS_OPTIONS, STATUS_LABELS, QUADRANTS, quadrantOf, fmt, localDate, parseHumanMinutes, formatMinutes } from './helpers'
import type { Task, Person, Category, Subtask, TaskStatus, RecurrenceOption } from './helpers'
import TwoMonthPicker from './TwoMonthPicker'

const RECURRENCE_OPTIONS: { value: RecurrenceOption; label: string }[] = [
  { value: 'none',       label: 'One-time' },
  { value: 'daily',      label: 'Daily' },
  { value: 'weekly',     label: 'Weekly' },
  { value: 'biweekly',   label: 'Biweekly' },
  { value: 'monthly',    label: 'Monthly' },
  { value: 'bimonthly',  label: 'Every 2 Months' },
  { value: 'quarterly',  label: 'Every 3 Months' },
  { value: 'semiannual', label: 'Every 6 Months' },
  { value: 'yearly',     label: 'Yearly' },
]

const fieldCls = `w-full px-3 py-2 text-sm rounded-lg
  bg-white dark:bg-slate-800
  border border-slate-200 dark:border-slate-700
  text-slate-800 dark:text-slate-200
  placeholder-slate-400 dark:placeholder-slate-500
  focus:outline-none focus:ring-2 focus:ring-blue-500/50
  transition-shadow`

const labelCls = 'block text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-1.5'

const ANCHOR_RECURRENCES: RecurrenceOption[] = ['monthly', 'bimonthly', 'quarterly', 'semiannual', 'yearly']

interface TaskForm {
  title: string
  description: string
  important: boolean
  urgent: boolean
  status: TaskStatus
  due_date: string
  estimated_minutes_text: string
  assignee_id: number | string
  category_id: number | string
  recurrence: RecurrenceOption
  recurrence_anchor_day: string
  recurrence_anchor_month: string
}

interface SubtaskEditForm {
  title: string
  due_date: string
}

interface SubtaskRowProps {
  sub: Subtask
  taskId: number
  onPatch: (taskId: number, subtaskId: number, data: Partial<Subtask>) => void
  onDelete: (taskId: number, subtaskId: number) => void
  onStartEdit: (sub: Subtask) => void
  isEditing: boolean
  editForm: SubtaskEditForm
  onEditFormChange: (field: keyof SubtaskEditForm, val: string) => void
  onSaveEdit: () => void
  onCancelEdit: () => void
}

function SubtaskRow({ sub, taskId, onPatch, onDelete, onStartEdit, isEditing, editForm, onEditFormChange, onSaveEdit, onCancelEdit }: SubtaskRowProps) {
  if (isEditing) {
    return (
      <div className="flex items-center gap-2 flex-wrap p-2 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-blue-500/30">
        <input
          autoFocus
          value={editForm.title}
          onChange={e => onEditFormChange('title', e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') onSaveEdit(); if (e.key === 'Escape') onCancelEdit() }}
          className={`${fieldCls} flex-1 min-w-[140px]`}
        />
        <input
          type="date"
          value={editForm.due_date}
          onChange={e => onEditFormChange('due_date', e.target.value)}
          className={`${fieldCls} w-auto`}
        />
        <button onClick={onSaveEdit} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 text-white hover:bg-emerald-400 transition-colors">Save</button>
        <button onClick={onCancelEdit} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors">Cancel</button>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 group/sub transition-colors">
      <input
        type="checkbox"
        checked={sub.status === 'done'}
        onChange={e => onPatch(taskId, sub.id, { status: e.target.checked ? 'done' : 'todo' })}
        className="w-4 h-4 rounded accent-emerald-500 cursor-pointer flex-shrink-0"
      />
      <span
        className={`flex-1 text-sm leading-snug
          ${sub.status === 'done' ? 'line-through text-slate-400 dark:text-slate-500' : 'text-slate-700 dark:text-slate-300'}`}
      >
        {sub.title}
      </span>
      <div className="flex items-center gap-1 flex-shrink-0">
        <button
          onClick={() => onStartEdit(sub)}
          aria-label={`Edit subtask: ${sub.title}`}
          title="Edit subtask"
          className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-blue-500 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors text-sm"
        >✎</button>
        <button
          onClick={() => onDelete(taskId, sub.id)}
          aria-label={`Delete subtask: ${sub.title}`}
          title="Delete subtask"
          className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors text-sm"
        >✕</button>
      </div>
    </div>
  )
}

interface TaskPanelProps {
  open: boolean
  mode: 'create' | 'edit'
  task: Task | null
  onClose: () => void
  onCreateTask: (payload: Partial<Task>) => Promise<void>
  onUpdateTask: (id: number, payload: Partial<Task>) => Promise<void>
  persons: Person[]
  categories: Category[]
  onPatchSubtask: (taskId: number, subtaskId: number, data: Partial<Subtask>) => void
  onAddSubtask: (taskId: number, title: string) => Promise<void>
  onDeleteSubtask: (taskId: number, subtaskId: number) => void
}

export default function TaskPanel({
  open, mode, task, onClose,
  onCreateTask, onUpdateTask,
  persons, categories,
  onPatchSubtask, onAddSubtask, onDeleteSubtask,
}: TaskPanelProps) {
  const isCreate = mode === 'create'
  const [pickerOpen, setPickerOpen]     = useState(false)
  const dueDateBtnRef                 = useRef<HTMLButtonElement>(null)
  const [form, setForm]                 = useState<TaskForm>({ title: '', description: '', important: true, urgent: false, status: 'todo', due_date: '', estimated_minutes_text: '', assignee_id: '', category_id: '', recurrence: 'none', recurrence_anchor_day: '', recurrence_anchor_month: '' })
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('')
  const [editingSubtask, setEditingSubtask]   = useState<number | null>(null)
  const [editSubForm, setEditSubForm]         = useState<SubtaskEditForm>({ title: '', due_date: '' })
  const [saving, setSaving]             = useState(false)
  // Synchronous guard: `saving` state updates too late to stop a fast double-click
  // from firing two create requests (which spawned twin recurring chains).
  const savingRef                       = useRef(false)
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    if (isCreate) {
      setForm({ title: '', description: '', important: true, urgent: false, status: 'todo', due_date: localDate(), estimated_minutes_text: '', assignee_id: '', category_id: '', recurrence: 'none', recurrence_anchor_day: '', recurrence_anchor_month: '' })
    } else if (task) {
      setForm({
        title:                  task.title ?? '',
        description:            task.description ?? '',
        important:              task.important ?? true,
        urgent:                 task.urgent ?? false,
        status:                 task.status ?? 'todo',
        due_date:               task.due_date ?? '',
        estimated_minutes_text: formatMinutes(task.estimated_minutes) ?? '',
        assignee_id:            task.assignee_id ?? '',
        category_id:            task.category_id ?? '',
        recurrence:             (task.recurrence as RecurrenceOption) ?? 'none',
        recurrence_anchor_day:  task.recurrence_anchor_day != null ? String(task.recurrence_anchor_day) : '',
        recurrence_anchor_month: task.recurrence_anchor_month != null ? String(task.recurrence_anchor_month) : '',
      })
    }
    setNewSubtaskTitle('')
    setEditingSubtask(null)
  }, [open, task, isCreate])

  useEffect(() => {
    if (open) setTimeout(() => titleRef.current?.focus(), 50)
  }, [open])

  useEffect(() => {
    if (!open) return
    function handle(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handle)
    return () => document.removeEventListener('keydown', handle)
  }, [open, onClose])

  function set<K extends keyof TaskForm>(field: K, value: TaskForm[K]) {
    setForm(p => ({ ...p, [field]: value }))
  }

  async function handleSave() {
    if (!form.title.trim()) { titleRef.current?.focus(); return }
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true)
    const anchorDay = form.recurrence_anchor_day ? parseInt(form.recurrence_anchor_day, 10) : null
    const anchorMonth = form.recurrence_anchor_month ? parseInt(form.recurrence_anchor_month, 10) : null
    const payload: Partial<Task> = {
      title:                   form.title.trim(),
      description:             form.description || null,
      important:               form.important,
      urgent:                  form.urgent,
      status:                  form.status,
      due_date:                form.due_date || null,
      estimated_minutes:       parseHumanMinutes(String(form.estimated_minutes_text)),
      assignee_id:             form.assignee_id ? parseInt(String(form.assignee_id), 10) : null,
      category_id:             form.category_id ? parseInt(String(form.category_id), 10) : null,
      recurrence:              form.recurrence,
      recurrence_anchor_day:   anchorDay,
      recurrence_anchor_month: anchorMonth,
    }
    try {
      if (isCreate) {
        await onCreateTask(payload)
      } else {
        await onUpdateTask(task!.id, payload)
      }
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  async function handleAddSubtask() {
    const title = newSubtaskTitle.trim()
    if (!title || !task?.id) return
    await onAddSubtask(task.id, title)
    setNewSubtaskTitle('')
  }

  function startEditSubtask(sub: Subtask) {
    setEditingSubtask(sub.id)
    setEditSubForm({ title: sub.title, due_date: sub.due_date ?? '' })
  }

  async function saveEditSubtask() {
    if (!editingSubtask || !task?.id) return
    await onPatchSubtask(task.id, editingSubtask, {
      title:    editSubForm.title.trim(),
      due_date: editSubForm.due_date || null,
    })
    setEditingSubtask(null)
  }

  const sortedSubtasks = task?.subtasks
    ? [...task.subtasks].sort((a, b) => a.order - b.order)
    : []

  return (
    <>
      <div
        className={`fixed inset-0 bg-black/40 dark:bg-black/60 z-40 transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />

      <div
        className={`fixed top-0 right-0 h-full w-[480px] max-w-full z-50
          bg-white dark:bg-slate-900
          border-l border-slate-200 dark:border-slate-700/60
          shadow-2xl flex flex-col
          transition-transform duration-300 ease-in-out
          ${open ? 'translate-x-0' : 'translate-x-full'}`}
        onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>) => {
          if (isCreate && e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'TEXTAREA' && (e.target as HTMLElement).tagName !== 'BUTTON') {
            handleSave()
          }
        }}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-700/60 flex-shrink-0">
          <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">
            {isCreate ? 'New Task' : 'Edit Task'}
          </h2>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <div>
            <label className={labelCls}>Title <span className="text-red-500 normal-case tracking-normal">*</span></label>
            <input
              ref={titleRef}
              value={form.title}
              onChange={e => set('title', e.target.value)}
              placeholder="Task title"
              className={fieldCls}
            />
          </div>

          <div>
            <label className={labelCls}>Description</label>
            <textarea
              value={form.description}
              onChange={e => set('description', e.target.value)}
              placeholder="Optional notes…"
              rows={3}
              className={`${fieldCls} resize-none`}
            />
          </div>

          <div>
            <label className={labelCls}>Importance &amp; urgency</label>
            <div className="grid grid-cols-2 gap-2">
              {(['important', 'urgent'] as const).map(k => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={form[k]}
                  onClick={() => set(k, !form[k])}
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-all
                    ${form[k]
                      ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/25 dark:text-blue-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                >
                  {form[k] ? '✓ ' : ''}{k === 'important' ? 'Important' : 'Urgent'}
                </button>
              ))}
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span className={`w-2 h-2 rounded-full ${QUADRANTS[quadrantOf(form)].dot}`} />
              <span className="font-semibold">{QUADRANTS[quadrantOf(form)].label}</span>
              · {QUADRANTS[quadrantOf(form)].hint}
            </p>
          </div>

          <div>
            <label className={labelCls}>Status</label>
            <select value={form.status} onChange={e => set('status', e.target.value as TaskStatus)} className={fieldCls}>
              {STATUS_OPTIONS.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Due Date</label>
              <button
                type="button"
                ref={dueDateBtnRef}
                onClick={() => setPickerOpen(o => !o)}
                className={`${fieldCls} text-left`}
              >
                {form.due_date ? fmt(form.due_date) : <span className="text-slate-400">Select date…</span>}
              </button>
              {pickerOpen && (
                <TwoMonthPicker
                  value={form.due_date || null}
                  anchorEl={dueDateBtnRef.current}
                  onSelect={date => { set('due_date', date); setPickerOpen(false) }}
                  onClear={() => { set('due_date', ''); setPickerOpen(false) }}
                  onClose={() => setPickerOpen(false)}
                />
              )}
            </div>
            <div>
              <label className={labelCls}>Duration</label>
              <input
                type="text"
                value={form.estimated_minutes_text}
                onChange={e => set('estimated_minutes_text', e.target.value)}
                placeholder="e.g. 1h 30m"
                className={fieldCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Assignee</label>
              <select value={form.assignee_id} onChange={e => set('assignee_id', e.target.value)} className={fieldCls}>
                <option value="">Unassigned</option>
                {persons.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Recurrence</label>
              <select
                value={form.recurrence}
                onChange={e => {
                  const r = e.target.value as RecurrenceOption
                  const updates: Partial<TaskForm> = { recurrence: r }
                  if (ANCHOR_RECURRENCES.includes(r) && !form.recurrence_anchor_day && form.due_date) {
                    updates.recurrence_anchor_day = String(parseInt(form.due_date.split('-')[2], 10))
                    if (r === 'yearly' && !form.recurrence_anchor_month)
                      updates.recurrence_anchor_month = String(parseInt(form.due_date.split('-')[1], 10))
                  }
                  if (!ANCHOR_RECURRENCES.includes(r)) {
                    updates.recurrence_anchor_day = ''
                    updates.recurrence_anchor_month = ''
                  }
                  setForm(p => ({ ...p, ...updates }))
                }}
                className={fieldCls}
              >
                {RECURRENCE_OPTIONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
          </div>

          {ANCHOR_RECURRENCES.includes(form.recurrence) && (
            <div>
              <label className={labelCls}>
                Fixed recurrence day
                <span className="ml-1 font-normal normal-case tracking-normal text-slate-400 dark:text-slate-500">
                  — clear to use roll-forward
                </span>
              </label>
              <div className={`flex gap-2 ${form.recurrence === 'yearly' ? '' : ''}`}>
                {form.recurrence === 'yearly' && (
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={form.recurrence_anchor_month}
                    onChange={e => set('recurrence_anchor_month', e.target.value)}
                    placeholder="Month (1–12)"
                    className={`${fieldCls} w-36`}
                  />
                )}
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={form.recurrence_anchor_day}
                  onChange={e => set('recurrence_anchor_day', e.target.value)}
                  placeholder="Day (1–31)"
                  className={`${fieldCls} w-32`}
                />
              </div>
            </div>
          )}

          <div>
            <label className={labelCls}>Category</label>
            <select value={form.category_id} onChange={e => set('category_id', e.target.value)} className={fieldCls}>
              <option value="">None</option>
              {categories.map(c => (
                <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
              ))}
            </select>
          </div>

          {!isCreate && task && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-3">
                Subtasks
                {sortedSubtasks.length > 0 && (
                  <span className="ml-2 text-slate-400 dark:text-slate-500 normal-case tracking-normal">
                    {sortedSubtasks.filter(s => s.status === 'done').length}/{sortedSubtasks.length} done
                  </span>
                )}
              </p>

              {sortedSubtasks.length > 0 && (
                <div className="space-y-0.5 mb-3">
                  {sortedSubtasks.map(sub => (
                    <SubtaskRow
                      key={sub.id}
                      sub={sub}
                      taskId={task.id}
                      onPatch={onPatchSubtask}
                      onDelete={onDeleteSubtask}
                      onStartEdit={startEditSubtask}
                      isEditing={editingSubtask === sub.id}
                      editForm={editSubForm}
                      onEditFormChange={(field, val) => setEditSubForm(p => ({ ...p, [field]: val }))}
                      onSaveEdit={saveEditSubtask}
                      onCancelEdit={() => setEditingSubtask(null)}
                    />
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  placeholder="Add subtask…"
                  value={newSubtaskTitle}
                  onChange={e => setNewSubtaskTitle(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleAddSubtask()}
                  className={`${fieldCls} flex-1`}
                />
                <button
                  onClick={handleAddSubtask}
                  disabled={!newSubtaskTitle.trim()}
                  className="px-3.5 py-2 rounded-lg text-sm font-semibold bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                >
                  Add
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 px-5 py-4 border-t border-slate-200 dark:border-slate-700/60 flex-shrink-0">
          <button
            onClick={handleSave}
            disabled={saving || !form.title.trim()}
            className="flex-1 py-2.5 rounded-xl text-sm font-semibold
              bg-blue-600 hover:bg-blue-500 text-white
              disabled:opacity-50 disabled:cursor-not-allowed
              shadow-sm shadow-blue-500/25
              transition-all active:scale-[0.98]"
          >
            {saving ? 'Saving…' : isCreate ? 'Create Task' : 'Save Changes'}
          </button>
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl text-sm font-medium
              bg-slate-100 dark:bg-slate-800
              text-slate-600 dark:text-slate-300
              hover:bg-slate-200 dark:hover:bg-slate-700
              transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </>
  )
}
