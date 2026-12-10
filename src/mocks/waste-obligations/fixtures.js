// waste-obligations mock data: compliance records split across part modules (Sonar S1047).
// See ./compliance-records-part-*.js and ./fixture-audit.js.

import { complianceRecordsPartA } from './compliance-records-part-a.js'
import { complianceRecordsPartB } from './compliance-records-part-b.js'
import { complianceRecordsPartC } from './compliance-records-part-c.js'

export const complianceRecords = [
  ...complianceRecordsPartA,
  ...complianceRecordsPartB,
  ...complianceRecordsPartC
]
