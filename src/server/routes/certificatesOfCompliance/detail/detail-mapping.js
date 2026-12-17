import {
  translateActionLabels,
  translateMaterialGroups
} from '../common/locale-strings.js'
import {
  displayOrNoData,
  complianceDocumentNoun,
  buildComplianceTypeLabel,
  buildRegulation43Statement,
  isComplianceSchemeRegistrationType
} from '../common/display.js'
import { mapOrganisationName } from '../common/organisation.js'
import { formatSubmissionDate } from '../common/dates.js'
import {
  mapWasteOrganisationToDetailFields,
  mapCompaniesHouseNumberFromWasteOrganisation,
  mapRegistrationTypeToOrganisationType
} from '../common/registration-type.js'
import {
  mapDeclarationStatusToReviewStatus,
  mapDetailSubmissionStatusTag
} from '../actions/status.js'
import { buildCertificateDetailActions } from '../actions/detail-actions.js'
import { findSubmittedAuditUser } from './audit.js'
import {
  mapDeclarationMaterialGroups,
  deriveRecyclingObligationsMet,
  mapRecyclingObligationsMet
} from './detail-mapping-materials.js'
import {
  mapAcceptedOutcomeFields,
  mapCancelledOutcomeFields,
  mapQueriedOutcome,
  mapCurrentYearHistory,
  buildCurrentYearDeclarations,
  showsCurrentYear
} from './detail-mapping-history.js'

export { deriveRecyclingObligationsMet } from './detail-mapping-materials.js'

function noDetailActions(locale = 'en') {
  return {
    showAccept: false,
    showCancel: false,
    labels: translateActionLabels('DirectProducer', locale),
    urls: { accept: '#', cancel: '#' }
  }
}

function resolveDeclarationActions(
  reviewStatus,
  resolvedOrganisationId,
  resolvedId,
  registrationType,
  { type, tab, locale = 'en', routePrefix = '' } = {}
) {
  if (resolvedOrganisationId && resolvedId) {
    return buildCertificateDetailActions(
      reviewStatus,
      resolvedOrganisationId,
      resolvedId,
      registrationType,
      { type, tab, locale, routePrefix }
    )
  }

  return noDetailActions(locale)
}

function mapDeclarationComplianceFields(
  organisation,
  {
    obligationYear,
    obligationStatus,
    isRegulation43Compliant,
    companyName,
    created,
    locale = 'en'
  }
) {
  return {
    complianceYear: obligationYear == null ? null : String(obligationYear),
    complianceTypeLabel: buildComplianceTypeLabel(
      obligationYear,
      organisation.registrationType,
      locale
    ),
    complianceDocumentNoun: complianceDocumentNoun(
      organisation.registrationType,
      locale
    ),
    recyclingObligationsMet: mapRecyclingObligationsMet(obligationStatus),
    regulation43Met: isRegulation43Compliant ?? null,
    regulation43Statement: buildRegulation43Statement(
      isRegulation43Compliant ?? null,
      companyName,
      locale
    ),
    dateDeclarationSubmitted: displayOrNoData(
      formatSubmissionDate(created, locale),
      locale
    )
  }
}

function mapDeclarationContactFields(
  organisation,
  {
    wasteOrganisation,
    submittedUser,
    submitterPhoneNumber,
    submitterName,
    locale = 'en'
  }
) {
  return {
    organisationType: mapRegistrationTypeToOrganisationType(
      organisation.registrationType,
      locale
    ),
    registrationType: organisation.registrationType,
    environmentalRegulator: organisation.regulator ?? null,
    businessCountry: wasteOrganisation?.businessCountry ?? null,
    organisationRef: displayOrNoData(organisation.referenceNumber, locale),
    companiesHouseNumber: mapCompaniesHouseNumberFromWasteOrganisation(
      wasteOrganisation,
      locale
    ),
    nameOnAccount: displayOrNoData(submittedUser?.name, locale),
    declarationEmailAddress: displayOrNoData(submittedUser?.email, locale),
    companyPhoneNumber: displayOrNoData(submitterPhoneNumber, locale),
    declarationSignedBy: displayOrNoData(submitterName, locale)
  }
}

function resolveDeclarationContext(
  data,
  { organisationId, id, declarationsForYear }
) {
  const { organisation, status } = data
  const resolvedOrganisationId = organisationId ?? organisation?.id ?? null
  const resolvedId = id ?? data.id ?? null
  return {
    reviewStatus: mapDeclarationStatusToReviewStatus(status),
    resolvedOrganisationId,
    resolvedId,
    companyName: mapOrganisationName(organisation),
    submittedUser: findSubmittedAuditUser(data.audit),
    historyDeclarations: buildCurrentYearDeclarations(
      declarationsForYear,
      data,
      status,
      resolvedId
    )
  }
}

