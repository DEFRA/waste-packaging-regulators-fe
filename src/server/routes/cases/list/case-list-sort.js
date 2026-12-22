// The case list's column sort. The page URL carries it as `?sort=<column>[<dir>]`
// (the form wrcSortingColumnHeader links to); the Case Management API takes the
// same column and direction as separate `sort` and `dir` params.

// The columns each tab can be sorted by. `assignee` is the case's assignee,
// shown as "Assigned to" on the Assigned to team tab and "Actioned by" on the
// Completed tab.
const LIST_COLUMNS = ['name', 'date', 'status']
export const SORT_COLUMNS_BY_TAB = {
  unassigned: LIST_COLUMNS,
  'assigned-to-me': LIST_COLUMNS,
  'assigned-to-team': [...LIST_COLUMNS, 'assignee'],
  completed: [...LIST_COLUMNS, 'assignee']
}

// Each tab's order when no sort is chosen: the open-case tabs list the
// oldest submission first, Completed lists the newest first.
const OLDEST_FIRST = { column: 'date', direction: 'asc' }
export const DEFAULT_SORT_BY_TAB = {
  unassigned: OLDEST_FIRST,
  'assigned-to-me': OLDEST_FIRST,
  'assigned-to-team': OLDEST_FIRST,
  completed: { column: 'date', direction: 'desc' }
}

export const CASE_SORT_QUERY_PATTERN =
  /^(name|date|status|assignee)\[(asc|desc)\]$/

export function parseCaseSort(rawSort) {
  if (typeof rawSort !== 'string') {
    return null
  }
  const match = CASE_SORT_QUERY_PATTERN.exec(rawSort)
  if (!match) {
    return null
  }
  return { column: match[1], direction: match[2] }
}

// Whether `rawSort` names a column that `tab` can't be sorted by.
export function isUnsortableColumnForTab(rawSort, tab) {
  const sort = parseCaseSort(rawSort)
  return Boolean(sort && !SORT_COLUMNS_BY_TAB[tab].includes(sort.column))
}

export function formatCaseSortQuery(sort) {
  return sort ? `${sort.column}[${sort.direction}]` : null
}

export function toCaseApiSort(sort) {
  return sort ? { sort: sort.column, dir: sort.direction } : {}
}
