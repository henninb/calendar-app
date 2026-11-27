import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import React from 'react'
import OnHandView from '../OnHandView'
import type { CatalogItem, OnHandRecord, Store, GroceryList } from '../helpers'

vi.mock('@/lib/api', () => ({
  fetchOnHand:       vi.fn(),
  upsertOnHand:      vi.fn(),
  deleteOnHand:      vi.fn(),
  createGroceryItem: vi.fn(),
  updateGroceryItem: vi.fn(),
  deleteGroceryItem: vi.fn(),
  fetchGroceryLists:  vi.fn(),
  createGroceryList:  vi.fn(),
  addGroceryListItem: vi.fn(),
}))

import * as api from '@/lib/api'

const STORES: Store[] = [{ id: 1, name: 'ALDI' }]

const CATALOG_ITEMS: CatalogItem[] = [
  { id: 1, name: 'Apples',  default_unit: 'each', default_store_id: 1,    default_store: { name: 'ALDI' } },
  { id: 2, name: 'Bananas', default_unit: 'lb',   default_store_id: null, default_store: null },
]

const ON_HAND: OnHandRecord[] = [
  { item_id: 1, quantity: '3', unit: 'each' },
  { item_id: 2, quantity: '0', unit: 'lb' },
]

const LISTS: GroceryList[] = [
  { id: 10, name: 'Weekly', status: 'draft', items: [
    { id: 100, item_id: 1, item: { name: 'Apples' }, quantity: '1', unit: 'each', status: 'needed' },
  ] },
  { id: 20, name: 'Old Trip', status: 'completed', items: [
    { id: 200, item_id: 2, item: { name: 'Bananas' }, quantity: '1', unit: 'lb', status: 'purchased' },
  ] },
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
  vi.mocked(api.fetchOnHand).mockResolvedValue(ON_HAND)
  vi.mocked(api.createGroceryItem).mockResolvedValue({ id: 3, name: 'Carrots', default_unit: 'each' })
  vi.mocked(api.updateGroceryItem).mockResolvedValue(null)
  vi.mocked(api.upsertOnHand).mockResolvedValue(null)
  vi.mocked(api.deleteGroceryItem).mockResolvedValue(null)
  vi.mocked(api.fetchGroceryLists).mockResolvedValue(LISTS)
  vi.mocked(api.addGroceryListItem).mockResolvedValue(null)
  vi.mocked(api.createGroceryList).mockResolvedValue({ id: 30, name: 'Costco Run', status: 'draft', items: [] })
})

describe('OnHandView — loading', () => {
  it('shows loading indicator while fetching', () => {
    vi.mocked(api.fetchOnHand).mockImplementation(() => new Promise(() => {}))
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    expect(screen.getByText('Loading…')).toBeInTheDocument()
  })
})

describe('OnHandView — rendering', () => {
  it('renders all catalog item names after loading', async () => {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    expect(screen.getByText('Bananas')).toBeInTheDocument()
  })

  it('shows default store for items that have one', async () => {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('ALDI')).toBeInTheDocument())
  })

  it('shows — for items without a default store', async () => {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('—')).toBeInTheDocument())
  })

  it('shows on-hand quantity for each item', async () => {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('shows empty catalog message when no items', async () => {
    render(<OnHandView catalogItems={[]} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText(/No catalog items yet/)).toBeInTheDocument())
  })
})

describe('OnHandView — search', () => {
  it('filters items by search text', async () => {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.change(screen.getByPlaceholderText('Search items…'), { target: { value: 'app' } })
    expect(screen.getByText('Apples')).toBeInTheDocument()
    expect(screen.queryByText('Bananas')).not.toBeInTheDocument()
  })

  it('is case-insensitive', async () => {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.change(screen.getByPlaceholderText('Search items…'), { target: { value: 'APPLE' } })
    expect(screen.getByText('Apples')).toBeInTheDocument()
  })

  it('shows no-results message when search has no matches', async () => {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.change(screen.getByPlaceholderText('Search items…'), { target: { value: 'xyz' } })
    expect(screen.getByText(/No items match your search/)).toBeInTheDocument()
  })
})

