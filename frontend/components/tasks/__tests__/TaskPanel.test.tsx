import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import React from 'react'
import TaskPanel from '../TaskPanel'

const baseTask = {
  id: 1, title: 'Fix the login bug', description: 'Users cannot log in',
  important: true, urgent: true, status: 'in_progress',
  due_date: '2099-06-01', estimated_minutes: 60,
  assignee_id: null, category_id: null, recurrence: 'none',
  subtasks: [],
}

function renderPanel(overrides: Record<string, unknown> = {}) {
  const props = {
    open: true,
    mode: 'create' as const,
    task: null,
    onClose: vi.fn(),
    onCreateTask: vi.fn().mockResolvedValue(undefined),
    onUpdateTask: vi.fn().mockResolvedValue(undefined),
    persons: [],
    categories: [],
    onPatchSubtask:  vi.fn().mockResolvedValue(undefined),
    onAddSubtask:    vi.fn().mockResolvedValue(undefined),
    onDeleteSubtask: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
  return { ...render(<TaskPanel {...props} />), props }
}

// ── Heading & mode ────────────────────────────────────────────────────────────

describe('TaskPanel — heading', () => {
  it('shows "New Task" heading in create mode', () => {
    renderPanel({ mode: 'create' })
    expect(screen.getByText('New Task')).toBeInTheDocument()
  })

  it('shows "Edit Task" heading in edit mode', () => {
    renderPanel({ mode: 'edit', task: baseTask })
    expect(screen.getByText('Edit Task')).toBeInTheDocument()
  })
})

// ── Form initial state ────────────────────────────────────────────────────────

describe('TaskPanel — form initialisation', () => {
  it('title input is empty in create mode', () => {
    renderPanel({ mode: 'create' })
    expect(screen.getByPlaceholderText('Task title')).toHaveValue('')
  })

  it('title input is pre-filled with task title in edit mode', () => {
    renderPanel({ mode: 'edit', task: baseTask })
    expect(screen.getByPlaceholderText('Task title')).toHaveValue('Fix the login bug')
  })

  it('description textarea is pre-filled in edit mode', () => {
    renderPanel({ mode: 'edit', task: baseTask })
    expect(screen.getByPlaceholderText('Optional notes…')).toHaveValue('Users cannot log in')
  })
})

// ── Submit button ─────────────────────────────────────────────────────────────

describe('TaskPanel — submit button', () => {
  it('submit button says "Create Task" in create mode', () => {
    renderPanel({ mode: 'create' })
    expect(screen.getByText('Create Task')).toBeInTheDocument()
  })

  it('submit button says "Save Changes" in edit mode', () => {
    renderPanel({ mode: 'edit', task: baseTask })
    expect(screen.getByText('Save Changes')).toBeInTheDocument()
  })

  it('submit button is disabled when title is empty', () => {
    renderPanel({ mode: 'create' })
    const btn = screen.getByText('Create Task').closest('button')
    expect(btn).toBeDisabled()
  })

  it('submit button is enabled once a title is typed', () => {
    renderPanel({ mode: 'create' })
    fireEvent.change(screen.getByPlaceholderText('Task title'), {
      target: { value: 'New task' },
    })
    const btn = screen.getByText('Create Task').closest('button')
    expect(btn).not.toBeDisabled()
  })

  it('submit button is disabled when title is only whitespace', () => {
    renderPanel({ mode: 'create' })
    fireEvent.change(screen.getByPlaceholderText('Task title'), {
      target: { value: '   ' },
    })
    const btn = screen.getByText('Create Task').closest('button')
    expect(btn).toBeDisabled()
  })
})

// ── Create flow ───────────────────────────────────────────────────────────────

describe('TaskPanel — create flow', () => {
  it('calls onCreateTask with trimmed title when Create Task is clicked', async () => {
    const onCreateTask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'create', onCreateTask })

    fireEvent.change(screen.getByPlaceholderText('Task title'), {
      target: { value: '  Buy milk  ' },
    })
    fireEvent.click(screen.getByText('Create Task'))

    expect(onCreateTask).toHaveBeenCalledOnce()
    expect(onCreateTask).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Buy milk' })
    )
  })

  it('calls onCreateTask with importance and urgency from the toggles', async () => {
    const onCreateTask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'create', onCreateTask })

    fireEvent.change(screen.getByPlaceholderText('Task title'), {
      target: { value: 'Test' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Urgent' }))
    fireEvent.click(screen.getByText('Create Task'))

    expect(onCreateTask).toHaveBeenCalledWith(
      expect.objectContaining({ important: true, urgent: true })
    )
  })

  it('calls onCreateTask with null for blank optional fields', async () => {
    const onCreateTask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'create', onCreateTask })

    fireEvent.change(screen.getByPlaceholderText('Task title'), {
      target: { value: 'Test' },
    })
    fireEvent.click(screen.getByText('Create Task'))

    const payload = onCreateTask.mock.calls[0][0]
    expect(payload.description).toBeNull()
    expect(payload.assignee_id).toBeNull()
    expect(payload.category_id).toBeNull()
    expect(payload.estimated_minutes).toBeNull()
  })

  it('pressing Enter in the title field calls onCreateTask', async () => {
    const onCreateTask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'create', onCreateTask })

    const titleInput = screen.getByPlaceholderText('Task title')
    fireEvent.change(titleInput, { target: { value: 'Quick task' } })
    fireEvent.keyDown(titleInput, { key: 'Enter' })

    expect(onCreateTask).toHaveBeenCalledOnce()
  })

  it('pressing Enter in the estimated minutes field calls onCreateTask', async () => {
    const onCreateTask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'create', onCreateTask })

    fireEvent.change(screen.getByPlaceholderText('Task title'), { target: { value: 'Quick task' } })
    const minutesInput = screen.getByPlaceholderText('e.g. 1h 30m')
    fireEvent.change(minutesInput, { target: { value: '30' } })
    fireEvent.keyDown(minutesInput, { key: 'Enter' })

    expect(onCreateTask).toHaveBeenCalledOnce()
  })

  it('pressing Enter in the description textarea does NOT call onCreateTask', async () => {
    const onCreateTask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'create', onCreateTask })

    fireEvent.change(screen.getByPlaceholderText('Task title'), { target: { value: 'Quick task' } })
    const textarea = screen.getByPlaceholderText('Optional notes…')
    fireEvent.change(textarea, { target: { value: 'Some notes' } })
    fireEvent.keyDown(textarea, { key: 'Enter' })

    expect(onCreateTask).not.toHaveBeenCalled()
  })
})

