import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import React from 'react'
import CalendarView from '../CalendarView'

type DatesSetArg = { startStr: string; endStr: string }
type EventClickArg = { event: { extendedProps: unknown } }
type CalEvent = { id: string | number; title: string; extendedProps: unknown }

let capturedDatesSet: ((arg: DatesSetArg) => void) | null = null

vi.mock('@fullcalendar/react', () => ({
  default: ({ datesSet, eventClick, events }: {
    datesSet: (arg: DatesSetArg) => void
    eventClick: ((arg: EventClickArg) => void) | undefined
    events: CalEvent[]
  }) => {
    capturedDatesSet = datesSet
    return (
      <div data-testid="fullcalendar">
        {events.map(e => (
          <button
            key={e.id}
            data-testid={`event-${e.id}`}
            onClick={() => eventClick && eventClick({ event: { extendedProps: e.extendedProps } })}
          >
            {e.title}
          </button>
        ))}
      </div>
    )
  },
}))
vi.mock('@fullcalendar/react/themes/classic', () => ({ default: {} }))
vi.mock('@fullcalendar/react/daygrid',        () => ({ default: {} }))
vi.mock('@fullcalendar/react/list',           () => ({ default: {} }))
vi.mock('@fullcalendar/react/interaction',    () => ({ default: {} }))
vi.mock('@fullcalendar/react/skeleton.css',               () => ({}))
vi.mock('@fullcalendar/react/themes/classic/theme.css',   () => ({}))
vi.mock('@fullcalendar/react/themes/classic/palette.css', () => ({}))

vi.mock('@/lib/api', () => ({
  fetchOccurrences:    vi.fn(),
  fetchCategories:     vi.fn(),
  updateOccurrence:    vi.fn(),
  deleteOccurrence:    vi.fn(),
  createEvent:         vi.fn(),
  gcalAuthStatus:      vi.fn(),
  generateAll:         vi.fn(),
  syncToGcal:          vi.fn(),
  deleteAllGcalEvents: vi.fn(),
}))

vi.mock('@/components/CalendarActions', () => ({
  default: () => <div data-testid="calendar-actions" />,
}))

vi.mock('@/components/EventPanel', () => ({
  default: ({ open, onClose }: { open: boolean; onClose: () => void }) =>
    open ? <div data-testid="event-panel"><button onClick={onClose}>ClosePanel</button></div> : null,
}))

import * as api from '@/lib/api'

const CATS = [{ id: 1, name: 'bills', color: '#3b82f6' }]

const BASE_OCC = {
  id: 10,
  occurrence_date: '2099-06-15',
  status: 'upcoming',
  event: {
    title: 'Pay Rent',
    category: { name: 'bills' },
    description: null,
    amount: null,
    reminder_days: [],
  },
}

beforeEach(() => {
  vi.clearAllMocks()
  capturedDatesSet = null
  vi.mocked(api.fetchCategories).mockResolvedValue(CATS)
  vi.mocked(api.fetchOccurrences).mockResolvedValue([BASE_OCC])
  vi.mocked(api.updateOccurrence).mockResolvedValue({ ...BASE_OCC, status: 'completed' })
  vi.mocked(api.deleteOccurrence).mockResolvedValue(null)
  vi.mocked(api.createEvent).mockResolvedValue({})
})

async function triggerDatesSet() {
  await waitFor(() => expect(capturedDatesSet).not.toBeNull())
  capturedDatesSet!({ startStr: '2099-06-01T00:00:00', endStr: '2099-07-01T00:00:00' })
}

// ── rendering ─────────────────────────────────────────────────────────────────

describe('CalendarView — rendering', () => {
  it('renders the FullCalendar stub', () => {
    render(<CalendarView />)
    expect(screen.getByTestId('fullcalendar')).toBeInTheDocument()
  })

  it('renders category filter buttons after categories load', async () => {
    render(<CalendarView />)
    await waitFor(() => expect(screen.getByText('bills')).toBeInTheDocument())
  })

  it('always renders the "all" filter button', () => {
    render(<CalendarView />)
    expect(screen.getByTitle('Show events from all categories')).toBeInTheDocument()
  })

  it('renders event titles after datesSet fires', async () => {
    render(<CalendarView />)
    await triggerDatesSet()
    await waitFor(() => expect(screen.getByText('Pay Rent')).toBeInTheDocument())
  })

  it('renders the FAB new-event button', () => {
    render(<CalendarView />)
    expect(screen.getByTitle('New event')).toBeInTheDocument()
  })
})

// ── category filter ───────────────────────────────────────────────────────────