describe('OnHandView — create item panel', () => {
  it('opens add panel on FAB click', async () => {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.click(screen.getByTitle('Add catalog item'))
    expect(screen.getByText('New Catalog Item')).toBeInTheDocument()
  })

  it('disables Save Item when name is empty', async () => {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.click(screen.getByTitle('Add catalog item'))
    expect(screen.getByText('Save Item')).toBeDisabled()
  })

  it('calls createGroceryItem with correct payload and triggers catalog refresh', async () => {
    const onCatalogChange = vi.fn()
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={onCatalogChange} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.click(screen.getByTitle('Add catalog item'))
    fireEvent.change(screen.getByPlaceholderText('e.g. Bone Broth'), { target: { value: 'Carrots' } })
    fireEvent.click(screen.getByText('Save Item'))
    await waitFor(() =>
      expect(api.createGroceryItem).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Carrots', default_unit: 'each' })
      )
    )
    await waitFor(() => expect(onCatalogChange).toHaveBeenCalled())
  })
})

describe('OnHandView — delete item', () => {
  it('calls deleteGroceryItem after confirm', async () => {
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
    const onCatalogChange = vi.fn()
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={onCatalogChange} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.click(screen.getAllByTitle('Remove from catalog')[0])
    await waitFor(() => expect(api.deleteGroceryItem).toHaveBeenCalledWith(1))
    await waitFor(() => expect(onCatalogChange).toHaveBeenCalled())
  })

  it('does not call deleteGroceryItem when confirm is cancelled', async () => {
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false)
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.click(screen.getAllByTitle('Remove from catalog')[0])
    expect(api.deleteGroceryItem).not.toHaveBeenCalled()
  })

  it('shows error when deleteGroceryItem fails', async () => {
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
    vi.mocked(api.deleteGroceryItem).mockRejectedValue(new Error('Delete catalog error'))
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.click(screen.getAllByTitle('Remove from catalog')[0])
    await waitFor(() => expect(screen.getByText('Delete catalog error')).toBeInTheDocument())
  })
})

describe('OnHandView — load error', () => {
  it('shows error when fetchOnHand fails', async () => {
    vi.mocked(api.fetchOnHand).mockRejectedValue(new Error('Load error'))
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Load error')).toBeInTheDocument())
  })
})

describe('OnHandView — inline edit row', () => {
  it('opens editing UI when Edit button is clicked', async () => {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.click(screen.getAllByTitle('Edit item')[0])
    expect(screen.getByDisplayValue('Apples')).toBeInTheDocument()
  })

  it('calls updateGroceryItem and upsertOnHand when Save is clicked', async () => {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.click(screen.getAllByTitle('Edit item')[0])
    fireEvent.click(screen.getByText('Save'))
    await waitFor(() => expect(api.updateGroceryItem).toHaveBeenCalledWith(1, expect.any(Object)))
    await waitFor(() => expect(api.upsertOnHand).toHaveBeenCalledWith(1, expect.any(Object)))
  })

  it('hides editing UI when Cancel is clicked', async () => {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.click(screen.getAllByTitle('Edit item')[0])
    expect(screen.getByDisplayValue('Apples')).toBeInTheDocument()
    // AddItemPanel Cancel is first (always in DOM); edit row Cancel is second
    const cancelBtns = screen.getAllByText('Cancel')
    fireEvent.click(cancelBtns[cancelBtns.length - 1])
    expect(screen.queryByDisplayValue('Apples')).not.toBeInTheDocument()
  })

  it('shows error when saveEdit fails', async () => {
    vi.mocked(api.updateGroceryItem).mockRejectedValue(new Error('Save error'))
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.click(screen.getAllByTitle('Edit item')[0])
    fireEvent.click(screen.getByText('Save'))
    await waitFor(() => expect(screen.getByText('Save error')).toBeInTheDocument())
  })

  it('opens editing UI on quantity click', async () => {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.click(screen.getByText('3'))
    expect(screen.getByDisplayValue('Apples')).toBeInTheDocument()
  })

  it('saves edit via Enter key on name input', async () => {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.click(screen.getAllByTitle('Edit item')[0])
    fireEvent.keyDown(screen.getByDisplayValue('Apples'), { key: 'Enter' })
    await waitFor(() => expect(api.updateGroceryItem).toHaveBeenCalled())
  })

  it('cancels edit via Escape key on name input', async () => {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.click(screen.getAllByTitle('Edit item')[0])
    fireEvent.keyDown(screen.getByDisplayValue('Apples'), { key: 'Escape' })
    expect(screen.queryByDisplayValue('Apples')).not.toBeInTheDocument()
  })
})

