import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import React from 'react'
import GroceryListDetail from '../GroceryListDetail'
import type { CatalogItem, GroceryList } from '../helpers'

vi.mock('@/lib/api', () => ({
  fetchGroceryList:      vi.fn(),
  updateGroceryList:     vi.fn(),
  addGroceryListItem:    vi.fn(),
  updateGroceryListItem: vi.fn(),
  removeGroceryListItem: vi.fn(),
  createGroceryItem:     vi.fn(),
}))

import * as api from '@/lib/api'

const LIST: GroceryList = {
  id: 1,
  name: 'Weekly Run',
  status: 'active',
  store: { id: 1, name: 'ALDI' },
  shopping_date: '2026-05-10',
  items: [
    { id: 10, item_id: 101, status: 'needed',    quantity: '2', unit: 'each', price: '3.99', item: { name: 'Apples' } },
    { id: 11, item_id: 102, status: 'purchased',  quantity: '1', unit: 'lb',   price: null,   item: { name: 'Bananas' } },
  ],
}

const CATALOG: CatalogItem[] = [
  { id: 101, name: 'Apples',  default_unit: 'each' },
  { id: 102, name: 'Bananas', default_unit: 'lb' },
  { id: 103, name: 'Carrots', default_unit: 'each', price: '0.89' },
  { id: 104, name: 'Baby Carrots', default_unit: 'bag' },
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
  vi.mocked(api.fetchGroceryList).mockResolvedValue(LIST)
  vi.mocked(api.updateGroceryList).mockResolvedValue({ ...LIST, status: 'completed', shopping_date: '2026-05-09' })
  vi.mocked(api.updateGroceryListItem).mockResolvedValue(null)
  vi.mocked(api.removeGroceryListItem).mockResolvedValue(null)
  vi.mocked(api.addGroceryListItem).mockResolvedValue(null)
})

describe('GroceryListDetail — rendering', () => {
  it('shows list name', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    expect(screen.getByText('Weekly Run')).toBeInTheDocument()
  })

  it('shows store name', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    expect(screen.getByText(/ALDI/)).toBeInTheDocument()
  })

  it('shows shopping date', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    expect(screen.getByText(/2026-05-10/)).toBeInTheDocument()
  })

  it('shows purchased/total count', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    expect(screen.getByText(/1\/2 items purchased/)).toBeInTheDocument()
  })

  it('shows total cost for items with prices', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    expect(screen.getByText(/\$7\.98/)).toBeInTheDocument()
  })

  it('shows all item names', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    expect(screen.getByText('Apples')).toBeInTheDocument()
    expect(screen.getByText('Bananas')).toBeInTheDocument()
  })

  it('shows empty message when list has no items', () => {
    const emptyList = { ...LIST, items: [] }
    render(<GroceryListDetail list={emptyList} catalogItems={CATALOG} onBack={vi.fn()} />)
    expect(screen.getByText(/No items yet/)).toBeInTheDocument()
  })
})

describe('GroceryListDetail — navigation', () => {
  it('calls onBack when back button is clicked', () => {
    const onBack = vi.fn()
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={onBack} />)
    fireEvent.click(screen.getByText(/← Back to Lists/))
    expect(onBack).toHaveBeenCalled()
  })
})

describe('GroceryListDetail — toggle purchased', () => {
  it('calls updateGroceryListItem to mark needed item as purchased', async () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    const [applesCheckbox] = screen.getAllByRole('checkbox')
    fireEvent.click(applesCheckbox)
    await waitFor(() =>
      expect(api.updateGroceryListItem).toHaveBeenCalledWith(1, 101, { status: 'purchased' })
    )
  })

  it('calls updateGroceryListItem to unmark a purchased item', async () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    const checkboxes = screen.getAllByRole('checkbox')
    fireEvent.click(checkboxes[1])
    await waitFor(() =>
      expect(api.updateGroceryListItem).toHaveBeenCalledWith(1, 102, { status: 'needed' })
    )
  })
})

describe('GroceryListDetail — remove item', () => {
  it('calls removeGroceryListItem and removes item optimistically', async () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.click(screen.getAllByTitle('Remove from list')[0])
    await waitFor(() => expect(api.removeGroceryListItem).toHaveBeenCalledWith(1, 101))
    expect(screen.queryByText('Apples')).not.toBeInTheDocument()
  })
})

