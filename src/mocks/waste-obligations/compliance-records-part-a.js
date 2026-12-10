import {
  orgs,
  DIRECT_PRODUCER,
  MOCK_STATUS_SUBMITTED,
  MOCK_STATUS_ACCEPTED,
  MOCK_DECL_HOWCO_ID,
  mockRegulatorEmailNrw,
  mockRegulatorEmailSepa,
  mockRegulatorEmailNiea,
  MOCK_BUSINESS_COUNTRY_WALES,
  MOCK_BUSINESS_COUNTRY_SCOTLAND,
  MOCK_BUSINESS_COUNTRY_NORTHERN_IRELAND
} from '#mocks/identities.js'
import {
  mockWelshRegulatorAuditUser,
  mockScottishRegulatorAuditUser,
  mockNorthernIrelandRegulatorAuditUser
} from '#mocks/mock-auth-users.js'
import {
  mockObligationsAllMet,
  mockObligationsMixed,
  mockObligationsMostlyMet,
  defaultObligations
} from './obligation-data.js'
import { acceptedAudit, mockSubmittedAuditEntry } from './fixture-audit.js'
import {
  FIXTURE_ACME_ACCEPTED_UPDATED_ISO,
  FIXTURE_ANGUS_FRASER_AUDIT_EMAIL,
  FIXTURE_ANGUS_FRASER_AUDIT_USER_ID,
  FIXTURE_BELFAST_COMPANIES_HOUSE_NUMBER,
  FIXTURE_CWMNI_COMPANIES_HOUSE_NUMBER,
  FIXTURE_CWMNI_SUBMITTED_ISO,
  FIXTURE_DEFAULT_COMPANIES_HOUSE_NUMBER,
  FIXTURE_DEFAULT_DATE_SUBMITTED,
  FIXTURE_DEFAULT_DECLARATION_ISO,
  FIXTURE_ENV_REGULATOR_NIEA,
  FIXTURE_ENV_REGULATOR_NRW,
  FIXTURE_ENV_REGULATOR_SEPA,
  FIXTURE_BELFAST_SUBMITTED_ISO,
  FIXTURE_HIGHLAND_COMPANIES_HOUSE_NUMBER,
  FIXTURE_HIGHLAND_SUBMITTED_ISO,
  FIXTURE_MORGAN_DAVIES_AUDIT_EMAIL,
  FIXTURE_MORGAN_DAVIES_AUDIT_USER_ID,
  FIXTURE_OBLIGATION_STATUS_MET,
  FIXTURE_OBLIGATION_STATUS_NOT_MET,
  FIXTURE_REG_43_COMPLIANT,
  FIXTURE_REG_43_NOT_COMPLIANT,
  FIXTURE_SIOBHAN_KELLY_AUDIT_EMAIL,
  FIXTURE_SIOBHAN_KELLY_AUDIT_USER_ID,
  FIXTURE_SUBMISSION_LISTING_ACCEPTED,
  FIXTURE_SUBMISSION_LISTING_NOT_SUBMITTED,
  FIXTURE_SUBMISSION_LISTING_PENDING,
  FIXTURE_SUBMITTER_ANGUS_FRASER,
  FIXTURE_SUBMITTER_CATHERINE_MORRIS,
  FIXTURE_SUBMITTER_MORGAN_DAVIES,
  FIXTURE_SUBMITTER_SIOBHAN_KELLY
} from './fixture-scalars.js'

