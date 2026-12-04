import { randomUUID } from 'node:crypto'

const DEFAULT_LIST_PAGE_SIZE = 20
const MAX_LIST_PAGE_SIZE = 100

export const MAX_BULK_ASSIGN_COUNT = 100
export const MAX_CASE_ID_LENGTH = 128
export const MAX_ASSIGNEE_ID_LENGTH = 128
export const MAX_ACTOR_NAME_LENGTH = 256

function cloneCaseRecord(record) {
  return {
    ...record,
    displayData: record.displayData
      ? Object.fromEntries(
          Object.entries(record.displayData).map(([k, v]) => [
            k,
            v && typeof v === 'object' ? { ...v } : v
          ])
        )
      : undefined,
    decision: record.decision ? { ...record.decision } : undefined,
    timeline: Array.isArray(record.timeline)
      ? record.timeline.map((entry) => ({
          ...entry,
          details: entry.details ? { ...entry.details } : undefined
        }))
      : undefined
  }
}

function toListItem(record) {
  const {
    timeline: _timeline,
    decision: _decision,
    ...rest
  } = cloneCaseRecord(record)
  return rest
}

function caseTypesInclude(caseTypes, itemCaseType) {
  if (!caseTypes?.length) {
    return true
  }
  return caseTypes.some(
    (type) => String(type).toLowerCase() === String(itemCaseType).toLowerCase()
  )
}

function stateIdsInclude(stateIds, itemStateId) {
  if (!stateIds?.length) {
    return true
  }
  return stateIds.some(
    (stateId) =>
      String(stateId).trim().toLowerCase() === String(itemStateId).toLowerCase()
  )
}

function matchesAssigneeFilter(item, assigneeId, unassignedOnly) {
  const hasAssignee = Boolean(assigneeId)
  if (hasAssignee && unassignedOnly) {
    return item.assignedToId === assigneeId || !item.assignedToId
  }
  if (hasAssignee) {
    return item.assignedToId === assigneeId
  }
  if (unassignedOnly) {
    return !item.assignedToId
  }
  return true
}

function caseMatchesListFilters(item, filters) {
  if (filters.nation && item.nation !== filters.nation) {
    return false
  }
  if (!caseTypesInclude(filters.caseTypes, item.caseType)) {
    return false
  }
  if (!stateIdsInclude(filters.stateIds, item.stateId)) {
    return false
  }
  if (
    !matchesAssigneeFilter(item, filters.assigneeId, filters.unassignedOnly)
  ) {
    return false
  }
  if (filters.isTerminal != null && item.isTerminal !== filters.isTerminal) {
    return false
  }
  if (filters.orgId && item.orgId !== filters.orgId) {
    return false
  }
  if (
    filters.producerTypes?.length &&
    !filters.producerTypes.includes(item.producerType)
  ) {
    return false
  }
  if (
    filters.search &&
    !String(item.id).toLowerCase().startsWith(filters.search.toLowerCase())
  ) {
    return false
  }
  return true
}

function compareSubmittedDesc(a, b) {
  const aTime = a.submittedAt ? Date.parse(a.submittedAt) : 0
  const bTime = b.submittedAt ? Date.parse(b.submittedAt) : 0
  return bTime - aTime
}

function paginateItems(items, page, pageSize) {
  const safePage = Number.isFinite(page) ? Math.max(1, page) : 1
  const safePageSize = Number.isFinite(pageSize)
    ? Math.min(MAX_LIST_PAGE_SIZE, Math.max(1, pageSize))
    : DEFAULT_LIST_PAGE_SIZE
  const start = (safePage - 1) * safePageSize

  return {
    items: items.slice(start, start + safePageSize).map(toListItem),
    totalCount: items.length,
    page: safePage,
    pageSize: safePageSize
  }
}

function normaliseOptionalName(value, label) {
  if (value == null) {
    return { ok: true, value: null }
  }
  if (typeof value !== 'string') {
    return {
      ok: false,
      status: 400,
      title: 'Invalid action',
      detail: `${label} must be a string.`
    }
  }
  const trimmed = value.trim()
  if (!trimmed) {
    return { ok: true, value: null }
  }
  if (trimmed.length > MAX_ACTOR_NAME_LENGTH) {
    return {
      ok: false,
      status: 400,
      title: 'Invalid action',
      detail: `${label} must be ${MAX_ACTOR_NAME_LENGTH} characters or fewer.`
    }
  }
  return { ok: true, value: trimmed }
}

function validateCaseIds(rawCaseIds) {
  if (!Array.isArray(rawCaseIds) || rawCaseIds.length === 0) {
    return {
      ok: false,
      status: 400,
      title: 'Invalid action',
      detail: "'caseIds' must contain at least one case id."
    }
  }
  if (rawCaseIds.length > MAX_BULK_ASSIGN_COUNT) {
    return {
      ok: false,
      status: 400,
      title: 'Invalid action',
      detail: `'caseIds' must contain at most ${MAX_BULK_ASSIGN_COUNT} case ids.`
    }
  }

  const seen = new Set()
  const deduplicated = []
  for (const rawId of rawCaseIds) {
    if (typeof rawId !== 'string' || !rawId.trim()) {
      return {
        ok: false,
        status: 400,
        title: 'Invalid action',
        detail: "'caseIds' must not contain blank case ids."
      }
    }
    const trimmedId = rawId.trim()
    if (trimmedId.length > MAX_CASE_ID_LENGTH) {
      return {
        ok: false,
        status: 400,
        title: 'Invalid action',
        detail: `'caseIds' entries must be ${MAX_CASE_ID_LENGTH} characters or fewer.`
      }
    }
    if (!seen.has(trimmedId)) {
      seen.add(trimmedId)
      deduplicated.push(trimmedId)
    }
  }

  return { ok: true, value: deduplicated }
}

