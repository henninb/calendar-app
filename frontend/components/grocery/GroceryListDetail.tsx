'use client'
import React, { useState, useEffect, useRef } from 'react'
import {
  addGroceryListItem, updateGroceryListItem, removeGroceryListItem,
  updateGroceryList, fetchGroceryList, createGroceryItem,
} from '@/lib/api'
import {
  GROCERY_UNITS, LIST_STATUS_CLS, LIST_STATUS_LABEL,
  NEXT_STATUS, NEXT_STATUS_LABEL, fmtPrice, listSummary,
} from './helpers'
import type { GroceryList, ListItem, CatalogItem } from './helpers'
import QuickAddBar from './QuickAddBar'

interface ItemRowForm {
  quantity: string
  unit: string
  price: string
}

interface GroceryListDetailProps {
  list: GroceryList
  catalogItems: CatalogItem[]
  onBack: () => void
  onListChanged?: (list: GroceryList) => void
  /** Called after a new catalog item is created from the quick-add bar, so the parent can refetch. */
  onCatalogChange?: () => void
}

const FLASH_MS = 1500

export default function GroceryListDetail({ list: initialList, catalogItems, onBack, onListChanged, onCatalogChange }: GroceryListDetailProps) {
  const [list, setList]           = useState<GroceryList>(initialList)
  const [advancing, setAdvancing] = useState(false)
  const [error, setError]         = useState<string | null>(null)
  const [flashId, setFlashId]     = useState<number | null>(null)
  const [announce, setAnnounce]   = useState('')

  // Latest list for queued adds (state in closures goes stale between rapid Enter presses).
  const listRef = useRef(list)
  useEffect(() => { listRef.current = list }, [list])
  // Adds run one at a time so adding the same item twice quickly bumps instead of racing to a 409.
  const queueRef = useRef<Promise<void>>(Promise.resolve())
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (flashTimer.current) clearTimeout(flashTimer.current) }, [])

  React.useEffect(() => { setList(initialList) }, [initialList])

  function flash(itemId: number) {
    setFlashId(itemId)
    if (flashTimer.current) clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setFlashId(null), FLASH_MS)
  }

  function enqueue(op: () => Promise<void>) {
    queueRef.current = queueRef.current.then(op).catch(err => {
      setError(err instanceof Error ? err.message : String(err))
    })
  }

  function commitList(next: GroceryList) {
    listRef.current = next
    setList(next)
  }

  async function addOrBump(item: CatalogItem) {
    const current = listRef.current
    const existing = current.items.find(i => i.item_id === item.id)
    if (existing) {
      const quantity = String(parseFloat(String(existing.quantity)) + 1)
      commitList({
        ...current,
        items: current.items.map(i => i.id === existing.id ? { ...i, quantity, status: 'needed' } : i),
      })
      flash(item.id)
      setAnnounce(`${item.name} quantity ${quantity}`)
      try {
        await updateGroceryListItem(current.id, item.id, { quantity, status: 'needed' })
      } catch (err) {
        await reload()
        throw err
      }
      onListChanged?.(listRef.current)
      return
    }
    const created: ListItem | null = await addGroceryListItem(current.id, {
      item_id:  item.id,
      quantity: '1',
      unit:     item.default_unit,
      price:    item.price ?? null,
    })
    if (created?.item) {
      const next = { ...listRef.current, items: [...listRef.current.items, created] }
      commitList(next)
      onListChanged?.(next)
    } else {
      await reload()
    }
    flash(item.id)
    setAnnounce(`Added ${item.name}`)
  }

  function handleQuickAdd(item: CatalogItem) {
    enqueue(() => addOrBump(item))
  }

  function handleQuickCreate(name: string) {
    enqueue(async () => {
      const item: CatalogItem = await createGroceryItem({ name, default_unit: 'each' })
      onCatalogChange?.()
      await addOrBump(item)
    })
  }

  async function reload() {
    try {
      const fresh: GroceryList = await fetchGroceryList(list.id)
      commitList(fresh)
      onListChanged?.(fresh)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  async function togglePurchased(listItem: ListItem) {
    const next = listItem.status === 'purchased' ? 'needed' : 'purchased'
    setList(prev => ({
      ...prev,
      items: prev.items.map(i => i.id === listItem.id ? { ...i, status: next } : i),
    }))
    try {
      await updateGroceryListItem(list.id, listItem.item_id, { status: next })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      reload()
    }
  }

  async function removeItem(listItem: ListItem) {
    setList(prev => ({ ...prev, items: prev.items.filter(i => i.id !== listItem.id) }))
    try {
      await removeGroceryListItem(list.id, listItem.item_id)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      reload()
    }
  }

  async function handleAdvance() {
    const next = NEXT_STATUS[list.status]
    if (!next) return
    setAdvancing(true)
    try {
      const payload: Record<string, unknown> = { status: next }
      if (next === 'completed') payload.shopping_date = new Date().toISOString().slice(0, 10)
      const updated = await updateGroceryList(list.id, payload)
      setList(prev => ({ ...prev, ...updated }))
      onListChanged?.({ ...list, ...updated })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setAdvancing(false)
    }
  }

  const { total, done } = listSummary(list.items)
  const needed    = list.items.filter(i => i.status === 'needed').sort((a, b) => a.item.name.localeCompare(b.item.name))
  const purchased = list.items.filter(i => i.status === 'purchased').sort((a, b) => a.item.name.localeCompare(b.item.name))
  const nextStatus = NEXT_STATUS[list.status]

  const totalCost = list.items.reduce((sum, i) => {
    return i.price != null ? sum + parseFloat(String(i.price)) * parseFloat(String(i.quantity)) : sum
  }, 0)

  return (
    <div>
      <div className="flex items-center gap-3 mb-5 print:hidden">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
        >
          ← Back to Lists
        </button>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-xl font-semibold text-slate-800 dark:text-slate-100">{list.name}</h2>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${LIST_STATUS_CLS[list.status]}`}>
              {LIST_STATUS_LABEL[list.status]}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {list.store?.name && <span className="mr-3">🏪 {list.store.name}</span>}
            {list.shopping_date && <span className="mr-3">📅 {list.shopping_date}</span>}
            <span>{done}/{total} items purchased</span>
            {totalCost > 0 && <span className="ml-3">· ${totalCost.toFixed(2)} total</span>}
          </p>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          {nextStatus && (
            <button
              onClick={handleAdvance}
              disabled={advancing}
              className="px-3.5 py-1.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 transition-all"
            >
              {advancing ? '…' : NEXT_STATUS_LABEL[list.status]}
            </button>
          )}
          <button
            onClick={() => window.print()}
            className="px-3.5 py-1.5 rounded-lg text-sm font-medium
              bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300
              hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            🖨 Print
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 mb-4 rounded-xl
          bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60
          text-red-700 dark:text-red-400 text-sm">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="flex-shrink-0 text-lg leading-none">✕</button>
        </div>
      )}

      {list.status !== 'completed' && (
        <QuickAddBar
          catalogItems={catalogItems}
          listItems={list.items}
          onAdd={handleQuickAdd}
          onCreate={handleQuickCreate}
        />
      )}
      <p aria-live="polite" className="sr-only">{announce}</p>

      <div className="card mb-4">
        {list.items.length === 0 ? (
          <p className="text-center text-slate-400 dark:text-slate-500 text-sm py-8 italic">
            {list.status === 'completed' ? 'No items on this list.' : 'No items yet — type above to add one.'}
          </p>
        ) : (
          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: '2rem' }}></th>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Unit</th>
                  <th>Price</th>
                  <th className="print:hidden"></th>
                </tr>
              </thead>
              <tbody>
                {needed.map(li => <ItemRow key={li.id} li={li} listId={list.id} onToggle={togglePurchased} onRemove={removeItem} onUpdated={reload} flash={flashId === li.item_id} />)}
                {purchased.length > 0 && needed.length > 0 && (
                  <tr>
                    <td colSpan={6} className="py-1 px-3">
                      <div className="h-px bg-slate-200 dark:bg-slate-700" />
                    </td>
                  </tr>
                )}
                {purchased.map(li => <ItemRow key={li.id} li={li} listId={list.id} onToggle={togglePurchased} onRemove={removeItem} onUpdated={reload} flash={flashId === li.item_id} purchased />)}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  )
}

