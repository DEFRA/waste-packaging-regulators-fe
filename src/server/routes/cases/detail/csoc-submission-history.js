import { localeUrl } from '#server/common/helpers/i18n/locale-url.js'
import { displayOrNoData } from '#server/routes/certificatesOfCompliance/common/display.js'
import { formatSubmissionDate } from '#server/routes/certificatesOfCompliance/common/dates.js'
import { mapRecyclingObligationsMet } from '#server/routes/certificatesOfCompliance/detail/detail-mapping-materials.js'

const PREVIOUS_YEARS_COUNT = 3

function documentTypeFromRegistrationType(registrationType) {
  return registrationType === 'ComplianceScheme' ? 'statement' : 'certificate'
}

function buildCertificateDetailPath(
  organisationId,
  id,
  documentType,
  locale,
  routePrefix
) {
  const path = `${routePrefix}/${organisationId}/${documentType}/${id}`
  return localeUrl(path, locale)
}

function pickPriorYearDeclaration(declarations = []) {
  if (declarations.length === 0) {
    return null
  }
  return (
    declarations.find((declaration) => declaration.status === 'Accepted') ??
    declarations.find((declaration) => declaration.status === 'Submitted') ??
    declarations[0]
  )
}

export async function loadPreviousYearDeclarations(
  obligationsApi,
  organisationId,
  obligationYear,
  traceId
) {
  if (obligationYear == null || organisationId == null) {
    return []
  }

  const years = Array.from(
    { length: PREVIOUS_YEARS_COUNT },
    (_, index) => obligationYear - (index + 1)
  )

  return Promise.all(
    years.map(async (year) => {
      const list = await obligationsApi.listOrganisationComplianceDeclarations(
        { organisationId, obligationYear: year },
        traceId
      )
      return {
        year,
        declarations: list?.complianceDeclarations ?? []
      }
    })
  )
}

function mapPreviousYearRow({
  year,
  declarations,
  organisationId,
  documentType,
  locale,
  routePrefix
}) {
  const declaration = pickPriorYearDeclaration(declarations)
  if (!declaration) {
    return null
  }

  return {
    year: String(year),
    dateSubmitted: displayOrNoData(
      formatSubmissionDate(declaration.created, locale),
      locale
    ),
    recyclingObligationsMet: mapRecyclingObligationsMet(
      declaration.obligationStatus
    ),
    viewCertificateUrl: buildCertificateDetailPath(
      organisationId,
      declaration.id,
      documentType,
      locale,
      routePrefix
    )
  }
}

export function mapPreviousYears(
  yearDeclarations,
  organisationId,
  registrationType,
  locale = 'en',
  routePrefix = ''
) {
  const documentType = documentTypeFromRegistrationType(registrationType)
  const rows = (yearDeclarations ?? [])
    .map((entry) =>
      mapPreviousYearRow({
        ...entry,
        organisationId,
        documentType,
        locale,
        routePrefix
      })
    )
    .filter(Boolean)

  return rows.toSorted((a, b) => Number(b.year) - Number(a.year))
}
