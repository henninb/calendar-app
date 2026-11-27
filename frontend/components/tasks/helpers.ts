export type TaskStatus = 'todo' | 'in_progress' | 'done' | 'cancelled' | 'ontime'
export type Quadrant = 1 | 2 | 3 | 4

export interface QuadrantInfo {
  label: string       // short action word
  hint: string        // one-line explanation
  stripe: string      // card left-border classes
  active: string      // selected-button classes
  dot: string
}

// Covey / Eisenhower time-management matrix: importance × urgency.
export const QUADRANTS: Record<Quadrant, QuadrantInfo> = {
  1: {
    label: 'Do first', hint: 'Important & urgent',
    stripe: 'border-l-red-500   dark:border-l-red-500   hover:border-l-red-600   dark:hover:border-l-red-400',
    active: 'bg-red-100 text-red-700 dark:bg-red-500/25 dark:text-red-300',
    dot: 'bg-red-500',
  },
  2: {
    label: 'Schedule', hint: 'Important, not urgent',
    stripe: 'border-l-blue-500  dark:border-l-blue-500  hover:border-l-blue-600  dark:hover:border-l-blue-400',
    active: 'bg-blue-100 text-blue-700 dark:bg-blue-500/25 dark:text-blue-300',
    dot: 'bg-blue-500',
  },
  3: {
    label: 'Delegate', hint: 'Urgent, not important',
    stripe: 'border-l-amber-500 dark:border-l-amber-500 hover:border-l-amber-600 dark:hover:border-l-amber-400',
    active: 'bg-amber-100 text-amber-700 dark:bg-amber-500/25 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  4: {
    label: 'Eliminate', hint: 'Neither',
    stripe: 'border-l-slate-400 dark:border-l-slate-600 hover:border-l-slate-500 dark:hover:border-l-slate-500',
    active: 'bg-slate-200 text-slate-700 dark:bg-slate-600 dark:text-slate-200',
    dot: 'bg-slate-400',
  },
}

export function quadrantOf(t: { important?: boolean | null; urgent?: boolean | null }): Quadrant {
  const important = t.important ?? true
  const urgent = t.urgent ?? false
  if (important) return urgent ? 1 : 2
  return urgent ? 3 : 4
}
export type RecurrenceOption = 'none' | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'bimonthly' | 'quarterly' | 'semiannual' | 'yearly'

export const RECURRENCE_OPTIONS: { value: RecurrenceOption; label: string }[] = [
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

/** Recurrences that land on a fixed day of the month (and month, for yearly). */
export const ANCHOR_RECURRENCES: RecurrenceOption[] = ['monthly', 'bimonthly', 'quarterly', 'semiannual', 'yearly']

export function recurrenceLabel(r: RecurrenceOption | null | undefined): string {
  return RECURRENCE_OPTIONS.find(o => o.value === (r ?? 'none'))?.label ?? String(r)
}

export interface Category {
  id: number
  name: string
  icon: string
  color: string
}

export interface Person {
  id: number
  name: string
}

export interface Subtask {
  id: number
  title: string
  status: TaskStatus
  due_date?: string | null
  order: number
}

export interface Task {
  id: number
  title: string
  description?: string | null
  status: TaskStatus
  important: boolean
  urgent: boolean
  due_date?: string | null
  estimated_minutes?: number | null
  assignee_id?: number | null
  assignee?: Person | null
  category_id?: number | null
  category?: Category | null
  recurrence?: RecurrenceOption | null
  recurrence_anchor_day?: number | null
  recurrence_anchor_month?: number | null
  subtasks?: Subtask[]
  order?: number
  created_at?: string
}

export interface NewTaskDraft {
  title: string
  description: string
  important: boolean
  urgent: boolean
  status: TaskStatus
  due_date: string
  estimated_minutes: number | string
  assignee_id: number | string
  category_id: number | string
  recurrence: RecurrenceOption
}

export interface DaysBadge {
  text: string
  cls: string
}

export function parseMinutes(value: string | number): number | null {
  const n = parseInt(String(value), 10)
  return Number.isFinite(n) && n > 0 ? n : null
}

export function parseHumanMinutes(value: string): number | null {
  const s = value.trim()
  if (!s) return null
  // "2h30m", "2h 30m", "2.5h", "2h"
  const hm = s.match(/^(\d+(?:\.\d+)?)\s*h\s*(?:(\d+)\s*m?)?$/i)
  if (hm) {
    const total = Math.round(parseFloat(hm[1]) * 60) + (hm[2] ? parseInt(hm[2], 10) : 0)
    return total > 0 ? total : null
  }
  // "90m" or plain "90"
  const mo = s.match(/^(\d+)\s*m?$/i)
  if (mo) {
    const n = parseInt(mo[1], 10)
    return n > 0 ? n : null
  }
  return null
}

export function formatMinutes(mins: number | null | undefined): string | null {
  if (!mins || mins <= 0) return null
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h && m) return `${h}h ${m}m`
  if (h) return `${h}h`
  return `${m}m`
}

