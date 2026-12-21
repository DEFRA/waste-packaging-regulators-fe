export const registrationTypeByOrganisationType = {
  'compliance-schemes': 'ComplianceScheme',
  'direct-producers': 'DirectProducer'
}

export const statusBySubmissionStatus = {
  pending: 'Submitted',
  accepted: 'Accepted'
}

// The unsubmitted endpoint has its own sort vocabulary, distinct from the
// declaration search's. Anything absent from this map — Regulation43 and
// DateSubmitted, neither of which the endpoint knows — falls back to the default
// rather than reaching the API, which would reject it.
export const UNSUBMITTED_SORT_FIELD_BY_COLUMN = {
  OrganisationName: 'Name',
  OrganisationId: 'ReferenceNumber',
  ReferenceNumber: 'ReferenceNumber',
  RecyclingObligations: 'RecyclingObligationsMet',
  PercentageMet: 'ObligationCoveragePercentage'
}

export const UNSUBMITTED_DEFAULT_SORT = 'Name[asc]'

// DECLARATIONS_BATCH_SIZE is also the unsubmitted endpoint's maximum pageSize.
export const DOWNLOAD_PAGE_CONCURRENCY = 5

export const PAGE_SIZE = 20
export const DECLARATIONS_BATCH_SIZE = 100
export const SEARCH_TERM_MIN_LENGTH = 3
export const SEARCH_TERM_MAX_LENGTH = 100
export const CANCELLED_STATUS = 'Cancelled'

// Search spans the pending and accepted tabs at once, in one call at the
// backend's maximum page size. Anything beyond that is a term to refine.
// Cancelled is included too but is not a tab, so it is listed explicitly
// rather than derived from statusBySubmissionStatus: an organisation can hold
// a cancelled submission alongside a newer pending one and both rows must
// show, which is the only way that history is reachable from the list page.
export const SEARCH_STATUSES = [
  ...Object.values(statusBySubmissionStatus),
  CANCELLED_STATUS
].join(',')
export const SEARCH_RESULTS_PAGE_SIZE = 100

// The Submission status column labels a row by the tab it would otherwise sit
// under, so the declaration statuses come from statusBySubmissionStatus rather
// than being written out again. Cancelled has no tab, so it labels itself.
export const searchSubmissionStatusByDeclarationStatus = {
  [statusBySubmissionStatus.pending]: 'Pending',
  [statusBySubmissionStatus.accepted]: 'Accepted',
  [CANCELLED_STATUS]: 'Cancelled'
}

export const SEARCH_STATUS_NOT_SUBMITTED = 'Not submitted'

// DateSubmitted is not in this endpoint's sort vocabulary and would be rejected.
export const SEARCH_UNSUBMITTED_SORT = 'Name[asc]'
export const NO_DATA = 'No data'
export const NOT_APPLICABLE = 'Not applicable'
export const UNKNOWN_ORGANISATION = 'Unknown organisation'
export const COMPLIANCE_SCHEMES = 'compliance-schemes'
export const DIRECT_PRODUCERS = 'direct-producers'
export const VALID_ORGANISATION_TYPES = [DIRECT_PRODUCERS, COMPLIANCE_SCHEMES]
export const VALID_SUBMISSION_STATUSES = [
  'pending',
  'accepted',
  'not-submitted'
]
export const COMPLIANCE_YEAR = 2026

export const emptyTabMessages = {
  pending:
    'No submissions waiting for review. New submissions will appear here as they arrive.',
  accepted:
    'No accepted submissions yet. Submissions you accept will be listed here.',
  'not-submitted': 'There are no outstanding submissions'
}

// waste-organisations API wire values for registration.type and .status.
export const wasteOrganisationsRegistrationType = {
  COMPLIANCE_SCHEME: 'COMPLIANCE_SCHEME',
  LARGE_PRODUCER: 'LARGE_PRODUCER',
  SMALL_PRODUCER: 'SMALL_PRODUCER'
}

export const wasteOrganisationsRegistrationStatus = {
  REGISTERED: 'REGISTERED'
}

export const registrationTypeFromApi = {
  [wasteOrganisationsRegistrationType.COMPLIANCE_SCHEME]: 'ComplianceScheme',
  [wasteOrganisationsRegistrationType.SMALL_PRODUCER]: 'DirectProducer',
  [wasteOrganisationsRegistrationType.LARGE_PRODUCER]: 'DirectProducer'
}

export const certificateActionLabelsByRegistrationType = {
  DirectProducer: {
    accept: 'Accept certificate',
    cancel: 'Cancel certificate'
  },
  ComplianceScheme: {
    accept: 'Accept statement',
    cancel: 'Cancel statement'
  }
}

export const certificateSuccessBannerCopyByRegistrationType = {
  DirectProducer: {
    accepted: {
      heading: 'Certificate accepted',
      text: 'Certificate has been accepted.'
    },
    cancelled: {
      heading: 'Certificate cancelled',
      text: 'Certificate has been cancelled and an email sent to the producer.'
    }
  },
  ComplianceScheme: {
    accepted: {
      heading: 'Statement accepted',
      text: 'Statement has been accepted.'
    },
    cancelled: {
      heading: 'Statement cancelled',
      text: 'Statement has been cancelled and an email sent to the compliance scheme.'
    }
  }
}

export const reviewStatusByDeclarationStatus = {
  Submitted: 'Pending',
  Accepted: 'Approved',
  Queried: 'Queried',
  Cancelled: 'Cancelled'
}

export const declarationStatusByReviewStatus = {
  Pending: 'Submitted',
  Approved: 'Accepted',
  Queried: 'Queried',
  Cancelled: 'Cancelled'
}

export const GLASS_BREAKDOWN_MATERIALS = new Set(['Glass', 'GlassRemelt'])
