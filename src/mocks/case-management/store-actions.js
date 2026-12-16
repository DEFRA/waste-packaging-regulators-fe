import {
  CM_CASE_STATE_ACCEPTED,
  CM_CASE_STATE_CANCELLED
} from '#server/routes/cases/common/constants.js'

// The CSoC case type's actions and the state each moves a submitted case to.
const ACTION_TO_STATE = {
  accept: CM_CASE_STATE_ACCEPTED,
  cancel: CM_CASE_STATE_CANCELLED
}

// Mirrors Case Management: the action is validated first, then only the case's
// assignee may apply it, and the closed case comes back unassigned with who
// closed it. Returns a refusal, or the case as the action leaves it.
export function actionOutcome(found, actionId, body, actor) {
  const toStateId = ACTION_TO_STATE[actionId]
  if (!toStateId) {
    return {
      ok: false,
      status: 400,
      title: 'Invalid action',
      detail: `Action '${actionId}' is not declared by case type '${found.caseType}'.`
    }
  }

  if (found.isTerminal) {
    return {
      ok: false,
      status: 409,
      title: 'Action not allowed',
      detail: `Case ${found.id} is in terminal state '${found.stateId}'; no actions are allowed.`
    }
  }

  const reason = body.decision?.reason
  if (actionId === 'cancel' && !reason?.trim()) {
    return {
      ok: false,
      status: 400,
      title: 'Invalid action',
      detail: "Action 'cancel' requires decision field 'reason'."
    }
  }

  if (!actor.userId || found.assignedToId !== actor.userId) {
    return {
      ok: false,
      status: 409,
      title: 'Not assigned to caller',
      detail: `Case ${found.id} is not assigned to the caller; only its assignee can apply actions.`
    }
  }

  const now = new Date().toISOString()
  return {
    ok: true,
    case: {
      ...found,
      stateId: toStateId,
      isTerminal: true,
      ...(body.decision ? { decision: { ...body.decision } } : {}),
      assignedToId: null,
      assignedToName: null,
      assignedAt: null,
      assignedBy: null,
      closedById: actor.userId,
      closedByName: body.actorName ?? found.assignedToName,
      closedAt: now,
      lastModifiedAt: now
    }
  }
}