describe('CalendarView — category filter', () => {
  it('clicking a category button applies filter (event disappears for other category)', async () => {
    const occ2 = { ...BASE_OCC, id: 11, event: { ...BASE_OCC.event, title: 'Gym', category: { name: 'health' } } }
    vi.mocked(api.fetchOccurrences).mockResolvedValue([BASE_OCC, occ2])
    render(<CalendarView />)
    await triggerDatesSet()
    await waitFor(() => expect(screen.getByText('Pay Rent')).toBeInTheDocument())

    fireEvent.click(screen.getByText('bills'))
    expect(screen.queryByText('Gym')).not.toBeInTheDocument()
    expect(screen.getByText('Pay Rent')).toBeInTheDocument()
  })

  it('clicking the same category button again clears the filter', async () => {
    const occ2 = { ...BASE_OCC, id: 11, event: { ...BASE_OCC.event, title: 'Gym', category: { name: 'health' } } }
    vi.mocked(api.fetchOccurrences).mockResolvedValue([BASE_OCC, occ2])
    render(<CalendarView />)
    await triggerDatesSet()
    await waitFor(() => screen.getByText('bills'))

    const billsBtn = screen.getByText('bills')
    fireEvent.click(billsBtn)
    fireEvent.click(billsBtn)
    expect(screen.getByText('Pay Rent')).toBeInTheDocument()
  })

  it('clicking the "all" button clears any active filter', async () => {
    render(<CalendarView />)
    await triggerDatesSet()
    await waitFor(() => screen.getByText('bills'))

    fireEvent.click(screen.getByText('bills'))
    fireEvent.click(screen.getByTitle('Show events from all categories'))
    expect(screen.getByText('Pay Rent')).toBeInTheDocument()
  })
})

// ── detail panel ──────────────────────────────────────────────────────────────

describe('CalendarView — detail panel', () => {
  async function openDetail() {
    render(<CalendarView />)
    await triggerDatesSet()
    await waitFor(() => screen.getByText('Pay Rent'))
    fireEvent.click(screen.getByText('Pay Rent'))
    await waitFor(() => screen.getByText('✓ Done'))
  }

  it('opens the detail panel when an event is clicked', async () => {
    await openDetail()
    expect(screen.getByText('✓ Done')).toBeInTheDocument()
  })

  it('closes the panel when the overlay is clicked', async () => {
    await openDetail()
    fireEvent.click(screen.getByTestId('event-detail-backdrop'))
    await waitFor(() => expect(screen.queryByText('✓ Done')).not.toBeInTheDocument())
  })

  it('closes the panel on Escape key', async () => {
    await openDetail()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByText('✓ Done')).not.toBeInTheDocument())
  })

  it('clicking ✓ Done calls updateOccurrence with completed', async () => {
    await openDetail()
    fireEvent.click(screen.getByText('✓ Done'))
    await waitFor(() => expect(api.updateOccurrence).toHaveBeenCalledWith(10, { status: 'completed' }))
  })

  it('clicking Skip calls updateOccurrence with skipped', async () => {
    await openDetail()
    vi.mocked(api.updateOccurrence).mockResolvedValue({ ...BASE_OCC, status: 'skipped' })
    fireEvent.click(screen.getByText('Skip'))
    await waitFor(() => expect(api.updateOccurrence).toHaveBeenCalledWith(10, { status: 'skipped' }))
  })

  it('shows Reopen button when status is not upcoming', async () => {
    vi.mocked(api.fetchOccurrences).mockResolvedValue([{ ...BASE_OCC, status: 'completed' }])
    render(<CalendarView />)
    await triggerDatesSet()
    await waitFor(() => screen.getByText('Pay Rent'))
    fireEvent.click(screen.getByText('Pay Rent'))
    await waitFor(() => expect(screen.getByText('Reopen')).toBeInTheDocument())
  })

  it('shows error when updateOccurrence fails', async () => {
    vi.mocked(api.updateOccurrence).mockRejectedValue(new Error('Update failed'))
    await openDetail()
    fireEvent.click(screen.getByText('✓ Done'))
    await waitFor(() => expect(screen.getByText(/Failed to update status/)).toBeInTheDocument())
  })
})

// ── delete ────────────────────────────────────────────────────────────────────

describe('CalendarView — delete', () => {
  it('calls deleteOccurrence when confirmed', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<CalendarView />)
    await triggerDatesSet()
    await waitFor(() => screen.getByText('Pay Rent'))
    fireEvent.click(screen.getByText('Pay Rent'))
    await waitFor(() => screen.getByText('Delete'))
    fireEvent.click(screen.getByText('Delete'))
    await waitFor(() => expect(api.deleteOccurrence).toHaveBeenCalledWith(10))
  })

  it('does NOT call deleteOccurrence when confirm is cancelled', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<CalendarView />)
    await triggerDatesSet()
    await waitFor(() => screen.getByText('Pay Rent'))
    fireEvent.click(screen.getByText('Pay Rent'))
    await waitFor(() => screen.getByText('Delete'))
    fireEvent.click(screen.getByText('Delete'))
    expect(api.deleteOccurrence).not.toHaveBeenCalled()
  })

  it('closes the panel after successful delete', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<CalendarView />)
    await triggerDatesSet()
    await waitFor(() => screen.getByText('Pay Rent'))
    fireEvent.click(screen.getByText('Pay Rent'))
    await waitFor(() => screen.getByText('Delete'))
    fireEvent.click(screen.getByText('Delete'))
    await waitFor(() => expect(screen.queryByText('✓ Done')).not.toBeInTheDocument())
  })
})

// ── FAB / EventPanel ──────────────────────────────────────────────────────────

describe('CalendarView — FAB and EventPanel', () => {
  it('clicking FAB opens EventPanel', () => {
    render(<CalendarView />)
    fireEvent.click(screen.getByTitle('New event'))
    expect(screen.getByTestId('event-panel')).toBeInTheDocument()
  })

  it('closing EventPanel from inside hides it', () => {
    render(<CalendarView />)
    fireEvent.click(screen.getByTitle('New event'))
    fireEvent.click(screen.getByText('ClosePanel'))
    expect(screen.queryByTestId('event-panel')).not.toBeInTheDocument()
  })
})
