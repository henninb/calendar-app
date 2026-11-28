'use client'
import React, { useId, useMemo, useRef, useState } from 'react'
import { fmtPrice } from './helpers'
import type { CatalogItem, ListItem } from './helpers'

const MAX_SUGGESTIONS = 8

type Option =
  | { kind: 'item'; item: CatalogItem; onList: ListItem | undefined }
  | { kind: 'create'; name: string }

interface QuickAddBarProps {
  catalogItems: CatalogItem[]
  listItems: ListItem[]
  /** Add a catalog item (or bump it if already on the list). */
  onAdd: (item: CatalogItem) => void
  /** Create a new catalog item with this name and add it. */
  onCreate: (name: string) => void
}

/** Rank: names starting with the query first, then other substring matches, alphabetical within each. */
export function matchCatalog(catalogItems: CatalogItem[], query: string): CatalogItem[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  return catalogItems
    .filter(c => c.name.toLowerCase().includes(q))
    .sort((a, b) => {
      const aw = a.name.toLowerCase().startsWith(q) ? 0 : 1
      const bw = b.name.toLowerCase().startsWith(q) ? 0 : 1
      return aw - bw || a.name.localeCompare(b.name)
    })
    .slice(0, MAX_SUGGESTIONS)
}

export default function QuickAddBar({ catalogItems, listItems, onAdd, onCreate }: QuickAddBarProps) {
  const listboxId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(false)

  const options = useMemo<Option[]>(() => {
    const trimmed = text.trim()
    if (!trimmed) return []
    const opts: Option[] = matchCatalog(catalogItems, trimmed).map(item => ({
      kind: 'item',
      item,
      onList: listItems.find(li => li.item_id === item.id),
    }))
    const exact = catalogItems.some(c => c.name.toLowerCase() === trimmed.toLowerCase())
    if (!exact) opts.push({ kind: 'create', name: trimmed })
    return opts
  }, [text, catalogItems, listItems])

  const showList = open && options.length > 0
  const activeIdx = Math.min(active, Math.max(options.length - 1, 0))

  function choose(opt: Option) {
    if (opt.kind === 'item') onAdd(opt.item)
    else onCreate(opt.name)
    setText('')
    setActive(0)
    inputRef.current?.focus()
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' && options.length) {
      e.preventDefault()
      setOpen(true)
      setActive((activeIdx + 1) % options.length)
    } else if (e.key === 'ArrowUp' && options.length) {
      e.preventDefault()
      setOpen(true)
      setActive((activeIdx - 1 + options.length) % options.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (options.length) choose(options[activeIdx])
    } else if (e.key === 'Escape') {
      if (text) { setText(''); setActive(0) } else inputRef.current?.blur()
    }
  }

  return (
    <div className="relative mb-4 print:hidden">
      <div className="flex items-center gap-2 px-3 rounded-xl
        bg-white dark:bg-slate-800
        border border-slate-200 dark:border-slate-700
        focus-within:ring-2 focus-within:ring-blue-500/50 focus-within:border-blue-400
        transition-shadow">
        <span aria-hidden className="text-lg text-slate-400 dark:text-slate-500 select-none">+</span>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Add item"
          aria-expanded={showList}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={showList ? `${listboxId}-${activeIdx}` : undefined}
          value={text}
          onChange={e => { setText(e.target.value); setActive(0); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          placeholder="Add item…"
          autoComplete="off"
          enterKeyHint="done"
          // text-base (16px) stops iOS Safari from zooming on focus
          className="flex-1 min-w-0 py-3 bg-transparent text-base text-slate-800 dark:text-slate-100
            placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none"
        />
      </div>

      {showList && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label="Matching items"
          className="absolute z-30 left-0 right-0 mt-1 py-1 max-h-80 overflow-y-auto rounded-xl
            bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-lg"
        >
          {options.map((opt, i) => (
            <li
              key={opt.kind === 'item' ? opt.item.id : 'create'}
              id={`${listboxId}-${i}`}
              role="option"
              aria-selected={i === activeIdx}
              // mousedown + preventDefault keeps focus in the input so the next add is one keystroke away
              onMouseDown={e => { e.preventDefault(); choose(opt) }}
              onMouseEnter={() => setActive(i)}
              className={`flex items-center justify-between gap-3 px-3 py-2.5 cursor-pointer text-sm
                ${i === activeIdx ? 'bg-blue-50 dark:bg-blue-500/15' : ''}
                ${opt.kind === 'create' && i > 0 ? 'border-t border-slate-100 dark:border-slate-700' : ''}`}
            >
              {opt.kind === 'item' ? (
                <>
                  <span className="font-medium text-slate-800 dark:text-slate-100 truncate">{opt.item.name}</span>
                  <span className="flex-shrink-0 text-xs text-slate-400 dark:text-slate-500">
                    {opt.onList
                      ? `on list · ${parseFloat(String(opt.onList.quantity))} → ${parseFloat(String(opt.onList.quantity)) + 1}`
                      : [opt.item.default_unit, opt.item.price != null ? fmtPrice(parseFloat(String(opt.item.price))) : null]
                          .filter(Boolean).join(' · ')}
                  </span>
                </>
              ) : (
                <span className="text-blue-600 dark:text-blue-400 font-medium truncate">
                  + Create “{opt.name}”
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
