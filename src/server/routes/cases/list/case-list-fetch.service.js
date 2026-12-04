import {
  COMPLIANCE_SCHEMES,
  DIRECT_PRODUCERS,
  PAGE_SIZE
} from '#server/routes/certificatesOfCompliance/common/constants.js'
import { createCaseManagementApiService } from '#services/case-management-api.service.js'

const TAB_UNASSIGNED = 'unassigned'
const TAB_ASSIGNED_TO_ME = 'assigned-to-me'
const FIRST_PAGE = 1
const COUNT_PROBE_PAGE_SIZE = 1
const MIN_TOTAL_PAGES = 1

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

const QUERY_FILTER_BY_TAB = {
  [TAB_UNASSIGNED]: () => ({ unassigned: true }),
  [TAB_ASSIGNED_TO_ME]: (sessionUser) => ({ assigneeId: sessionUser.id })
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

export function mapCaseListItemToRow(item) {
  const displayData = item.displayData ?? {}
  return {
    caseId: item.id,
    organisationName: displayFieldValue(displayData, 'organisationName'),
    organisationId:
      displayFieldValue(displayData, 'organisationId') ?? item.orgId ?? null,
    dateSubmitted: item.submittedAt ?? null,
    submissionStatus: item.stateId ?? null,
    producerType: item.producerType ?? null
  }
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
  const buildTabFilter = QUERY_FILTER_BY_TAB[tab]
  if (!buildTabFilter) {
    return { items: [], totalCount: 0, page, pageSize }
  }

  const client = api ?? createCaseManagementApiService({ sessionUser })
  const response = await client.listCases(
    {
      caseType: 'CSoC',
      producerType,
      ...buildTabFilter(sessionUser),
      isTerminal: false,
      page,
      pageSize
    },
    traceId
  )

  return {
    items: (response.items ?? []).map(mapCaseListItemToRow),
    totalCount: response.totalCount ?? 0,
    page: response.page ?? page,
    pageSize: response.pageSize ?? pageSize
  }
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
    !QUERY_FILTER_BY_TAB[tab] ||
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
    return {
      items: [],
      counts: { ...EMPTY_COUNTS },
      currentPage: page,
      totalPages: MIN_TOTAL_PAGES
    }
  }

  const api = createCaseManagementApiService({ sessionUser })
  const [unassignedResult, assignedToMeResult] = await Promise.all([
    fetchTabForList(sessionUser, traceId, {
      producerType,
      targetTab: TAB_UNASSIGNED,
      activeTab: tab,
      page,
      pageSize,
      api
    }),
    fetchTabForList(sessionUser, traceId, {
      producerType,
      targetTab: TAB_ASSIGNED_TO_ME,
      activeTab: tab,
      page,
      pageSize,
      api
    })
  ])

  const counts = {
    ...EMPTY_COUNTS,
    [TAB_UNASSIGNED]: unassignedResult.totalCount,
    [TAB_ASSIGNED_TO_ME]: assignedToMeResult.totalCount
  }

  const resultsByTab = {
    [TAB_UNASSIGNED]: unassignedResult,
    [TAB_ASSIGNED_TO_ME]: assignedToMeResult
  }
  const initialResult = resultsByTab[tab] ?? {
    items: [],
    totalCount: 0,
    page,
    pageSize
  }

  const { activeResult, currentPage } = await clampToLastPageIfOutOfRange(
    sessionUser,
    traceId,
    { producerType, tab, page, pageSize, api, activeResult: initialResult }
  )
  if (QUERY_FILTER_BY_TAB[tab]) {
    counts[tab] = activeResult.totalCount
  }

  const totalPages = QUERY_FILTER_BY_TAB[tab]
    ? Math.ceil(activeResult.totalCount / pageSize) || MIN_TOTAL_PAGES
    : MIN_TOTAL_PAGES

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
