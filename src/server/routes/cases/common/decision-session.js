// One-time messages the details page shows after an accept or cancel journey.
export const caseDecisionSessionKeys = {
  // The case id whose decision was refused: the person is not its assignee,
  // or it concluded or changed meanwhile.
  refused: 'caseDecisionRefused',
  // { caseId, outcome } after a decision was made.
  outcome: 'caseDecisionOutcome'
}

/**
 * Reads the one-time messages about this case and clears them; messages about
 * another case stay for that case's page.
 */
export function takeCaseDecisionMessages(session, caseId) {
  const refused = session.get(caseDecisionSessionKeys.refused) === caseId
  const outcome = session.get(caseDecisionSessionKeys.outcome)
  const isOwnOutcome = outcome?.caseId === caseId

  if (refused) {
    session.clear(caseDecisionSessionKeys.refused)
  }
  if (isOwnOutcome) {
    session.clear(caseDecisionSessionKeys.outcome)
  }

  return { refused, outcome: isOwnOutcome ? outcome.outcome : null }
}
