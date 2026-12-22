export const MAX_BULK_ASSIGN_COUNT = 100
export const MAX_BULK_UNASSIGN_COUNT = 100
export const MAX_CASE_ID_LENGTH = 128
export const MAX_ASSIGNEE_ID_LENGTH = 128
export const MAX_ACTOR_NAME_LENGTH = 256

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

function validateCaseIds(rawCaseIds, maxCount = MAX_BULK_ASSIGN_COUNT) {
  if (!Array.isArray(rawCaseIds) || rawCaseIds.length === 0) {
    return {
      ok: false,
      status: 400,
      title: 'Invalid action',
      detail: "'caseIds' must contain at least one case id."
    }
  }
  if (rawCaseIds.length > maxCount) {
    return {
      ok: false,
      status: 400,
      title: 'Invalid action',
      detail: `'caseIds' must contain at most ${maxCount} case ids.`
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

function validateMutatingActor(actor, actorName) {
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

  const actorNameResult = normaliseOptionalName(actorName, 'Actor name')
  if (!actorNameResult.ok) {
    return actorNameResult
  }

  return {
    ok: true,
    actorUserId,
    actorNation
  }
}

export function validateBulkAssignInput(command, actor) {
  const actorValidation = validateMutatingActor(actor, command?.actorName)
  if (!actorValidation.ok) {
    return actorValidation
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

  const caseIdsResult = validateCaseIds(command?.caseIds, MAX_BULK_ASSIGN_COUNT)
  if (!caseIdsResult.ok) {
    return caseIdsResult
  }

  return {
    ok: true,
    actorUserId: actorValidation.actorUserId,
    actorNation: actorValidation.actorNation,
    assigneeId,
    assigneeName: assigneeNameResult.value,
    caseIds: caseIdsResult.value,
    onlyIfUnassigned: Boolean(command?.onlyIfUnassigned)
  }
}

export function validateBulkUnassignInput(command, actor) {
  const actorValidation = validateMutatingActor(actor, command?.actorName)
  if (!actorValidation.ok) {
    return actorValidation
  }

  const caseIdsResult = validateCaseIds(
    command?.caseIds,
    MAX_BULK_UNASSIGN_COUNT
  )
  if (!caseIdsResult.ok) {
    return caseIdsResult
  }

  return {
    ok: true,
    actorNation: actorValidation.actorNation,
    caseIds: caseIdsResult.value
  }
}
