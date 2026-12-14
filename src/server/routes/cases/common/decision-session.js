// One-time messages the details page shows after an accept or cancel journey.
export const caseDecisionSessionKeys = {
  // The case id whose decision was refused: the person is not its assignee,
  // or it concluded or changed meanwhile.
  refused: 'caseDecisionRefused',
  // { caseId, outcome } after a decision was made.
  outcome: 'caseDecisionOutcome'
}