// ── Edit flow ─────────────────────────────────────────────────────────────────

describe('TaskPanel — edit flow', () => {
  it('calls onUpdateTask with task id and updated payload', async () => {
    const onUpdateTask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'edit', task: baseTask, onUpdateTask })

    fireEvent.change(screen.getByPlaceholderText('Task title'), {
      target: { value: 'Fixed the login bug' },
    })
    fireEvent.click(screen.getByText('Save Changes'))

    expect(onUpdateTask).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ title: 'Fixed the login bug' })
    )
  })
})

// ── Close behaviour ───────────────────────────────────────────────────────────

describe('TaskPanel — close behaviour', () => {
  it('Cancel button calls onClose', () => {
    const onClose = vi.fn()
    renderPanel({ onClose })
    fireEvent.click(screen.getByText('Cancel'))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('Escape key calls onClose when panel is open', () => {
    const onClose = vi.fn()
    renderPanel({ open: true, onClose })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('header ✕ button calls onClose', () => {
    const onClose = vi.fn()
    renderPanel({ onClose })
    const header = screen.getByText('New Task').closest('div') as HTMLElement
    fireEvent.click(within(header).getByText('✕'))
    expect(onClose).toHaveBeenCalledOnce()
  })
})

// ── Subtasks section ──────────────────────────────────────────────────────────

describe('TaskPanel — subtasks section', () => {
  it('subtasks section is hidden in create mode', () => {
    renderPanel({ mode: 'create' })
    expect(screen.queryByText('Subtasks')).not.toBeInTheDocument()
  })

  it('subtasks section is visible in edit mode', () => {
    renderPanel({ mode: 'edit', task: baseTask })
    expect(screen.getByText('Subtasks')).toBeInTheDocument()
  })

  it('renders existing subtask titles in edit mode', () => {
    const task = {
      ...baseTask,
      subtasks: [
        { id: 10, title: 'Write tests', status: 'done', order: 0, due_date: null },
        { id: 11, title: 'Review PR',   status: 'todo', order: 1, due_date: null },
      ],
    }
    renderPanel({ mode: 'edit', task })
    expect(screen.getByText('Write tests')).toBeInTheDocument()
    expect(screen.getByText('Review PR')).toBeInTheDocument()
  })

  it('shows done/total subtask count', () => {
    const task = {
      ...baseTask,
      subtasks: [
        { id: 10, title: 'A', status: 'done', order: 0, due_date: null },
        { id: 11, title: 'B', status: 'todo', order: 1, due_date: null },
      ],
    }
    renderPanel({ mode: 'edit', task })
    expect(screen.getByText('1/2 done')).toBeInTheDocument()
  })

  it('Add subtask button is disabled when input is empty', () => {
    renderPanel({ mode: 'edit', task: baseTask })
    const addBtn = screen.getByText('Add').closest('button')
    expect(addBtn).toBeDisabled()
  })

  it('pressing Enter in the add-subtask input calls onAddSubtask', () => {
    const onAddSubtask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'edit', task: baseTask, onAddSubtask })

    const input = screen.getByPlaceholderText('Add subtask…')
    fireEvent.change(input, { target: { value: 'Write docs' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onAddSubtask).toHaveBeenCalledWith(1, 'Write docs')
  })
})

// ── Category select ───────────────────────────────────────────────────────────

describe('TaskPanel — category select', () => {
  const CATS = [
    { id: 1, name: 'Work',     icon: '💼', color: '#3b82f6' },
    { id: 2, name: 'Personal', icon: '🏠', color: '#10b981' },
  ]

  it('renders a <select> for category (not a text input)', () => {
    renderPanel({ mode: 'create', categories: CATS })
    const categoryLabel = screen.getByText('Category')
    const select = categoryLabel.closest('div')!.querySelector('select')
    expect(select).toBeInTheDocument()
  })

  it('category select contains an option for each category', () => {
    renderPanel({ mode: 'create', categories: CATS })
    expect(screen.getByRole('option', { name: /Work/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Personal/ })).toBeInTheDocument()
  })

  it('category select includes a "None" blank option', () => {
    renderPanel({ mode: 'create', categories: CATS })
    expect(screen.getByRole('option', { name: 'None' })).toBeInTheDocument()
  })

  it('selecting a category includes the category_id in the create payload', async () => {
    const onCreateTask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'create', categories: CATS, onCreateTask })

    fireEvent.change(screen.getByPlaceholderText('Task title'), { target: { value: 'Test' } })
    const categoryLabel = screen.getByText('Category')
    const select = categoryLabel.closest('div')!.querySelector('select')!
    fireEvent.change(select, { target: { value: '1' } })
    fireEvent.click(screen.getByText('Create Task'))

    expect(onCreateTask).toHaveBeenCalledWith(
      expect.objectContaining({ category_id: 1 })
    )
  })
})

// ── Subtask row interactions ──────────────────────────────────────────────────

describe('TaskPanel — subtask row interactions', () => {
  const taskWithSubs = {
    ...baseTask,
    subtasks: [
      { id: 10, title: 'Write tests', status: 'todo', order: 0, due_date: null },
      { id: 11, title: 'Review PR',   status: 'done', order: 1, due_date: null },
    ],
  }

  it('toggling a subtask checkbox calls onPatchSubtask', () => {
    const onPatchSubtask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'edit', task: taskWithSubs, onPatchSubtask })
    const checkboxes = screen.getAllByRole('checkbox')
    fireEvent.click(checkboxes[0])
    expect(onPatchSubtask).toHaveBeenCalledWith(1, 10, { status: 'done' })
  })

  it('clicking delete button on a subtask calls onDeleteSubtask', () => {
    const onDeleteSubtask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'edit', task: taskWithSubs, onDeleteSubtask })
    const deleteBtn = screen.getByLabelText('Delete subtask: Write tests')
    fireEvent.click(deleteBtn)
    expect(onDeleteSubtask).toHaveBeenCalledWith(1, 10)
  })

  it('clicking edit button on a subtask shows the editing form', () => {
    renderPanel({ mode: 'edit', task: taskWithSubs })
    fireEvent.click(screen.getByLabelText('Edit subtask: Write tests'))
    expect(screen.getByDisplayValue('Write tests')).toBeInTheDocument()
  })

  it('clicking Save in subtask edit form calls onPatchSubtask', () => {
    const onPatchSubtask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'edit', task: taskWithSubs, onPatchSubtask })
    fireEvent.click(screen.getByLabelText('Edit subtask: Write tests'))
    const input = screen.getByDisplayValue('Write tests')
    fireEvent.change(input, { target: { value: 'Write unit tests' } })
    fireEvent.click(screen.getByText('Save'))
    expect(onPatchSubtask).toHaveBeenCalledWith(1, 10, expect.objectContaining({ title: 'Write unit tests' }))
  })

  it('pressing Enter in subtask title input calls onPatchSubtask', () => {
    const onPatchSubtask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'edit', task: taskWithSubs, onPatchSubtask })
    fireEvent.click(screen.getByLabelText('Edit subtask: Write tests'))
    const input = screen.getByDisplayValue('Write tests')
    fireEvent.change(input, { target: { value: 'Write integration tests' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onPatchSubtask).toHaveBeenCalledWith(1, 10, expect.objectContaining({ title: 'Write integration tests' }))
  })

  it('pressing Escape in subtask title input cancels editing without saving', () => {
    const onPatchSubtask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'edit', task: taskWithSubs, onPatchSubtask })
    fireEvent.click(screen.getByLabelText('Edit subtask: Write tests'))
    const editInput = screen.getByDisplayValue('Write tests')
    fireEvent.keyDown(editInput, { key: 'Escape' })
    expect(onPatchSubtask).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Edit subtask: Write tests')).toBeInTheDocument()
  })

  it('clicking Cancel in subtask edit form hides editing state', () => {
    renderPanel({ mode: 'edit', task: taskWithSubs })
    fireEvent.click(screen.getByLabelText('Edit subtask: Write tests'))
    expect(screen.getByDisplayValue('Write tests')).toBeInTheDocument()
    fireEvent.click(screen.getAllByText('Cancel')[0])
    expect(screen.getByLabelText('Edit subtask: Write tests')).toBeInTheDocument()
  })

  it('clicking Add button (not Enter) calls onAddSubtask', () => {
    const onAddSubtask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'edit', task: baseTask, onAddSubtask })
    fireEvent.change(screen.getByPlaceholderText('Add subtask…'), { target: { value: 'New sub' } })
    fireEvent.click(screen.getByText('Add').closest('button')!)
    expect(onAddSubtask).toHaveBeenCalledWith(1, 'New sub')
  })
})