describe('OnHandView — create item error', () => {
  it('shows error when createGroceryItem fails', async () => {
    vi.mocked(api.createGroceryItem).mockRejectedValue(new Error('Create error'))
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.click(screen.getByTitle('Add catalog item'))
    fireEvent.change(screen.getByPlaceholderText('e.g. Bone Broth'), { target: { value: 'NewItem' } })
    fireEvent.click(screen.getByText('Save Item'))
    await waitFor(() => expect(screen.getByText('Create error')).toBeInTheDocument())
  })
})

describe('OnHandView — error banner dismiss', () => {
  it('dismisses error banner when ✕ is clicked', async () => {
    vi.mocked(api.fetchOnHand).mockRejectedValue(new Error('Load error'))
    render(<OnHandView catalogItems={[]} stores={STORES} onCatalogChange={vi.fn()} />)
    await waitFor(() => expect(screen.getByText('Load error')).toBeInTheDocument())
    // With no catalog items the panel ✕ is first, error banner ✕ is second
    const xBtns = screen.getAllByText('✕')
    fireEvent.click(xBtns[xBtns.length - 1])
    expect(screen.queryByText('Load error')).not.toBeInTheDocument()
  })
})

describe('OnHandView — add to shopping list', () => {
  function renderView() {
    render(<OnHandView catalogItems={CATALOG_ITEMS} stores={STORES} onCatalogChange={vi.fn()} />)
  }

  it('shows an On list badge only for items on open lists', async () => {
    renderView()
    await waitFor(() => expect(screen.getAllByText('On list')).toHaveLength(1))
    expect(screen.getByText('On list').closest('td')).toHaveTextContent('Apples')
  })

  it('lists only open lists in the picker', async () => {
    renderView()
    await waitFor(() => expect(screen.getByText('Bananas')).toBeInTheDocument())
    fireEvent.click(screen.getByLabelText('Add Bananas to shopping list'))
    expect(screen.getByRole('menuitem', { name: /Weekly/ })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /Old Trip/ })).not.toBeInTheDocument()
  })

  it('adds 1 × default unit to the picked list', async () => {
    renderView()
    await waitFor(() => expect(screen.getByText('Bananas')).toBeInTheDocument())
    fireEvent.click(screen.getByLabelText('Add Bananas to shopping list'))
    fireEvent.click(screen.getByRole('menuitem', { name: /Weekly/ }))
    await waitFor(() =>
      expect(api.addGroceryListItem).toHaveBeenCalledWith(10, { item_id: 2, quantity: '1', unit: 'lb' }),
    )
    expect(await screen.findByText('Added Bananas to Weekly')).toBeInTheDocument()
  })

  it('disables lists that already contain the item', async () => {
    renderView()
    await waitFor(() => expect(screen.getByText('Apples')).toBeInTheDocument())
    fireEvent.click(screen.getByLabelText('Add Apples to shopping list'))
    expect(screen.getByRole('menuitem', { name: /Weekly/ })).toBeDisabled()
  })

  it('creates a new list and adds the item to it', async () => {
    renderView()
    await waitFor(() => expect(screen.getByText('Bananas')).toBeInTheDocument())
    fireEvent.click(screen.getByLabelText('Add Bananas to shopping list'))
    fireEvent.change(screen.getByPlaceholderText('New list name…'), { target: { value: 'Costco Run' } })
    fireEvent.click(screen.getByText('Create'))
    await waitFor(() => expect(api.createGroceryList).toHaveBeenCalledWith({ name: 'Costco Run' }))
    await waitFor(() =>
      expect(api.addGroceryListItem).toHaveBeenCalledWith(30, { item_id: 2, quantity: '1', unit: 'lb' }),
    )
  })

  it('closes the picker on Escape', async () => {
    renderView()
    await waitFor(() => expect(screen.getByText('Bananas')).toBeInTheDocument())
    fireEvent.click(screen.getByLabelText('Add Bananas to shopping list'))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })
})
