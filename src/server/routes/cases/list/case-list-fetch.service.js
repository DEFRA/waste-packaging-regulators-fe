import {
  CM_CASE_TYPE_CSOC,
  CM_CASE_TYPE_CSOC_CANCELLED_AFTER_ACCEPTANCE,
  CSOC_LIST_CASE_TYPES
} from '#server/routes/cases/common/constants.js'
import {
  COMPLIANCE_SCHEMES,
  DIRECT_PRODUCERS,
  PAGE_SIZE
} from '#server/routes/certificatesOfCompliance/common/constants.js'
import { createCaseManagementApiService } from '#services/case-management-api.service.js'

const TAB_UNASSIGNED = 'unassigned'
const TAB_ASSIGNED_TO_ME = 'assigned-to-me'
const TAB_COMPLETED = 'completed'
const FIRST_PAGE = 1
const COUNT_PROBE_PAGE_SIZE = 1
const MIN_TOTAL_PAGES = 1
const CANCELLED_AFTER_ACCEPTANCE_PAGE_SIZE = 100

const EMPTY_COUNTS = {
  [TAB_UNASSIGNED]: 0,
  [TAB_ASSIGNED_TO_ME]: 0,
  'assigned-to-team': 0,
  completed: 0
}

export const CASE_PRODUCER_TYPE_BY_ORGANISATION_TYPE = {
  [DIRECT_PRODUCERS]: 'DIRECT_PRODUCER',
  [COMPLIANCE_SCHEMES]: 'COMPLIANCE_SCHEME'
}

function isSupportedTab(tab) {
  return (
    tab === TAB_UNASSIGNED ||
    tab === TAB_ASSIGNED_TO_ME ||
    tab === TAB_COMPLETED
  )
}

function buildTabFilter(tab, sessionUser) {
  if (tab === TAB_UNASSIGNED) {
    return { unassigned: true, isTerminal: false }
  }
  if (tab === TAB_ASSIGNED_TO_ME) {
    return { assigneeId: sessionUser.id, isTerminal: false }
  }
  if (tab === TAB_COMPLETED) {
    return { isTerminal: true }
  }
  return null
}

function displayFieldValue(displayData, fieldName) {
  const field = displayData?.[fieldName]
  if (field == null) {
    return null
  }
  if (typeof field === 'object' && field !== null && 'value' in field) {
    return field.value ?? null
  }
  return String(field)
}

function belongsOnUnassignedTab(item) {
  return (
    item.caseType === CM_CASE_TYPE_CSOC_CANCELLED_AFTER_ACCEPTANCE &&
    !item.assignedToId &&
    !item.closedById &&
    !item.closedByName
  )
}

async function listCasesBelongingOnUnassignedTab(
  client,
  producerType,
  traceId
) {
  const listing = await client.listCases(
    {
      caseType: CM_CASE_TYPE_CSOC_CANCELLED_AFTER_ACCEPTANCE,
      producerType,
      unassigned: true,
      page: FIRST_PAGE,
      pageSize: CANCELLED_AFTER_ACCEPTANCE_PAGE_SIZE
    },
    traceId
  )
  return (listing.items ?? []).filter(belongsOnUnassignedTab)
}

export function mapCaseListItemToRow(item) {
  const displayData = item.displayData ?? {}
  return {
    caseId: item.id,
    caseType: item.caseType ?? null,
    organisationName: displayFieldValue(displayData, 'organisationName'),
    organisationId: displayFieldValue(displayData, 'organisationReference'),
    dateSubmitted: item.submittedAt ?? null,
    submissionStatus: item.stateId ?? null,
    producerType: item.producerType ?? null,
    // Cases closed before Case Management recorded who closed them keep their assignee.
    actionedBy: item.closedByName ?? item.assignedToName ?? null
  }
}

function toMappedPage(
  listing,
  page,
  pageSize,
  { items = listing.items ?? [], totalCount = listing.totalCount ?? 0 } = {}
) {
  return {
    items: items.map(mapCaseListItemToRow),
    totalCount,
    page: listing.page ?? page,
    pageSize: listing.pageSize ?? pageSize
  }
}

