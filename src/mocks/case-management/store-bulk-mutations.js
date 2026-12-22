import { TERMINAL_ASSIGN_MESSAGE, notFoundFailure } from './store-failures.js'

export function resolveAssignCase(caseRecord, options) {
  const {
    actorNation,
    assigneeId,
    assigneeName,
    actorUserId,
    onlyIfUnassigned,
    toListItem,
    applyAssignUpdate
  } = options

  if (!caseRecord || caseRecord.nation !== actorNation) {
    return { failed: notFoundFailure(options.caseId) }
  }
  if (caseRecord.isTerminal) {
    return {
      failed: {
        caseId: options.caseId,
        reason: 'terminal_state',
        message: TERMINAL_ASSIGN_MESSAGE
      }
    }
  }
  if (onlyIfUnassigned && caseRecord.assignedToId != null) {
    return {
      failed: {
        caseId: options.caseId,
        reason: 'already_assigned',
        message: 'Case is already assigned.'
      }
    }
  }

  const alreadyAssignedToSameUser =
    !onlyIfUnassigned &&
    caseRecord.assignedToId === assigneeId &&
    (caseRecord.assignedToName ?? null) === assigneeName

  if (alreadyAssignedToSameUser) {
    return { assigned: toListItem(caseRecord) }
  }

  return {
    assigned: toListItem(
      applyAssignUpdate(caseRecord, {
        assigneeId,
        assigneeName,
        actorUserId
      })
    )
  }
}

export function resolveUnassignCase(caseRecord, options) {
  const { actorNation, toListItem, applyUnassignUpdate } = options

  if (!caseRecord || caseRecord.nation !== actorNation) {
    return { failed: notFoundFailure(options.caseId) }
  }
  if (caseRecord.isTerminal) {
    return {
      failed: {
        caseId: options.caseId,
        reason: 'terminal_state',
        message: 'This case has concluded and can no longer be unassigned.'
      }
    }
  }
  if (caseRecord.assignedToId == null) {
    return { unassigned: toListItem(caseRecord) }
  }
  return { unassigned: toListItem(applyUnassignUpdate(caseRecord)) }
}