export const STATUS_OPTIONS: TaskStatus[] = ['todo', 'in_progress', 'done', 'cancelled', 'ontime']
export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  done: 'Done',
  cancelled: 'Cancelled',
  ontime: 'On Time',
}
export const TASK_FETCH_LIMIT = 500

export interface SectionDef {
  key: string
  label: string
  hideWhenEmpty?: boolean
}

export const SECTION_DEFS: SectionDef[] = [
  { key: 'done',      label: 'Done',      hideWhenEmpty: true },
  { key: 'overdue',   label: 'Overdue' },
  { key: 'today',     label: 'Today' },
  { key: 'tomorrow',  label: 'Tomorrow' },
  { key: 'this_week', label: 'This Week' },
  { key: 'next_week', label: 'Next Week' },
  { key: 'later',     label: 'Later' },
  { key: 'no_date',   label: 'No Date',   hideWhenEmpty: true },
]

export function withAlpha(hex: string, alpha: number): string {
  const a = Math.round(alpha * 255).toString(16).padStart(2, '0')
  if (/^#[0-9a-f]{6}$/i.test(hex)) return hex + a
  if (/^#[0-9a-f]{3}$/i.test(hex)) {
    const [, r, g, b] = hex
    return `#${r.repeat(2)}${g.repeat(2)}${b.repeat(2)}${a}`
  }
  return hex
}

function parseDueDate(dateStr: string): Date {
  return new Date(dateStr + 'T00:00:00')
}

export function isOverdue(task: Task, now = new Date()): boolean {
  return !!(
    task.due_date &&
    parseDueDate(task.due_date) < now &&
    task.status !== 'done' &&
    task.status !== 'cancelled'
  )
}

export function fmt(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null
  return parseDueDate(dateStr).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  })
}

export function localDate(offset = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function emptyTask(): NewTaskDraft {
  return {
    title: '', description: '', important: true, urgent: false, status: 'todo',
    due_date: localDate(), estimated_minutes: '',
    assignee_id: '', category_id: '', recurrence: 'none',
  }
}

export function undoDescription(title: string, data: Partial<Task>): string {
  if (data.status === 'done')        return `"${title}" marked as done`
  if (data.status === 'in_progress') return `"${title}" started`
  if (data.status === 'cancelled')   return `"${title}" cancelled`
  if (data.status === 'todo')        return `"${title}" reopened`
  if ('title' in data)               return `"${title}" renamed`
  if ('category_id' in data)         return `Category changed on "${title}"`
  if ('recurrence' in data)          return `Recurrence changed on "${title}"`
  if ('due_date' in data)            return `Due date changed on "${title}"`
  if ('assignee_id' in data)         return `Assignee changed on "${title}"`
  if ('important' in data || 'urgent' in data) return `Importance/urgency changed on "${title}"`
  if ('estimated_minutes' in data)   return `Duration changed on "${title}"`
  return `"${title}" updated`
}

/**
 * Patch for changing a task's recurrence, applying the same anchor rules as the edit panel:
 * switching to a fixed-day recurrence fills a missing anchor from the due date; switching to
 * an interval recurrence clears it. Only keys that actually change are included, so undo
 * reverts exactly what was touched.
 */
export function recurrencePatch(task: Task, r: RecurrenceOption): Partial<Task> {
  const patch: Partial<Task> = { recurrence: r }
  if (ANCHOR_RECURRENCES.includes(r)) {
    if (task.due_date) {
      const [, month, day] = task.due_date.split('-').map(n => parseInt(n, 10))
      if (task.recurrence_anchor_day == null) patch.recurrence_anchor_day = day
      if (r === 'yearly' && task.recurrence_anchor_month == null) patch.recurrence_anchor_month = month
    }
  } else {
    if (task.recurrence_anchor_day != null)   patch.recurrence_anchor_day = null
    if (task.recurrence_anchor_month != null) patch.recurrence_anchor_month = null
  }
  return patch
}

export function reversePayload(prior: Partial<Task>, data: Partial<Task>): Partial<Task> {
  const rev: Partial<Task> = {}
  for (const key of Object.keys(data) as Array<keyof Task>) {
    (rev as Record<string, unknown>)[key] = prior[key] ?? null
  }
  return rev
}

const MS_PER_DAY = 86_400_000

export function getDaysBadge(task: Task, now = new Date()): DaysBadge | null {
  if (!task.due_date || task.status === 'done' || task.status === 'cancelled') return null
  const diff = Math.ceil((parseDueDate(task.due_date).getTime() - now.getTime()) / MS_PER_DAY)
  if (diff < 0) return { text: `${Math.abs(diff)}d overdue`, cls: 'text-red-500 dark:text-red-400 font-semibold' }
  if (diff === 0) return { text: 'today', cls: 'text-amber-500 dark:text-amber-400 font-semibold' }
  if (diff <= 3) return { text: `${diff}d`, cls: 'text-amber-500 dark:text-amber-400' }
  return { text: `${diff}d`, cls: 'text-slate-400 dark:text-slate-500' }
}
