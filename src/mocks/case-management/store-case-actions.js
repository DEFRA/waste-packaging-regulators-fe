import { actionOutcome } from './store-actions.js'
import {
  resolveAssignCase,
  resolveUnassignCase
} from './store-bulk-mutations.js'
import {
  validateBulkAssignInput,
  validateBulkUnassignInput
} from './store-validation.js'

export function applyAssignUpdate(record, update) {
  const nowIso = new Date().toISOString()
  return {
    ...record,
    assignedToId: update.assigneeId,
    assignedToName: update.assigneeName,
    assignedAt: nowIso,
    assignedBy: update.actorUserId,
    lastModifiedAt: nowIso
  }
}

export function applyUnassignUpdate(record) {
  const nowIso = new Date().toISOString()
  return {
    ...record,
    assignedToId: null,
    assignedToName: null,
    assignedAt: null,
    assignedBy: null,
    lastModifiedAt: nowIso
  }
}

function collectBulkOutcomes(caseIds, cases, resolve) {
  const succeeded = []
  const failed = []

  for (const caseId of caseIds) {
    const found = cases.find((item) => item.id === caseId)
    const outcome = resolve(found, caseId)
    if (outcome.failed) {
      failed.push(outcome.failed)
    } else {
      const succeededItem = outcome.assigned ?? outcome.unassigned
      if (succeededItem) {
        succeeded.push(succeededItem)
      }
    }
  }

  return { succeeded, failed }
}

export function createAssignCases(cases, toListItem) {
  return function assignCases(command, actor = {}) {
    const validation = validateBulkAssignInput(command, actor)
    if (!validation.ok) {
      return validation
    }

    const {
      actorUserId,
      actorNation,
      assigneeId,
      assigneeName,
      caseIds,
      onlyIfUnassigned
    } = validation

    const { succeeded, failed } = collectBulkOutcomes(
      caseIds,
      cases,
      (found, caseId) =>
        resolveAssignCase(found, {
          caseId,
          actorNation,
          assigneeId,
          assigneeName,
          actorUserId,
          onlyIfUnassigned,
          toListItem,
          applyAssignUpdate
        })
    )

    return { ok: true, assigned: succeeded, failed }
  }
}

export function createUnassignCases(cases, toListItem) {
  return function unassignCases(command, actor = {}) {
    const validation = validateBulkUnassignInput(command, actor)
    if (!validation.ok) {
      return validation
    }

    const { actorNation, caseIds } = validation
    const { succeeded, failed } = collectBulkOutcomes(
      caseIds,
      cases,
      (found, caseId) =>
        resolveUnassignCase(found, {
          caseId,
          actorNation,
          toListItem,
          applyUnassignUpdate
        })
    )

    return { ok: true, unassigned: succeeded, failed }
  }
}

export function createApplyCaseAction(cases, cloneCaseRecord) {
  return function applyAction(caseId, actionId, body = {}, actor = {}) {
    const found = cases.find((item) => item.id === caseId)
    if (!found || found.nation !== actor.nation) {
      return { ok: false, status: 404 }
    }

    const outcome = actionOutcome(found, actionId, body, actor)
    return outcome.ok
      ? { ok: true, case: cloneCaseRecord(outcome.case) }
      : outcome
  }
}
