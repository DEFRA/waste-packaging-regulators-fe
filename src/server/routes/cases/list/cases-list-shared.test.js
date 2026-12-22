import { mergeListErrors } from './cases-list-shared.js'

describe('mergeListErrors', () => {
  const searchErrors = {
    summary: [{ text: 'Enter at least 3 characters', href: '#search' }],
    search: { text: 'Enter at least 3 characters' }
  }
  const selectionErrors = {
    summary: [
      { text: 'Select a submission to unassign', href: '#case-selection-error' }
    ],
    selection: { text: 'Select a submission to unassign' }
  }

  test('returns null when neither error set is present', () => {
    expect(mergeListErrors(null, null)).toBeNull()
  })

  test('returns search errors when only search failed', () => {
    expect(mergeListErrors(null, searchErrors)).toBe(searchErrors)
  })

  test('returns selection errors when only selection failed', () => {
    expect(mergeListErrors(selectionErrors, null)).toBe(selectionErrors)
  })

  test('combines summary links when both search and selection failed', () => {
    expect(mergeListErrors(selectionErrors, searchErrors)).toEqual({
      summary: [...searchErrors.summary, ...selectionErrors.summary],
      search: searchErrors.search,
      selection: selectionErrors.selection
    })
  })
})
