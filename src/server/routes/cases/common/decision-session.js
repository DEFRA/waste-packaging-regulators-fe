// One-time messages the details page shows after an accept or cancel journey.
export const caseDecisionSessionKeys = {
  // The case id whose decision was refused: the person is not its assignee,
  // or it concluded or changed meanwhile.
  refused: 'caseDecisionRefused',
  // { caseId, outcome } after a decision was made.
  outcome: 'caseDecisionOutcome'
}

/**
 * Reads and clears the one-time messages; only those about this case count.
 */
export function takeCaseDecisionMessages(session, caseId) {
  const refused = session.get(caseDecisionSessionKeys.refused, true)
  const outcome = session.get(caseDecisionSessionKeys.outcome, true)
  return {
    refused: refused === caseId,
    outcome: outcome?.caseId === caseId ? outcome.outcome : null
  }
}