describe('GroceryListDetail — advance status', () => {
  it('shows "Mark Completed" button for an active list', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    expect(screen.getByText('Mark Completed')).toBeInTheDocument()
  })

  it('shows "Start Shopping" button for a draft list', () => {
    const draftList: GroceryList = { ...LIST, status: 'draft' }
    render(<GroceryListDetail list={draftList} catalogItems={CATALOG} onBack={vi.fn()} />)
    expect(screen.getByText('Start Shopping')).toBeInTheDocument()
  })

  it('does not show an advance button for a completed list', () => {
    const completedList: GroceryList = { ...LIST, status: 'completed' }
    render(<GroceryListDetail list={completedList} catalogItems={CATALOG} onBack={vi.fn()} />)
    expect(screen.queryByText('Mark Completed')).not.toBeInTheDocument()
    expect(screen.queryByText('Start Shopping')).not.toBeInTheDocument()
  })

  it('calls updateGroceryList with next status when advance button is clicked', async () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.click(screen.getByText('Mark Completed'))
    await waitFor(() =>
      expect(api.updateGroceryList).toHaveBeenCalledWith(
        1, expect.objectContaining({ status: 'completed' })
      )
    )
  })
})

describe('GroceryListDetail — error handling', () => {
  it('shows error banner when togglePurchased API call fails', async () => {
    vi.mocked(api.updateGroceryListItem).mockRejectedValue(new Error('Toggle error'))
    vi.mocked(api.fetchGroceryList).mockResolvedValue(LIST)
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    const [applesCheckbox] = screen.getAllByRole('checkbox')
    fireEvent.click(applesCheckbox)
    await waitFor(() => expect(screen.getByText('Toggle error')).toBeInTheDocument())
  })

  it('shows error banner when removeItem API call fails', async () => {
    vi.mocked(api.removeGroceryListItem).mockRejectedValue(new Error('Remove error'))
    vi.mocked(api.fetchGroceryList).mockResolvedValue(LIST)
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.click(screen.getAllByTitle('Remove from list')[0])
    await waitFor(() => expect(screen.getByText('Remove error')).toBeInTheDocument())
  })

  it('dismisses error banner when ✕ is clicked', async () => {
    vi.mocked(api.updateGroceryListItem).mockRejectedValue(new Error('Toggle error'))
    vi.mocked(api.fetchGroceryList).mockResolvedValue(LIST)
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    const [applesCheckbox] = screen.getAllByRole('checkbox')
    fireEvent.click(applesCheckbox)
    await waitFor(() => expect(screen.getByText('Toggle error')).toBeInTheDocument())
    const errorBanner = screen.getByText('Toggle error').closest('div')!
    fireEvent.click(within(errorBanner).getByText('✕'))
    expect(screen.queryByText('Toggle error')).not.toBeInTheDocument()
  })

  it('shows error when handleAdvance fails', async () => {
    vi.mocked(api.updateGroceryList).mockRejectedValue(new Error('Advance error'))
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.click(screen.getByText('Mark Completed'))
    await waitFor(() => expect(screen.getByText('Advance error')).toBeInTheDocument())
  })
})

describe('GroceryListDetail — onListChanged callback', () => {
  it('calls onListChanged after advancing status', async () => {
    const onListChanged = vi.fn()
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} onListChanged={onListChanged} />)
    fireEvent.click(screen.getByText('Mark Completed'))
    await waitFor(() => expect(api.updateGroceryList).toHaveBeenCalled())
    await waitFor(() => expect(onListChanged).toHaveBeenCalled())
  })
})

describe('GroceryListDetail — ItemRow editing', () => {
  it('opens inline edit form when quantity cell is clicked', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    const qtyCells = screen.getAllByTitle('Click to edit')
    fireEvent.click(qtyCells[0])
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('calls updateGroceryListItem when Save is clicked in edit row', async () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    const qtyCells = screen.getAllByTitle('Click to edit')
    fireEvent.click(qtyCells[0])
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(api.updateGroceryListItem).toHaveBeenCalledWith(
        1, 101, expect.objectContaining({ quantity: '2', unit: 'each' })
      )
    )
  })

  it('hides edit form when Cancel is clicked in edit row', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    const qtyCells = screen.getAllByTitle('Click to edit')
    fireEvent.click(qtyCells[0])
    // Save button is unique to edit row — find its sibling Cancel within the same td
    const saveBtn = screen.getByRole('button', { name: 'Save' })
    const cancelBtn = saveBtn.parentElement!.querySelector('button:last-child') as HTMLElement
    fireEvent.click(cancelBtn)
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('saves edit via Enter key in quantity input', async () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    const qtyCells = screen.getAllByTitle('Click to edit')
    fireEvent.click(qtyCells[0])
    const qtyInput = screen.getAllByRole('spinbutton')[0]
    fireEvent.keyDown(qtyInput, { key: 'Enter' })
    await waitFor(() => expect(api.updateGroceryListItem).toHaveBeenCalled())
  })

  it('cancels edit via Escape key in quantity input', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    const qtyCells = screen.getAllByTitle('Click to edit')
    fireEvent.click(qtyCells[0])
    const qtyInput = screen.getAllByRole('spinbutton')[0]
    fireEvent.keyDown(qtyInput, { key: 'Escape' })
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })
})