function buildDeclarationViewModel(
  data,
  {
    resolvedOrganisationId,
    resolvedId,
    reviewStatus,
    companyName,
    submittedUser,
    historyDeclarations
  },
  { wasteOrganisation, submitterPhoneNumber, locale, routePrefix, type, tab }
) {
  const {
    organisation,
    obligationYear,
    obligations,
    obligationStatus,
    isRegulation43Compliant,
    submitterName,
    created
  } = data

  return {
    organisationId: resolvedOrganisationId,
    declarationId: resolvedId,
    companyName,
    declarationStatus: data.status,
    reviewStatus,
    submissionStatus: mapDetailSubmissionStatusTag(data.status, reviewStatus),
    showDeclaration: true,
    showSubmittedOn: true,
    showNameOnAccount: true,
    ...mapDeclarationComplianceFields(organisation, {
      obligationYear,
      obligationStatus,
      isRegulation43Compliant,
      companyName,
      created,
      locale
    }),
    ...mapAcceptedOutcomeFields(data, locale),
    ...mapCancelledOutcomeFields(data, locale),
    ...mapDeclarationContactFields(organisation, {
      wasteOrganisation,
      submittedUser,
      submitterPhoneNumber,
      submitterName,
      locale
    }),
    ...translateMaterialGroups(
      mapDeclarationMaterialGroups(obligations),
      locale
    ),
    actions: resolveDeclarationActions(
      reviewStatus,
      resolvedOrganisationId,
      resolvedId,
      organisation.registrationType,
      { type, tab, locale, routePrefix }
    ),
    queryDetails: mapQueriedOutcome(data, locale),
    currentYearActions: mapCurrentYearHistory(
      resolvedOrganisationId,
      historyDeclarations,
      locale,
      routePrefix
    ),
    showCurrentYear: showsCurrentYear(data.status),
    showObligations: (obligations ?? []).length !== 0
  }
}

export function mapDeclarationToDetail(
  data,
  {
    organisationId,
    id,
    declarationsForYear,
    submitterPhoneNumber,
    wasteOrganisation,
    locale = 'en',
    routePrefix = '',
    type,
    tab
  } = {}
) {
  const ctx = resolveDeclarationContext(data, {
    organisationId,
    id,
    declarationsForYear
  })
  return buildDeclarationViewModel(data, ctx, {
    wasteOrganisation,
    submitterPhoneNumber,
    locale,
    routePrefix,
    type,
    tab
  })
}

// Compliance schemes take their trading name from waste-organisations — the
// same field the not-submitted list renders from the unsubmitted endpoint.
// Direct producers keep the Account API name (waste-org as fallback).
function resolveObligationCompanyName(orgFields, accountOrganisationName) {
  return isComplianceSchemeRegistrationType(orgFields.registrationType)
    ? orgFields.companyName
    : (accountOrganisationName ?? orgFields.companyName)
}

function mapObligationContactFields(
  organisation,
  { accountOrganisationReferenceNumber, accountOrganisationContact, locale }
) {
  const noData = displayOrNoData(null, locale)
  return {
    // Organisation ID mirrors the listing: the Account API reference number
    // (or "No data"). Never the internal external id / GUID.
    organisationRef: displayOrNoData(
      accountOrganisationReferenceNumber ?? organisation?.referenceNumber,
      locale
    ),
    nameOnAccount: noData,
    declarationEmailAddress: displayOrNoData(
      accountOrganisationContact?.email,
      locale
    ),
    companyPhoneNumber: displayOrNoData(
      accountOrganisationContact?.telephoneNumber,
      locale
    ),
    declarationSignedBy: noData
  }
}

export function mapObligationToDetail(
  data,
  {
    organisationId,
    obligationYear,
    organisation,
    accountOrganisationName,
    accountOrganisationReferenceNumber,
    accountOrganisationContact,
    declarationsForYear,
    locale = 'en',
    routePrefix = ''
  } = {}
) {
  const obligations = data?.obligations ?? []
  const materialGroups = translateMaterialGroups(
    mapDeclarationMaterialGroups(obligations),
    locale
  )

  const orgFields = mapWasteOrganisationToDetailFields(organisation, {
    obligationYear,
    locale
  })
  const companyName = resolveObligationCompanyName(
    orgFields,
    accountOrganisationName
  )

  return {
    complianceYear: obligationYear == null ? null : String(obligationYear),
    complianceTypeLabel: buildComplianceTypeLabel(
      obligationYear,
      orgFields.registrationType,
      locale
    ),
    ...orgFields,
    companyName: displayOrNoData(companyName, locale),
    declarationStatus: 'Unsubmitted',
    reviewStatus: null,
    submissionStatus: mapDetailSubmissionStatusTag('Unsubmitted', null),
    showDeclaration: false,
    showSubmittedOn: false,
    showNameOnAccount: false,
    complianceDocumentNoun: complianceDocumentNoun(
      orgFields.registrationType,
      locale
    ),
    recyclingObligationsMet: deriveRecyclingObligationsMet(obligations),
    regulation43Met: null,
    dateDeclarationSubmitted: displayOrNoData(null, locale),
    ...mapObligationContactFields(organisation, {
      accountOrganisationReferenceNumber,
      accountOrganisationContact,
      locale
    }),
    ...materialGroups,
    actions: noDetailActions(locale),
    showAcceptedOutcome: false,
    acceptedBy: null,
    acceptedDate: null,
    showCancelledOutcome: false,
    cancelledBy: null,
    cancelledDate: null,
    cancellationReason: null,
    currentYearActions: mapCurrentYearHistory(
      organisationId,
      declarationsForYear,
      locale,
      routePrefix
    ),
    showCurrentYear: true,
    showObligations: obligations.length !== 0
  }
}