function listTabCases(
  client,
  { caseType, producerType, tabFilter, page, pageSize },
  traceId
) {
  return client.listCases(
    {
      caseType,
      producerType,
      ...tabFilter,
      page,
      pageSize
    },
    traceId
  )
}

async function fetchUnassignedCsocCases(
  client,
  { producerType, tabFilter, page, pageSize },
  traceId
) {
  const [openListing, extraUnassigned] = await Promise.all([
    listTabCases(
      client,
      {
        caseType: CM_CASE_TYPE_CSOC,
        producerType,
        tabFilter,
        page,
        pageSize
      },
      traceId
    ),
    listCasesBelongingOnUnassignedTab(client, producerType, traceId)
  ])
  const openItems = openListing.items ?? []
  const items =
    page === FIRST_PAGE ? [...extraUnassigned, ...openItems] : openItems
  return toMappedPage(openListing, page, pageSize, {
    items,
    totalCount: (openListing.totalCount ?? 0) + extraUnassigned.length
  })
}

async function fetchCompletedCsocCases(
  client,
  { producerType, tabFilter, page, pageSize },
  traceId
) {
  const [listing, extraUnassigned] = await Promise.all([
    listTabCases(
      client,
      {
        caseType: CSOC_LIST_CASE_TYPES,
        producerType,
        tabFilter,
        page,
        pageSize
      },
      traceId
    ),
    listCasesBelongingOnUnassignedTab(client, producerType, traceId)
  ])
  const extraUnassignedIds = new Set(extraUnassigned.map((item) => item.id))
  return toMappedPage(listing, page, pageSize, {
    items: (listing.items ?? []).filter(
      (item) => !extraUnassignedIds.has(item.id)
    ),
    totalCount: Math.max((listing.totalCount ?? 0) - extraUnassigned.length, 0)
  })
}

export async function fetchCsocCases(
  sessionUser,
  traceId,
  {
    producerType,
    tab = TAB_UNASSIGNED,
    page = FIRST_PAGE,
    pageSize = PAGE_SIZE,
    api
  } = {}
) {
  const tabFilter = buildTabFilter(tab, sessionUser)
  if (!tabFilter) {
    return { items: [], totalCount: 0, page, pageSize }
  }

  const client = api ?? createCaseManagementApiService({ sessionUser })
  const query = { producerType, tabFilter, page, pageSize }

  if (tab === TAB_UNASSIGNED) {
    return fetchUnassignedCsocCases(client, query, traceId)
  }
  if (tab === TAB_COMPLETED) {
    return fetchCompletedCsocCases(client, query, traceId)
  }

  const listing = await listTabCases(
    client,
    { caseType: CSOC_LIST_CASE_TYPES, ...query },
    traceId
  )
  return toMappedPage(listing, page, pageSize)
}

function fetchTabForList(
  sessionUser,
  traceId,
  { producerType, targetTab, activeTab, page, pageSize, api }
) {
  const isActive = activeTab === targetTab
  return fetchCsocCases(sessionUser, traceId, {
    producerType,
    tab: targetTab,
    page: isActive ? page : FIRST_PAGE,
    pageSize: isActive ? pageSize : COUNT_PROBE_PAGE_SIZE,
    api
  })
}

async function clampToLastPageIfOutOfRange(
  sessionUser,
  traceId,
  { producerType, tab, page, pageSize, api, activeResult }
) {
  if (
    !isSupportedTab(tab) ||
    activeResult.items.length > 0 ||
    activeResult.totalCount === 0 ||
    page <= FIRST_PAGE
  ) {
    return { activeResult, currentPage: page }
  }

  const lastPage = Math.ceil(activeResult.totalCount / pageSize)
  if (page <= lastPage) {
    return { activeResult, currentPage: page }
  }

  const clampedResult = await fetchCsocCases(sessionUser, traceId, {
    producerType,
    tab,
    page: lastPage,
    pageSize,
    api
  })
  return { activeResult: clampedResult, currentPage: lastPage }
}

