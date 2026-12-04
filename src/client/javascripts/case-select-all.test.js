import { afterEach, describe, expect, it, vi } from 'vitest'
import { initCaseSelectAll } from './case-select-all.js'

function fakeCheckbox(checked = false) {
  const listeners = new Map()
  return {
    checked,
    indeterminate: false,
    closest: vi.fn(() => null),
    addEventListener: vi.fn((name, handler) => listeners.set(name, handler)),
    toggle(nextChecked) {
      this.checked = nextChecked
      listeners.get('change')?.()
    }
  }
}

function givenPage({ selectAll, items = [], scopedForm = null }) {
  const doc = {
    querySelectorAll: vi.fn((selector) => {
      if (selector.includes('data-case-select-all')) {
        return selectAll ? [selectAll] : []
      }
      return items
    })
  }

  if (selectAll && scopedForm) {
    selectAll.closest = vi.fn(() => scopedForm)
  }

  globalThis.document = doc
}

describe('initCaseSelectAll', () => {
  afterEach(() => {
    delete globalThis.document
  })

  it('does nothing when no select-all checkbox is present', () => {
    givenPage({ selectAll: null, items: [] })

    expect(() => initCaseSelectAll()).not.toThrow()
  })

  it('checks and unchecks all items in scope when select-all toggles', () => {
    const selectAll = fakeCheckbox()
    const pageItems = [fakeCheckbox(), fakeCheckbox()]
    const scopedForm = {
      querySelectorAll: vi.fn(() => pageItems)
    }
    givenPage({ selectAll, scopedForm })

    initCaseSelectAll()

    selectAll.indeterminate = true
    selectAll.toggle(true)
    expect(pageItems.every((item) => item.checked)).toBe(true)
    expect(selectAll.indeterminate).toBe(false)

    selectAll.toggle(false)
    expect(pageItems.every((item) => !item.checked)).toBe(true)
    expect(selectAll.indeterminate).toBe(false)
  })

  it('updates select-all checked and indeterminate state as items change', () => {
    const selectAll = fakeCheckbox()
    const itemA = fakeCheckbox()
    const itemB = fakeCheckbox()
    givenPage({ selectAll, items: [itemA, itemB] })

    initCaseSelectAll()
    expect(selectAll.checked).toBe(false)
    expect(selectAll.indeterminate).toBe(false)

    itemA.toggle(true)
    expect(selectAll.checked).toBe(false)
    expect(selectAll.indeterminate).toBe(true)

    itemB.toggle(true)
    expect(selectAll.checked).toBe(true)
    expect(selectAll.indeterminate).toBe(false)

    itemA.toggle(false)
    expect(selectAll.checked).toBe(false)
    expect(selectAll.indeterminate).toBe(true)

    itemB.toggle(false)
    expect(selectAll.checked).toBe(false)
    expect(selectAll.indeterminate).toBe(false)
  })
})