export const complianceRecordsPartA = [
  {
    key: 'howco-pending',
    registrationType: DIRECT_PRODUCER,
    organisationId: orgs.howco.id,
    organisationName: orgs.howco.name,
    organisationReferenceNumber: orgs.howco.reference,
    companiesHouseNumber: FIXTURE_DEFAULT_COMPANIES_HOUSE_NUMBER,
    submissionStatus: FIXTURE_SUBMISSION_LISTING_PENDING,
    declarationId: MOCK_DECL_HOWCO_ID,
    declarationStatus: MOCK_STATUS_SUBMITTED,
    created: FIXTURE_DEFAULT_DECLARATION_ISO,
    updated: FIXTURE_DEFAULT_DECLARATION_ISO,
    dateSubmitted: FIXTURE_DEFAULT_DATE_SUBMITTED,
    obligationCoveragePercentage: 97,
    obligations: mockObligationsAllMet,
    obligationStatus: FIXTURE_OBLIGATION_STATUS_MET,
    isRegulation43Compliant: FIXTURE_REG_43_COMPLIANT,
    submitterName: FIXTURE_SUBMITTER_CATHERINE_MORRIS,
    audit: [mockSubmittedAuditEntry]
  },
  {
    key: 'greenfield-pending',
    registrationType: DIRECT_PRODUCER,
    organisationId: orgs.greenfield.id,
    organisationName: orgs.greenfield.name,
    organisationReferenceNumber: orgs.greenfield.reference,
    companiesHouseNumber: '23456789',
    submissionStatus: FIXTURE_SUBMISSION_LISTING_PENDING,
    declarationId: 'decl-204872',
    declarationStatus: MOCK_STATUS_SUBMITTED,
    created: '2027-01-28T00:00:00Z',
    updated: '2027-01-28T00:00:00Z',
    dateSubmitted: '2027-01-28',
    obligationCoveragePercentage: 84,
    obligations: mockObligationsMixed,
    obligationStatus: FIXTURE_OBLIGATION_STATUS_NOT_MET,
    isRegulation43Compliant: FIXTURE_REG_43_NOT_COMPLIANT,
    submitterName: 'Priya Rao',
    audit: [mockSubmittedAuditEntry]
  },
  {
    key: 'cwmni-pacio-pending',
    registrationType: DIRECT_PRODUCER,
    organisationId: orgs.cwmniPacio.id,
    organisationName: orgs.cwmniPacio.name,
    organisationReferenceNumber: orgs.cwmniPacio.reference,
    companiesHouseNumber: FIXTURE_CWMNI_COMPANIES_HOUSE_NUMBER,
    businessCountry: MOCK_BUSINESS_COUNTRY_WALES,
    environmentalRegulator: FIXTURE_ENV_REGULATOR_NRW,
    regulatorEmail: mockRegulatorEmailNrw,
    submissionStatus: FIXTURE_SUBMISSION_LISTING_PENDING,
    declarationId: 'decl-401582',
    declarationStatus: MOCK_STATUS_SUBMITTED,
    created: FIXTURE_CWMNI_SUBMITTED_ISO,
    updated: FIXTURE_CWMNI_SUBMITTED_ISO,
    dateSubmitted: '2027-01-25',
    obligationCoveragePercentage: 91,
    obligations: mockObligationsMostlyMet,
    obligationStatus: FIXTURE_OBLIGATION_STATUS_MET,
    isRegulation43Compliant: FIXTURE_REG_43_COMPLIANT,
    submitterName: FIXTURE_SUBMITTER_MORGAN_DAVIES,
    audit: [
      {
        user: {
          id: FIXTURE_MORGAN_DAVIES_AUDIT_USER_ID,
          email: FIXTURE_MORGAN_DAVIES_AUDIT_EMAIL,
          name: FIXTURE_SUBMITTER_MORGAN_DAVIES
        },
        timestamp: FIXTURE_CWMNI_SUBMITTED_ISO,
        action: MOCK_STATUS_SUBMITTED
      }
    ]
  },
  {
    key: 'cwmni-pacio-accepted',
    registrationType: DIRECT_PRODUCER,
    organisationId: orgs.cwmniPacio.id,
    organisationName: orgs.cwmniPacio.name,
    organisationReferenceNumber: orgs.cwmniPacio.reference,
    companiesHouseNumber: FIXTURE_CWMNI_COMPANIES_HOUSE_NUMBER,
    businessCountry: MOCK_BUSINESS_COUNTRY_WALES,
    environmentalRegulator: FIXTURE_ENV_REGULATOR_NRW,
    regulatorEmail: mockRegulatorEmailNrw,
    submissionStatus: FIXTURE_SUBMISSION_LISTING_ACCEPTED,
    declarationId: 'decl-401583',
    declarationStatus: MOCK_STATUS_ACCEPTED,
    created: '2027-01-20T00:00:00Z',
    updated: '2027-01-22T09:15:00Z',
    dateSubmitted: '2027-01-20',
    obligationCoveragePercentage: 94,
    obligations: mockObligationsAllMet,
    obligationStatus: FIXTURE_OBLIGATION_STATUS_MET,
    isRegulation43Compliant: FIXTURE_REG_43_COMPLIANT,
    submitterName: FIXTURE_SUBMITTER_MORGAN_DAVIES,
    audit: [
      {
        user: {
          id: FIXTURE_MORGAN_DAVIES_AUDIT_USER_ID,
          email: FIXTURE_MORGAN_DAVIES_AUDIT_EMAIL,
          name: FIXTURE_SUBMITTER_MORGAN_DAVIES
        },
        timestamp: '2027-01-20T00:00:00Z',
        action: MOCK_STATUS_SUBMITTED
      },
      acceptedAudit('2027-01-22T09:15:00Z', mockWelshRegulatorAuditUser)
    ]
  },
  {
    key: 'highland-pack-pending',
    registrationType: DIRECT_PRODUCER,
    organisationId: orgs.highlandPack.id,
    organisationName: orgs.highlandPack.name,
    organisationReferenceNumber: orgs.highlandPack.reference,
    companiesHouseNumber: FIXTURE_HIGHLAND_COMPANIES_HOUSE_NUMBER,
    businessCountry: MOCK_BUSINESS_COUNTRY_SCOTLAND,
    environmentalRegulator: FIXTURE_ENV_REGULATOR_SEPA,
    regulatorEmail: mockRegulatorEmailSepa,
    submissionStatus: FIXTURE_SUBMISSION_LISTING_PENDING,
    declarationId: 'decl-502691',
    declarationStatus: MOCK_STATUS_SUBMITTED,
    created: FIXTURE_HIGHLAND_SUBMITTED_ISO,
    updated: FIXTURE_HIGHLAND_SUBMITTED_ISO,
    dateSubmitted: '2027-01-24',
    obligationCoveragePercentage: 88,
    obligations: mockObligationsMostlyMet,
    obligationStatus: FIXTURE_OBLIGATION_STATUS_MET,
    isRegulation43Compliant: FIXTURE_REG_43_COMPLIANT,
    submitterName: FIXTURE_SUBMITTER_ANGUS_FRASER,
    audit: [
      {
        user: {
          id: FIXTURE_ANGUS_FRASER_AUDIT_USER_ID,
          email: FIXTURE_ANGUS_FRASER_AUDIT_EMAIL,
          name: FIXTURE_SUBMITTER_ANGUS_FRASER
        },
        timestamp: FIXTURE_HIGHLAND_SUBMITTED_ISO,
        action: MOCK_STATUS_SUBMITTED
      }
    ]
  },
  {
    key: 'highland-pack-accepted',
    registrationType: DIRECT_PRODUCER,
    organisationId: orgs.highlandPack.id,
    organisationName: orgs.highlandPack.name,
    organisationReferenceNumber: orgs.highlandPack.reference,
    companiesHouseNumber: FIXTURE_HIGHLAND_COMPANIES_HOUSE_NUMBER,
    businessCountry: MOCK_BUSINESS_COUNTRY_SCOTLAND,
    environmentalRegulator: FIXTURE_ENV_REGULATOR_SEPA,
    regulatorEmail: mockRegulatorEmailSepa,
    submissionStatus: FIXTURE_SUBMISSION_LISTING_ACCEPTED,
    declarationId: 'decl-502692',
    declarationStatus: MOCK_STATUS_ACCEPTED,
    created: '2027-01-19T00:00:00Z',
    updated: '2027-01-21T11:30:00Z',
    dateSubmitted: '2027-01-19',
    obligationCoveragePercentage: 96,
    obligations: mockObligationsAllMet,
    obligationStatus: FIXTURE_OBLIGATION_STATUS_MET,
    isRegulation43Compliant: FIXTURE_REG_43_COMPLIANT,
    submitterName: FIXTURE_SUBMITTER_ANGUS_FRASER,
    audit: [
      {
        user: {
          id: FIXTURE_ANGUS_FRASER_AUDIT_USER_ID,
          email: FIXTURE_ANGUS_FRASER_AUDIT_EMAIL,
          name: FIXTURE_SUBMITTER_ANGUS_FRASER
        },
        timestamp: '2027-01-19T00:00:00Z',
        action: MOCK_STATUS_SUBMITTED
      },
      acceptedAudit('2027-01-21T11:30:00Z', mockScottishRegulatorAuditUser)
    ]
  },
  {
    key: 'belfast-pack-pending',
    registrationType: DIRECT_PRODUCER,
    organisationId: orgs.belfastPack.id,
    organisationName: orgs.belfastPack.name,
    organisationReferenceNumber: orgs.belfastPack.reference,
    companiesHouseNumber: FIXTURE_BELFAST_COMPANIES_HOUSE_NUMBER,
    businessCountry: MOCK_BUSINESS_COUNTRY_NORTHERN_IRELAND,
    environmentalRegulator: FIXTURE_ENV_REGULATOR_NIEA,
    regulatorEmail: mockRegulatorEmailNiea,
    submissionStatus: FIXTURE_SUBMISSION_LISTING_PENDING,
    declarationId: 'decl-603714',
    declarationStatus: MOCK_STATUS_SUBMITTED,
    created: FIXTURE_BELFAST_SUBMITTED_ISO,
    updated: FIXTURE_BELFAST_SUBMITTED_ISO,
    dateSubmitted: '2027-01-23',
    obligationCoveragePercentage: 86,
    obligations: mockObligationsMixed,
    obligationStatus: FIXTURE_OBLIGATION_STATUS_NOT_MET,
    isRegulation43Compliant: FIXTURE_REG_43_NOT_COMPLIANT,
    submitterName: FIXTURE_SUBMITTER_SIOBHAN_KELLY,
    audit: [
      {
        user: {
          id: FIXTURE_SIOBHAN_KELLY_AUDIT_USER_ID,
          email: FIXTURE_SIOBHAN_KELLY_AUDIT_EMAIL,
          name: FIXTURE_SUBMITTER_SIOBHAN_KELLY
        },
        timestamp: FIXTURE_BELFAST_SUBMITTED_ISO,
        action: MOCK_STATUS_SUBMITTED
      }
    ]
  },
  {
    key: 'belfast-pack-accepted',
    registrationType: DIRECT_PRODUCER,
    organisationId: orgs.belfastPack.id,
    organisationName: orgs.belfastPack.name,
    organisationReferenceNumber: orgs.belfastPack.reference,
    companiesHouseNumber: FIXTURE_BELFAST_COMPANIES_HOUSE_NUMBER,
    businessCountry: MOCK_BUSINESS_COUNTRY_NORTHERN_IRELAND,
    environmentalRegulator: FIXTURE_ENV_REGULATOR_NIEA,
    regulatorEmail: mockRegulatorEmailNiea,
    submissionStatus: FIXTURE_SUBMISSION_LISTING_ACCEPTED,
    declarationId: 'decl-603715',
    declarationStatus: MOCK_STATUS_ACCEPTED,
    created: '2027-01-18T00:00:00Z',
    updated: '2027-01-20T15:45:00Z',
    dateSubmitted: '2027-01-18',
    obligationCoveragePercentage: 93,
    obligations: mockObligationsAllMet,
    obligationStatus: FIXTURE_OBLIGATION_STATUS_MET,
    isRegulation43Compliant: FIXTURE_REG_43_COMPLIANT,
    submitterName: FIXTURE_SUBMITTER_SIOBHAN_KELLY,
    audit: [
      {
        user: {
          id: FIXTURE_SIOBHAN_KELLY_AUDIT_USER_ID,
          email: FIXTURE_SIOBHAN_KELLY_AUDIT_EMAIL,
          name: FIXTURE_SUBMITTER_SIOBHAN_KELLY
        },
        timestamp: '2027-01-18T00:00:00Z',
        action: MOCK_STATUS_SUBMITTED
      },
      acceptedAudit(
        '2027-01-20T15:45:00Z',
        mockNorthernIrelandRegulatorAuditUser
      )
    ]
  },

  {
    key: 'acme-accepted',
    registrationType: DIRECT_PRODUCER,
    organisationId: orgs.acme.id,
    organisationName: orgs.acme.name,
    organisationReferenceNumber: orgs.acme.reference,
    companiesHouseNumber: FIXTURE_DEFAULT_COMPANIES_HOUSE_NUMBER,
    submissionStatus: FIXTURE_SUBMISSION_LISTING_ACCEPTED,
    declarationId: 'decl-309145',
    declarationStatus: MOCK_STATUS_ACCEPTED,
    created: '2027-01-15T00:00:00Z',
    updated: FIXTURE_ACME_ACCEPTED_UPDATED_ISO,
    dateSubmitted: '2027-01-15',
    obligationCoveragePercentage: 100,
    obligations: mockObligationsAllMet,
    obligationStatus: FIXTURE_OBLIGATION_STATUS_MET,
    isRegulation43Compliant: FIXTURE_REG_43_COMPLIANT,
    submitterName: FIXTURE_SUBMITTER_CATHERINE_MORRIS,
    audit: [
      mockSubmittedAuditEntry,
      acceptedAudit(FIXTURE_ACME_ACCEPTED_UPDATED_ISO)
    ]
  },
  {
    key: 'bluesky-accepted',
    registrationType: DIRECT_PRODUCER,
    organisationId: orgs.bluesky.id,
    organisationName: orgs.bluesky.name,
    organisationReferenceNumber: orgs.bluesky.reference,
    companiesHouseNumber: FIXTURE_DEFAULT_COMPANIES_HOUSE_NUMBER,
    submissionStatus: FIXTURE_SUBMISSION_LISTING_ACCEPTED,
    declarationId: 'decl-412067',
    declarationStatus: MOCK_STATUS_ACCEPTED,
    created: '2027-01-10T00:00:00Z',
    updated: '2027-01-10T00:00:00Z',
    dateSubmitted: '2027-01-10',
    obligationCoveragePercentage: 89,
    obligations: mockObligationsMixed,
    obligationStatus: FIXTURE_OBLIGATION_STATUS_NOT_MET,
    isRegulation43Compliant: FIXTURE_REG_43_NOT_COMPLIANT,
    submitterName: FIXTURE_SUBMITTER_CATHERINE_MORRIS,
    audit: [
      mockSubmittedAuditEntry,
      acceptedAudit(FIXTURE_ACME_ACCEPTED_UPDATED_ISO)
    ]
  },

  {
    key: 'sterling-not-submitted',
    registrationType: DIRECT_PRODUCER,
    organisationId: orgs.sterling.id,
    organisationName: orgs.sterling.name,
    organisationReferenceNumber: orgs.sterling.reference,
    submissionStatus: FIXTURE_SUBMISSION_LISTING_NOT_SUBMITTED,
    declarationId: null,
    obligations: null
  },
  {
    key: 'pinnacle-not-submitted',
    registrationType: DIRECT_PRODUCER,
    organisationId: orgs.pinnacle.id,
    organisationName: orgs.pinnacle.name,
    organisationReferenceNumber: orgs.pinnacle.reference,
    submissionStatus: FIXTURE_SUBMISSION_LISTING_NOT_SUBMITTED,
    declarationId: null,
    obligations: []
  },
  {
    key: 'redwood-not-submitted',
    registrationType: DIRECT_PRODUCER,
    organisationId: orgs.redwood.id,
    organisationName: orgs.redwood.name,
    organisationReferenceNumber: orgs.redwood.reference,
    submissionStatus: FIXTURE_SUBMISSION_LISTING_NOT_SUBMITTED,
    declarationId: null,
    // No own obligations — uses the default (all NoDataYet) obligations.
    obligations: defaultObligations
  }
]