function validateBulkAssignInput(command, actor) {
  const actorUserId =
    typeof actor?.userId === 'string' ? actor.userId.trim() : ''
  if (!actorUserId) {
    return {
      ok: false,
      status: 401,
      title: 'Authentication required',
      detail:
        "Mutating this case requires an authenticated end user; the request did not include a 'user:id' claim."
    }
  }

  const actorNation =
    typeof actor?.nation === 'string' ? actor.nation.trim() : ''
  if (!actorNation) {
    return {
      ok: false,
      status: 403,
      title: 'Not authorised',
      detail:
        "Acting on a case requires a 'user:nation' claim scoping the caller to a nation."
    }
  }

  const actorNameResult = normaliseOptionalName(
    command?.actorName,
    'Actor name'
  )
  if (!actorNameResult.ok) {
    return actorNameResult
  }

  const assigneeNameResult = normaliseOptionalName(
    command?.assigneeName,
    'Assignee name'
  )
  if (!assigneeNameResult.ok) {
    return assigneeNameResult
  }

  if (typeof command?.assigneeId !== 'string' || !command.assigneeId.trim()) {
    return {
      ok: false,
      status: 400,
      title: 'Invalid action',
      detail: 'Assignee id is required.'
    }
  }

  const assigneeId = command.assigneeId.trim()
  if (assigneeId.length > MAX_ASSIGNEE_ID_LENGTH) {
    return {
      ok: false,
      status: 400,
      title: 'Invalid action',
      detail: `Assignee id must be ${MAX_ASSIGNEE_ID_LENGTH} characters or fewer.`
    }
  }

  const caseIdsResult = validateCaseIds(command?.caseIds)
  if (!caseIdsResult.ok) {
    return caseIdsResult
  }

  return {
    ok: true,
    actorUserId,
    actorNation,
    assigneeId,
    assigneeName: assigneeNameResult.value,
    actorName: actorNameResult.value,
    caseIds: caseIdsResult.value,
    onlyIfUnassigned: Boolean(command?.onlyIfUnassigned)
  }
}

export function createCaseManagementStore(records = []) {
  const cases = records.map(cloneCaseRecord)

  function listCases(filters = {}) {
    const filtered = cases
      .filter((item) => caseMatchesListFilters(item, filters))
      .sort(compareSubmittedDesc)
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
    return cloneCaseRecord(found)
  }

  function assignCases(command, actor = {}) {
    const validation = validateBulkAssignInput(command, actor)
    if (!validation.ok) {
      return validation
    }

    const {
      actorUserId,
      actorNation,
      assigneeId,
      assigneeName,
      actorName,
      caseIds,
      onlyIfUnassigned
    } = validation

    const assigned = []
    const failed = []

    for (const caseId of caseIds) {
      const found = cases.find((item) => item.id === caseId)
      if (!found || found.nation !== actorNation) {
        failed.push({
          caseId,
          reason: 'not_found',
          message: `No case exists with id '${caseId}'.`
        })
        continue
      }

      if (found.isTerminal) {
        failed.push({
          caseId,
          reason: 'terminal_state',
          message: 'This case has concluded and can no longer be assigned.'
        })
        continue
      }

      if (onlyIfUnassigned && found.assignedToId != null) {
        failed.push({
          caseId,
          reason: 'already_assigned',
          message: 'Case is already assigned.'
        })
        continue
      }

      const alreadyAssignedToSameUser =
        !onlyIfUnassigned &&
        found.assignedToId === assigneeId &&
        (found.assignedToName ?? null) === assigneeName

      if (alreadyAssignedToSameUser) {
        assigned.push(toListItem(found))
        continue
      }

      const nowIso = new Date().toISOString()
      const previousAssigneeId = found.assignedToId ?? null
      const previousAssigneeName = found.assignedToName ?? null
      found.assignedToId = assigneeId
      found.assignedToName = assigneeName
      found.assignedAt = nowIso
      found.assignedBy = actorUserId
      found.lastModifiedAt = nowIso
      found.timeline = [
        {
          id: randomUUID(),
          action: 'assigned',
          actionDisplayName: 'Assigned',
          details: {
            assigneeId,
            assigneeName,
            previousAssigneeId,
            previousAssigneeName
          },
          performedAt: nowIso,
          performedById: actorUserId,
          performedByName: actorName,
          stateId: found.stateId
        },
        ...(found.timeline ?? [])
      ]

      assigned.push(toListItem(found))
    }

    return { ok: true, assigned, failed }
  }

  return { listCases, getCaseById, assignCases }
}