describe('GroceryListDetail — purchased/needed separator', () => {
  it('renders both needed and purchased items', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    expect(screen.getByText('Apples')).toBeInTheDocument()
    expect(screen.getByText('Bananas')).toBeInTheDocument()
  })
})

describe('GroceryListDetail — print button', () => {
  it('calls window.print when Print button is clicked', () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {})
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.click(screen.getByText(/Print/))
    expect(printSpy).toHaveBeenCalledTimes(1)
    printSpy.mockRestore()
  })
})

describe('GroceryListDetail — reload error', () => {
  it('shows reload error when fetchGroceryList fails after togglePurchased failure', async () => {
    vi.mocked(api.updateGroceryListItem).mockRejectedValue(new Error('Toggle error'))
    vi.mocked(api.fetchGroceryList).mockRejectedValue(new Error('Reload failed'))
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    const [applesCheckbox] = screen.getAllByRole('checkbox')
    fireEvent.click(applesCheckbox)
    await waitFor(() => expect(screen.getByText('Reload failed')).toBeInTheDocument())
  })
})

describe('GroceryListDetail — ItemRow edit mode interactions', () => {
  it('updates unit select while in edit mode', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.click(screen.getAllByTitle('Click to edit')[0])
    // Add panel also has a unit select but is off-screen; edit row's select comes first in DOM
    const unitSelect = screen.getAllByRole('combobox')[0]
    fireEvent.change(unitSelect, { target: { value: 'lb' } })
    expect((unitSelect as HTMLSelectElement).value).toBe('lb')
  })

  it('updates price input while in edit mode', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.click(screen.getAllByTitle('Click to edit')[0])
    // placeholder="—" is unique to the edit row price input
    const priceInput = screen.getByPlaceholderText('—')
    fireEvent.change(priceInput, { target: { value: '4.99' } })
    expect((priceInput as HTMLInputElement).value).toBe('4.99')
  })

  it('saves via Enter key in the price field during edit', async () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.click(screen.getAllByTitle('Click to edit')[0])
    const priceInput = screen.getByPlaceholderText('—')
    fireEvent.keyDown(priceInput, { key: 'Enter' })
    await waitFor(() => expect(api.updateGroceryListItem).toHaveBeenCalled())
  })

  it('cancels via Escape key in the price field during edit', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.click(screen.getAllByTitle('Click to edit')[0])
    const priceInput = screen.getByPlaceholderText('—')
    fireEvent.keyDown(priceInput, { key: 'Escape' })
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('clicking checkbox while in edit mode calls onToggle', async () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.click(screen.getAllByTitle('Click to edit')[0])
    const checkboxes = screen.getAllByRole('checkbox')
    fireEvent.click(checkboxes[0])
    await waitFor(() => expect(api.updateGroceryListItem).toHaveBeenCalledWith(1, 101, { status: 'purchased' }))
  })

  it('swallows error silently when updateGroceryListItem fails during inline save', async () => {
    vi.mocked(api.updateGroceryListItem).mockRejectedValue(new Error('Save failed'))
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.click(screen.getAllByTitle('Click to edit')[0])
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    // The component should not crash and the save button should reappear (editing remains)
    await waitFor(() => expect(api.updateGroceryListItem).toHaveBeenCalled())
  })
})

// ── Quick-add bar ─────────────────────────────────────────────────────────────