function emptyCasesListData(page) {
  return {
    items: [],
    counts: { ...EMPTY_COUNTS },
    currentPage: page,
    totalPages: MIN_TOTAL_PAGES
  }
}

function fetchTabListContext(sessionUser, traceId, context) {
  const { producerType, tab, page, pageSize, api } = context
  const shared = { producerType, activeTab: tab, page, pageSize, api }
  return Promise.all([
    fetchTabForList(sessionUser, traceId, {
      ...shared,
      targetTab: TAB_UNASSIGNED
    }),
    fetchTabForList(sessionUser, traceId, {
      ...shared,
      targetTab: TAB_ASSIGNED_TO_ME
    }),
    fetchTabForList(sessionUser, traceId, {
      ...shared,
      targetTab: TAB_COMPLETED
    })
  ])
}

function buildTabCountsAndResults(
  unassignedResult,
  assignedToMeResult,
  completedResult
) {
  return {
    counts: {
      ...EMPTY_COUNTS,
      [TAB_UNASSIGNED]: unassignedResult.totalCount,
      [TAB_ASSIGNED_TO_ME]: assignedToMeResult.totalCount,
      [TAB_COMPLETED]: completedResult.totalCount
    },
    resultsByTab: {
      [TAB_UNASSIGNED]: unassignedResult,
      [TAB_ASSIGNED_TO_ME]: assignedToMeResult,
      [TAB_COMPLETED]: completedResult
    }
  }
}

async function resolveActiveTabPage(
  sessionUser,
  traceId,
  { producerType, tab, page, pageSize, api, initialResult }
) {
  const { activeResult, currentPage } = await clampToLastPageIfOutOfRange(
    sessionUser,
    traceId,
    { producerType, tab, page, pageSize, api, activeResult: initialResult }
  )
  const isActiveSupported = isSupportedTab(tab)
  const totalPages = isActiveSupported
    ? Math.ceil(activeResult.totalCount / pageSize) || MIN_TOTAL_PAGES
    : MIN_TOTAL_PAGES
  return { activeResult, currentPage, totalPages, isActiveSupported }
}

export async function fetchCasesListData(
  sessionUser,
  traceId,
  {
    organisationType = DIRECT_PRODUCERS,
    tab = TAB_UNASSIGNED,
    page = FIRST_PAGE,
    pageSize = PAGE_SIZE
  } = {}
) {
  const producerType = CASE_PRODUCER_TYPE_BY_ORGANISATION_TYPE[organisationType]
  if (!producerType) {
    return emptyCasesListData(page)
  }

  const api = createCaseManagementApiService({ sessionUser })
  const tabResults = await fetchTabListContext(sessionUser, traceId, {
    producerType,
    tab,
    page,
    pageSize,
    api
  })
  const { counts, resultsByTab } = buildTabCountsAndResults(...tabResults)
  const initialResult = resultsByTab[tab] ?? {
    items: [],
    totalCount: 0,
    page,
    pageSize
  }
  const { activeResult, currentPage, totalPages, isActiveSupported } =
    await resolveActiveTabPage(sessionUser, traceId, {
      producerType,
      tab,
      page,
      pageSize,
      api,
      initialResult
    })
  if (isActiveSupported) {
    counts[tab] = activeResult.totalCount
  }

  return {
    items: activeResult.items,
    counts,
    currentPage,
    totalPages
  }
}

export async function assignCsocCasesToMe(sessionUser, traceId, caseIds) {
  const api = createCaseManagementApiService({ sessionUser })
  const response = await api.assignCases(
    {
      caseIds,
      assigneeId: sessionUser.id,
      assigneeName: sessionUser.name,
      actorName: sessionUser.name,
      onlyIfUnassigned: true
    },
    traceId
  )

  return {
    assigned: response?.assigned ?? [],
    failed: response?.failed ?? []
  }
}

export async function unassignCsocCases(sessionUser, traceId, caseIds) {
  const api = createCaseManagementApiService({ sessionUser })
  const response = await api.unassignCases(
    {
      caseIds,
      actorName: sessionUser.name
    },
    traceId
  )

  return {
    unassigned: response?.unassigned ?? [],
    failed: response?.failed ?? []
  }
}
