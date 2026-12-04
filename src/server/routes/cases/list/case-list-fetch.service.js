import {
  COMPLIANCE_SCHEMES,
  DIRECT_PRODUCERS,
  PAGE_SIZE
} from '#server/routes/certificatesOfCompliance/common/constants.js'
import { createCaseManagementApiService } from '#services/case-management-api.service.js'

export const CASE_PRODUCER_TYPE_BY_ORGANISATION_TYPE = {
  [DIRECT_PRODUCERS]: 'DIRECT_PRODUCER',
  [COMPLIANCE_SCHEMES]: 'COMPLIANCE_SCHEME'
}

const QUERY_FILTER_BY_TAB = {
  unassigned: () => ({ unassigned: true }),
  'assigned-to-me': (sessionUser) => ({ assigneeId: sessionUser.id })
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
  { producerType, tab = 'unassigned', page = 1, pageSize = PAGE_SIZE, api } = {}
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

export async function fetchCasesListData(
  sessionUser,
  traceId,
  {
    organisationType = DIRECT_PRODUCERS,
    tab = 'unassigned',
    page = 1,
    pageSize = PAGE_SIZE
  } = {}
) {
  const producerType = CASE_PRODUCER_TYPE_BY_ORGANISATION_TYPE[organisationType]
  if (!producerType) {
    return {
      items: [],
      counts: {
        unassigned: 0,
        'assigned-to-me': 0,
        'assigned-to-team': 0,
        completed: 0
      },
      currentPage: page,
      totalPages: 1
    }
  }

  const api = createCaseManagementApiService({ sessionUser })

  const [unassignedResult, assignedToMeResult] = await Promise.all([
    fetchCsocCases(sessionUser, traceId, {
      producerType,
      tab: 'unassigned',
      page: tab === 'unassigned' ? page : 1,
      pageSize: tab === 'unassigned' ? pageSize : 1,
      api
    }),
    fetchCsocCases(sessionUser, traceId, {
      producerType,
      tab: 'assigned-to-me',
      page: tab === 'assigned-to-me' ? page : 1,
      pageSize: tab === 'assigned-to-me' ? pageSize : 1,
      api
    })
  ])

  const counts = {
    unassigned: unassignedResult.totalCount,
    'assigned-to-me': assignedToMeResult.totalCount,
    'assigned-to-team': 0,
    completed: 0
  }

  const resultsByTab = {
    unassigned: unassignedResult,
    'assigned-to-me': assignedToMeResult
  }
  let activeResult = resultsByTab[tab] ?? {
    items: [],
    totalCount: 0,
    page,
    pageSize
  }
  let currentPage = page

  if (
    QUERY_FILTER_BY_TAB[tab] &&
    activeResult.items.length === 0 &&
    activeResult.totalCount > 0 &&
    page > 1
  ) {
    const lastPage = Math.ceil(activeResult.totalCount / pageSize)
    if (page > lastPage) {
      activeResult = await fetchCsocCases(sessionUser, traceId, {
        producerType,
        tab,
        page: lastPage,
        pageSize,
        api
      })
      counts[tab] = activeResult.totalCount
      currentPage = lastPage
    }
  }

  const totalPages = QUERY_FILTER_BY_TAB[tab]
    ? Math.ceil(activeResult.totalCount / pageSize) || 1
    : 1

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