interface ItemRowProps {
  li: ListItem
  listId: number
  onToggle: (li: ListItem) => void
  onRemove: (li: ListItem) => void
  onUpdated: () => Promise<void>
  purchased?: boolean
  flash?: boolean
}

function ItemRow({ li, listId, onToggle, onRemove, onUpdated, purchased = false, flash = false }: ItemRowProps) {
  const [editing, setEditing] = useState(false)
  const [form, setForm]       = useState<ItemRowForm>({ quantity: '', unit: '', price: '' })
  const [saving, setSaving]   = useState(false)

  function startEdit(e: React.MouseEvent) {
    e.stopPropagation()
    setForm({
      quantity: String(parseFloat(String(li.quantity))),
      unit:     li.unit,
      price:    li.price != null ? String(parseFloat(String(li.price))) : '',
    })
    setEditing(true)
  }

  async function saveEdit() {
    setSaving(true)
    try {
      await updateGroceryListItem(listId, li.item_id, {
        quantity: form.quantity || '1',
        unit:     form.unit,
        price:    form.price !== '' ? form.price : null,
      })
      await onUpdated()
      setEditing(false)
    } catch {
      // bubble up — parent shows error banner
    } finally {
      setSaving(false)
    }
  }

  function cancelEdit() { setEditing(false) }
  function set<K extends keyof ItemRowForm>(field: K, value: ItemRowForm[K]) {
    setForm(p => ({ ...p, [field]: value }))
  }

  const inputCls = 'px-2 py-1 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500'

  if (editing) {
    return (
      <tr>
        <td>
          <input
            type="checkbox"
            checked={purchased}
            onChange={() => onToggle(li)}
            className="w-4 h-4 rounded accent-emerald-500 cursor-pointer"
          />
        </td>
        <td className="font-medium text-slate-800 dark:text-slate-100">{li.item.name}</td>
        <td>
          <input
            autoFocus
            type="number"
            min="0"
            step="0.001"
            value={form.quantity}
            onChange={e => set('quantity', e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') cancelEdit() }}
            className={`${inputCls} w-20`}
          />
        </td>
        <td>
          <select
            value={form.unit}
            onChange={e => set('unit', e.target.value)}
            className={`${inputCls} w-24`}
          >
            {GROCERY_UNITS.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
        </td>
        <td>
          <input
            type="number"
            min="0"
            step="0.01"
            value={form.price}
            onChange={e => set('price', e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') cancelEdit() }}
            placeholder="—"
            className={`${inputCls} w-24`}
          />
        </td>
        <td className="print:hidden">
          <div className="flex items-center gap-1">
            <button onClick={saveEdit} disabled={saving} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-white disabled:opacity-50 transition-colors">
              {saving ? '…' : 'Save'}
            </button>
            <button onClick={cancelEdit} className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors">
              Cancel
            </button>
          </div>
        </td>
      </tr>
    )
  }

  return (
    <tr className={`group transition-colors duration-700 ${purchased ? 'opacity-50' : ''} ${flash ? 'bg-emerald-50 dark:bg-emerald-500/15' : ''}`}>
      <td>
        <input
          type="checkbox"
          checked={purchased}
          onChange={() => onToggle(li)}
          className="w-4 h-4 rounded accent-emerald-500 cursor-pointer"
        />
      </td>
      <td className={`font-medium ${purchased ? 'line-through text-slate-400 dark:text-slate-500' : ''}`}>
        {li.item.name}
      </td>
      <td onClick={startEdit} title="Click to edit" className="editable-cell text-slate-500 dark:text-slate-400 text-sm whitespace-nowrap cursor-pointer">
        {parseFloat(String(li.quantity)) % 1 === 0 ? parseFloat(String(li.quantity)) : parseFloat(String(li.quantity))}
      </td>
      <td onClick={startEdit} title="Click to edit" className="editable-cell text-slate-500 dark:text-slate-400 text-sm cursor-pointer">
        {li.unit}
      </td>
      <td onClick={startEdit} title="Click to edit" className="editable-cell text-slate-500 dark:text-slate-400 text-sm whitespace-nowrap cursor-pointer">
        {fmtPrice(li.price != null ? parseFloat(String(li.price)) : null)}
      </td>
      <td className="print:hidden">
        <button
          onClick={() => onRemove(li)}
          title="Remove from list"
          aria-label={`Remove ${li.item.name}`}
          className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors text-sm"
        >✕</button>
      </td>
    </tr>
  )
}