// ── Recurrence & category ─────────────────────────────────────────────────────

describe('TaskPanel — recurrence and category in save payload', () => {
  it('changing recurrence select includes the value in the save payload', async () => {
    const onUpdateTask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'edit', task: baseTask, onUpdateTask })
    const recurrenceSection = screen.getByText('Recurrence').closest('div')!
    fireEvent.change(recurrenceSection.querySelector('select')!, { target: { value: 'weekly' } })
    fireEvent.click(screen.getByText('Save Changes'))
    expect(onUpdateTask).toHaveBeenCalledWith(1, expect.objectContaining({ recurrence: 'weekly' }))
  })

  it('changing category select includes category_id in the save payload', async () => {
    const onUpdateTask = vi.fn().mockResolvedValue(undefined)
    const CATS = [{ id: 5, name: 'Work', icon: '💼', color: '#3b82f6' }]
    renderPanel({ mode: 'edit', task: baseTask, onUpdateTask, categories: CATS })
    const categorySection = screen.getByText('Category').closest('div')!
    fireEvent.change(categorySection.querySelector('select')!, { target: { value: '5' } })
    fireEvent.click(screen.getByText('Save Changes'))
    expect(onUpdateTask).toHaveBeenCalledWith(1, expect.objectContaining({ category_id: 5 }))
  })
})

// ── Importance / urgency toggles ─────────────────────────────────────────────

describe('TaskPanel — importance & urgency', () => {
  function create(click: (RegExp | string)[] = []) {
    const onCreateTask = vi.fn().mockResolvedValue(undefined)
    renderPanel({ mode: 'create', onCreateTask })
    fireEvent.change(screen.getByPlaceholderText('Task title'), { target: { value: 'Test' } })
    for (const name of click) fireEvent.click(screen.getByRole('button', { name }))
    fireEvent.click(screen.getByText('Create Task'))
    return onCreateTask
  }

  it('defaults to important, not urgent (Schedule)', () => {
    expect(create()).toHaveBeenCalledWith(expect.objectContaining({ important: true, urgent: false }))
    expect(screen.getByText('Schedule')).toBeInTheDocument()
  })

  it('unchecking Important and leaving Urgent off is Eliminate', () => {
    expect(create([/Important/])).toHaveBeenCalledWith(
      expect.objectContaining({ important: false, urgent: false })
    )
  })

  it('urgent but not important is Delegate', () => {
    expect(create([/Important/, 'Urgent'])).toHaveBeenCalledWith(
      expect.objectContaining({ important: false, urgent: true })
    )
  })
})
