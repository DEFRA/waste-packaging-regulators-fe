const DEFAULT_LIST_PAGE_SIZE = 20

function caseTypesInclude(caseTypes, itemCaseType) {
  if (!caseTypes?.length) {
    return true
  }
  return caseTypes.some(
    (type) => String(type).toLowerCase() === String(itemCaseType).toLowerCase()
  )
}

function caseMatchesListFilters(item, filters) {
  if (filters.nation && item.nation !== filters.nation) {
    return false
  }
  if (!caseTypesInclude(filters.caseTypes, item.caseType)) {
    return false
  }
  if (filters.unassignedOnly && item.assignedToId) {
    return false
  }
  if (filters.isTerminal != null && item.isTerminal !== filters.isTerminal) {
    return false
  }
  if (
    filters.producerTypes?.length &&
    !filters.producerTypes.includes(item.producerType)
  ) {
    return false
  }
  return true
}

function paginateItems(items, page, pageSize) {
  const safePage = Math.max(1, page ?? 1)
  const safePageSize = Math.max(1, pageSize ?? DEFAULT_LIST_PAGE_SIZE)
  const start = (safePage - 1) * safePageSize

  return {
    items: items.slice(start, start + safePageSize),
    totalCount: items.length,
    page: safePage,
    pageSize: safePageSize
  }
}

export function createCaseManagementStore(records = []) {
  const cases = [...records]

  function listCases(filters) {
    const filtered = cases.filter((item) =>
      caseMatchesListFilters(item, filters)
    )
    return paginateItems(filtered, filters.page, filters.pageSize)
  }

  function getCaseById(id, nation) {
    const found = cases.find((item) => item.id === id)
    if (!found) {
      return null
    }
    if (nation && found.nation !== nation) {
      return null
    }
    return found
  }

  return { listCases, getCaseById }
}
