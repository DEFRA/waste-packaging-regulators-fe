import {
  reviewStatusByDeclarationStatus,
  SEARCH_STATUS_NOT_SUBMITTED
} from '../common/constants.js'

export function mapDeclarationStatusToReviewStatus(status) {
  return reviewStatusByDeclarationStatus[status] ?? 'Pending'
}

/** Tag label for submission status on declaration detail pages (matches `wrcSubmissionStatusTag`). */
export function mapDetailSubmissionStatusTag(declarationStatus, reviewStatus) {
  if (declarationStatus === 'Unsubmitted') {
    return SEARCH_STATUS_NOT_SUBMITTED
  }
  if (reviewStatus === 'Pending' || reviewStatus === 'Cancelled') {
    return reviewStatus
  }
  return 'Accepted'
}

export function canApproveComplianceDeclaration(reviewStatus) {
  return reviewStatus === 'Pending' || reviewStatus === 'Queried'
}

export function canCancelComplianceDeclaration(reviewStatus) {
  return (
    reviewStatus === 'Pending' ||
    reviewStatus === 'Queried' ||
    reviewStatus === 'Approved'
  )
}
