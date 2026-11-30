import {
  clearLocaleCacheForTests,
  seedLocaleDictionaryForTests
} from '#server/common/helpers/i18n/translate.js'
import { createRequire } from 'node:module'
import { reportLabels } from './report-labels.js'
import { buildReportHeading } from './report-naming.js'

const require = createRequire(import.meta.url)
const en = require('#server/locales/en.json')
const cy = require('#server/locales/cy.json')

const NOW = new Date('2026-10-19T09:00:00Z')

// Every string under an object, keyed by its dotted path.
function flatten(strings, prefix = '') {
  return Object.entries(strings).flatMap(([key, value]) =>
    typeof value === 'object'
      ? flatten(value, `${prefix}${key}.`)
      : [[`${prefix}${key}`, value]]
  )
}

// Placeholder strings, not real Welsh: they only show where each label comes from.
const completeWelshReport = {
  sheetName: 'CY Report',
  heading: {
    certificates: 'CY certificates heading, {{day}}',
    statements: 'CY statements heading, {{day}}'
  },
  columns: Object.fromEntries(
    [
      'organisationName',
      'organisationReference',
      'status',
      'regulation43',
      'recyclingObligations',
      'percentageMet',
      'totalObligationTonnes',
      'dateSubmitted',
      'dateAccepted',
      'acceptedBy',
      'cancellations'
    ].map((key) => [key, `CY ${key}`])
  ),
  cancellation: {
    heading: 'CY Cancellation {{number}}',
    columns: Object.fromEntries(
      [
        'dateSubmitted',
        'dateCancelled',
        'cancelledBy',
        'reason',
        'statusWhenCancelled'
      ].map((key) => [key, `CY ${key}`])
    )
  },
  status: {
    pending: 'CY Pending',
    accepted: 'CY Accepted',
    notSubmitted: 'CY Not submitted'
  },
  recyclingObligations: { met: 'CY Met', notMet: 'CY Not met' },
  regulation43: { compliant: 'CY Compliant', notCompliant: 'CY Not compliant' }
}

const seedWelshReport = (report) =>
  seedLocaleDictionaryForTests('cy', { certificatesOfCompliance: { report } })

