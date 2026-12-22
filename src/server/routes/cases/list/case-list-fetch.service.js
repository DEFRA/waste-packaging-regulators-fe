import {
  COMPLIANCE_SCHEMES,
  DIRECT_PRODUCERS,
  PAGE_SIZE
} from '#server/routes/certificatesOfCompliance/common/constants.js'
import { CM_CASE_TYPE_CSOC } from '../common/constants.js'
import { createCaseManagementApiService } from '#services/case-management-api.service.js'
import { toCaseApiSort } from './case-list-sort.js'

const TAB_UNASSIGNED = 'unassigned'
const TAB_ASSIGNED_TO_ME = 'assigned-to-me'
const TAB_ASSIGNED_TO_TEAM = 'assigned-to-team'
const TAB_COMPLETED = 'completed'
const FIRST_PAGE = 1
const COUNT_PROBE_PAGE_SIZE = 1
const MIN_TOTAL_PAGES = 1

const EMPTY_COUNTS = {
  [TAB_UNASSIGNED]: 0,
  [TAB_ASSIGNED_TO_ME]: 0,
  [TAB_ASSIGNED_TO_TEAM]: 0,
  completed: 0
}

export const CASE_PRODUCER_TYPE_BY_ORGANISATION_TYPE = {
  [DIRECT_PRODUCERS]: 'DIRECT_PRODUCER',
  [COMPLIANCE_SCHEMES]: 'COMPLIANCE_SCHEME'
}

function buildTabFilter(tab) {
  switch (tab) {
    case TAB_UNASSIGNED:
      return { assignedTo: ['nobody'], isTerminal: false }
    case TAB_ASSIGNED_TO_ME:
      return { assignedTo: ['self'], isTerminal: false }
    case TAB_ASSIGNED_TO_TEAM:
      return { assignedTo: ['others'], isTerminal: false } // isTerminal guards against a closed case that kept its assignee
    case TAB_COMPLETED:
      return { isTerminal: true }
    default:
      throw new Error(`Unknown case list tab '${tab}'`)
  }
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

// CSoC Date submitted is the declaration submission time stored on the case.
// Case submittedAt is when intake created the case, which can be a later day.
function caseDateSubmitted(item) {
  return (
    displayFieldValue(item.displayData, 'dateSubmitted') ??
    item.submittedAt ??
    null
  )
}

export function mapCaseListItemToRow(item) {
  const displayData = item.displayData ?? {}
  return {
    caseId: item.id,
    organisationName: displayFieldValue(displayData, 'organisationName'),
    organisationId: displayFieldValue(displayData, 'organisationReference'),
    dateSubmitted: caseDateSubmitted(item),
    submissionStatus: item.stateId ?? null,
    producerType: item.producerType ?? null,
    // Cases closed before Case Management recorded who closed them keep their assignee.
    actionedBy: item.closedByName ?? item.assignedToName ?? null,
    assignedTo: item.assignedToName ?? null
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
    sort = null,
    api
  } = {}
) {
  const tabFilter = buildTabFilter(tab)
  const client = api ?? createCaseManagementApiService({ sessionUser })
  const response = await client.listCases(
    {
      caseType: CM_CASE_TYPE_CSOC,
      producerType,
      ...tabFilter,
      page,
      pageSize,
      ...toCaseApiSort(sort)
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
  { producerType, targetTab, activeTab, page, pageSize, sort, api }
) {
  const isActive = activeTab === targetTab
  return fetchCsocCases(sessionUser, traceId, {
    producerType,
    tab: targetTab,
    page: isActive ? page : FIRST_PAGE,
    pageSize: isActive ? pageSize : COUNT_PROBE_PAGE_SIZE,
    sort: isActive ? sort : null,
    api
  })
}

async function clampToLastPageIfOutOfRange(
  sessionUser,
  traceId,
  { producerType, tab, page, pageSize, sort, api, activeResult }
) {
  if (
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
    sort,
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
  const { producerType, tab, page, pageSize, sort, api } = context
  const shared = { producerType, activeTab: tab, page, pageSize, sort, api }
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
      targetTab: TAB_ASSIGNED_TO_TEAM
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
  assignedToTeamResult,
  completedResult
) {
  return {
    counts: {
      ...EMPTY_COUNTS,
      [TAB_UNASSIGNED]: unassignedResult.totalCount,
      [TAB_ASSIGNED_TO_ME]: assignedToMeResult.totalCount,
      [TAB_ASSIGNED_TO_TEAM]: assignedToTeamResult.totalCount,
      [TAB_COMPLETED]: completedResult.totalCount
    },
    resultsByTab: {
      [TAB_UNASSIGNED]: unassignedResult,
      [TAB_ASSIGNED_TO_ME]: assignedToMeResult,
      [TAB_ASSIGNED_TO_TEAM]: assignedToTeamResult,
      [TAB_COMPLETED]: completedResult
    }
  }
}

async function resolveActiveTabPage(
  sessionUser,
  traceId,
  { producerType, tab, page, pageSize, sort, api, initialResult }
) {
  const { activeResult, currentPage } = await clampToLastPageIfOutOfRange(
    sessionUser,
    traceId,
    {
      producerType,
      tab,
      page,
      pageSize,
      sort,
      api,
      activeResult: initialResult
    }
  )
  const totalPages =
    Math.ceil(activeResult.totalCount / pageSize) || MIN_TOTAL_PAGES
  return { activeResult, currentPage, totalPages }
}

export async function fetchCasesListData(
  sessionUser,
  traceId,
  {
    organisationType = DIRECT_PRODUCERS,
    tab = TAB_UNASSIGNED,
    page = FIRST_PAGE,
    pageSize = PAGE_SIZE,
    sort = null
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
    sort,
    api
  })
  const { counts, resultsByTab } = buildTabCountsAndResults(...tabResults)
  const initialResult = resultsByTab[tab]
  const { activeResult, currentPage, totalPages } = await resolveActiveTabPage(
    sessionUser,
    traceId,
    {
      producerType,
      tab,
      page,
      pageSize,
      sort,
      api,
      initialResult
    }
  )
  counts[tab] = activeResult.totalCount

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
