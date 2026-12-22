export const TERMINAL_ASSIGN_MESSAGE =
  'This case has concluded and can no longer be assigned.'

export function notFoundFailure(caseId) {
  return {
    caseId,
    reason: 'not_found',
    message: `No case exists with id '${caseId}'.`
  }
}