describe('#report-labels', () => {
  afterEach(() => {
    clearLocaleCacheForTests()
  })

  test('uses the English strings by default', () => {
    const labels = reportLabels()

    expect(labels.bcp47).toBe('en-GB')
    expect(labels.dateFormat).toBe('d mmmm yyyy')
    expect(labels.sheetName).toBe('Report')
    expect(labels.columns.totalObligationTonnes).toBe(
      'Total obligation (tonnes)'
    )
    expect(labels.status.notSubmitted).toBe('Not submitted')
    expect(labels.recyclingObligations.notMet).toBe('Not met')
    expect(labels.regulation43.notCompliant).toBe('Not compliant')
    expect(labels.cancellation.heading(2)).toBe('Cancellation 2')
    expect(labels.cancellation.columns.statusWhenCancelled).toBe(
      'Status when cancelled'
    )
  })

  test('has a Welsh string in cy.json for every English report string', () => {
    const english = flatten(en.certificatesOfCompliance.report)
    const welsh = Object.fromEntries(
      flatten(cy.certificatesOfCompliance.report ?? {})
    )

    expect(english.length).toBeGreaterThan(0)
    const missing = english
      .map(([key]) => key)
      .filter((key) => !welsh[key]?.trim())
    expect(missing).toEqual([])
  })

  test('uses the Welsh strings from cy.json for the whole report', () => {
    const labels = reportLabels('cy')

    expect(labels.bcp47).toBe('cy-GB')
    expect(labels.dateFormat).toBe('[$-452]d mmmm yyyy')
    expect(labels.sheetName).toBe('Riportio')
    expect(labels.columns).toEqual({
      organisationName: 'Enw’r sefydliad',
      organisationReference: 'ID y Sefydliad',
      status: 'Statws',
      regulation43: 'Rheoliad 43',
      recyclingObligations: 'Rhwymedigaethau ailgylchu',
      percentageMet: 'Canran a gyflawnwyd',
      totalObligationTonnes: 'Cyfanswm y rhwymedigaeth (tunnell)',
      dateSubmitted: 'Dyddiad cyflwyno',
      dateAccepted: 'Dyddiad derbyn',
      acceptedBy: 'Derbyniwyd gan',
      cancellations: 'Cansladau'
    })
    expect(labels.cancellation.heading(2)).toBe('Cansladau 2')
    expect(labels.cancellation.columns).toEqual({
      dateSubmitted: 'Dyddiad cyflwyno',
      dateCancelled: 'Dyddiad canslo',
      cancelledBy: 'Canslwyd gan',
      reason: 'Rheswm',
      statusWhenCancelled: 'Statws pan gafodd ei ganslo'
    })
    expect(labels.status).toEqual({
      pending: 'Yn aros',
      accepted: 'Wedi Derbyn',
      notSubmitted: 'Heb gyflwyno'
    })
    expect(labels.recyclingObligations).toEqual({
      met: 'Cyflawnwyd',
      notMet: 'Heb gyflawni'
    })
    expect(labels.regulation43).toEqual({
      compliant: 'Yn cydymffurfio',
      notCompliant: 'Ddim yn cydymffurfio'
    })
    expect(buildReportHeading('direct-producers', NOW, labels)).toBe(
      'Pob cyflwyniad tystysgrif cydymffurfio, Dydd Llun 19 Hydref'
    )
    expect(buildReportHeading('compliance-schemes', NOW, labels)).toBe(
      'Pob cyflwyniad datganiad cydymffurfio, Dydd Llun 19 Hydref'
    )
  })

  test('every English label is a real string, not a missing key', () => {
    const labels = reportLabels()
    const values = [
      labels.sheetName,
      labels.heading.certificates('day'),
      labels.heading.statements('day'),
      ...Object.values(labels.columns),
      labels.cancellation.heading(1),
      ...Object.values(labels.cancellation.columns),
      ...Object.values(labels.status),
      ...Object.values(labels.recyclingObligations),
      ...Object.values(labels.regulation43)
    ]

    expect(values).toHaveLength(27)
    values.forEach((value) =>
      expect(value).not.toMatch(/^certificatesOfCompliance\./)
    )
  })

  test('uses Welsh for every string, including the day in the heading, once all are translated', () => {
    seedWelshReport(completeWelshReport)

    const labels = reportLabels('cy')

    expect(labels.sheetName).toBe('CY Report')
    expect(labels.columns.organisationName).toBe('CY organisationName')
    expect(labels.status.pending).toBe('CY Pending')
    expect(labels.cancellation.heading(1)).toBe('CY Cancellation 1')
    expect(labels.cancellation.columns.reason).toBe('CY reason')
    expect(buildReportHeading('compliance-schemes', NOW, labels)).toBe(
      'CY statements heading, Dydd Llun 19 Hydref'
    )
  })

  test('uses each Welsh string that is translated and English for the rest', () => {
    const { status, ...withoutStatus } = completeWelshReport
    seedWelshReport({ ...withoutStatus, status: { pending: 'CY Pending' } })

    const labels = reportLabels('cy')

    expect(labels.columns.organisationName).toBe('CY organisationName')
    expect(labels.status.pending).toBe('CY Pending')
    expect(labels.status.accepted).toBe('Accepted')
    expect(labels.status.notSubmitted).toBe('Not submitted')
    expect(buildReportHeading('direct-producers', NOW, labels)).toBe(
      'CY certificates heading, Dydd Llun 19 Hydref'
    )
  })

  test('keeps the report in English for an empty Welsh report section', () => {
    seedWelshReport({})

    const labels = reportLabels('cy')

    expect(labels.sheetName).toBe('Report')
    expect(labels.columns.organisationName).toBe('Organisation name')
  })
})