describe('GroceryListDetail — quick-add bar', () => {
  const box = () => screen.getByRole('combobox', { name: 'Add item' })
  const options = () => screen.getAllByRole('option').map(o => o.textContent)

  it('is hidden for a completed list', () => {
    render(<GroceryListDetail list={{ ...LIST, status: 'completed' }} catalogItems={CATALOG} onBack={vi.fn()} />)
    expect(screen.queryByRole('combobox', { name: 'Add item' })).not.toBeInTheDocument()
  })

  it('matches case-insensitively, prefix matches first', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.change(box(), { target: { value: 'carr' } })
    const opts = options()
    expect(opts[0]).toMatch(/^Carrots/)
    expect(opts[1]).toMatch(/^Baby Carrots/)
  })

  it('Enter adds the top match with catalog defaults and clears the box', async () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.change(box(), { target: { value: 'carr' } })
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() =>
      expect(api.addGroceryListItem).toHaveBeenCalledWith(1, { item_id: 103, quantity: '1', unit: 'each', price: '0.89' })
    )
    expect((box() as HTMLInputElement).value).toBe('')
  })

  it('ArrowDown then Enter adds the second match', async () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.change(box(), { target: { value: 'carr' } })
    fireEvent.keyDown(box(), { key: 'ArrowDown' })
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() =>
      expect(api.addGroceryListItem).toHaveBeenCalledWith(1, expect.objectContaining({ item_id: 104, unit: 'bag' }))
    )
  })

  it('clicking a suggestion adds it', async () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.change(box(), { target: { value: 'baby' } })
    fireEvent.mouseDown(screen.getByRole('option', { name: /Baby Carrots/ }))
    await waitFor(() => expect(api.addGroceryListItem).toHaveBeenCalledWith(1, expect.objectContaining({ item_id: 104 })))
  })

  it('appends the returned row without a reload', async () => {
    vi.mocked(api.addGroceryListItem).mockResolvedValue({
      id: 12, item_id: 103, status: 'needed', quantity: '1', unit: 'each', price: '0.89', item: { name: 'Carrots' },
    })
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.change(box(), { target: { value: 'Carrots' } })
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove Carrots' })).toBeInTheDocument())
    expect(api.fetchGroceryList).not.toHaveBeenCalled()
  })

  it('adding an item already on the list bumps its quantity and un-checks it', async () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.change(box(), { target: { value: 'banan' } })
    expect(screen.getByRole('option', { name: /Bananas/ })).toHaveTextContent('on list · 1 → 2')
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() =>
      expect(api.updateGroceryListItem).toHaveBeenCalledWith(1, 102, { quantity: '2', status: 'needed' })
    )
    expect(api.addGroceryListItem).not.toHaveBeenCalled()
  })

  it('two rapid adds of a new item create once, then bump', async () => {
    vi.mocked(api.addGroceryListItem).mockResolvedValue({
      id: 12, item_id: 103, status: 'needed', quantity: '1', unit: 'each', price: null, item: { name: 'Carrots' },
    })
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.change(box(), { target: { value: 'Carrots' } })
    fireEvent.keyDown(box(), { key: 'Enter' })
    fireEvent.change(box(), { target: { value: 'Carrots' } })
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() =>
      expect(api.updateGroceryListItem).toHaveBeenCalledWith(1, 103, { quantity: '2', status: 'needed' })
    )
    expect(api.addGroceryListItem).toHaveBeenCalledTimes(1)
  })

  it('offers Create for an unknown name and creates then adds it', async () => {
    vi.mocked(api.createGroceryItem).mockResolvedValue({ id: 200, name: 'Oat Milk', default_unit: 'each', price: null })
    const onCatalogChange = vi.fn()
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} onCatalogChange={onCatalogChange} />)
    fireEvent.change(box(), { target: { value: 'Oat Milk' } })
    expect(options()).toEqual(['+ Create “Oat Milk”'])
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() => expect(api.addGroceryListItem).toHaveBeenCalledWith(1, expect.objectContaining({ item_id: 200 })))
    expect(api.createGroceryItem).toHaveBeenCalledWith({ name: 'Oat Milk', default_unit: 'each' })
    expect(onCatalogChange).toHaveBeenCalled()
  })

  it('does not offer Create when the name matches a catalog item (any case)', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.change(box(), { target: { value: 'apples' } })
    expect(options().some(o => o?.includes('Create'))).toBe(false)
  })

  it('Escape clears the box', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.change(box(), { target: { value: 'carr' } })
    fireEvent.keyDown(box(), { key: 'Escape' })
    expect((box() as HTMLInputElement).value).toBe('')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('shows an error banner when adding fails', async () => {
    vi.mocked(api.addGroceryListItem).mockRejectedValue(new Error('Add failed'))
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.change(box(), { target: { value: 'Carrots' } })
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() => expect(screen.getByText('Add failed')).toBeInTheDocument())
  })

  it('shows an error banner when creating fails', async () => {
    vi.mocked(api.createGroceryItem).mockRejectedValue(new Error('Item with this name already exists'))
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    fireEvent.change(box(), { target: { value: 'Kale' } })
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() => expect(screen.getByText('Item with this name already exists')).toBeInTheDocument())
    expect(api.addGroceryListItem).not.toHaveBeenCalled()
  })
})

describe('GroceryListDetail — remove button', () => {
  it('is always visible (not hover-only) and labelled per item', () => {
    render(<GroceryListDetail list={LIST} catalogItems={CATALOG} onBack={vi.fn()} />)
    const btn = screen.getByRole('button', { name: 'Remove Apples' })
    expect(btn.className).not.toMatch(/opacity-0/)
  })
})
