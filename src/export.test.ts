import { expect, test } from 'vitest'
import type { AllData } from './api'
import { allDataJson, applicationsCsv } from './export'
import { app } from './test-data'

test('CSV has a header and one line for each application', () => {
  const csv = applicationsCsv([app({ job_link: 'https://a.example', date_applied: '2026-12-01' })])
  expect(csv).toBe(
    '\uFEFF"Company","Role","Status","Date applied","Job link","Next action","Next action due","Last update"\r\n' +
      '"Acme","Engineer","Saved","2026-12-01","https://a.example","","","2026-12-28T00:00:00Z"\r\n',
  )
})

test('CSV quotes commas, quotes, and new lines', () =>
  expect(applicationsCsv([app({ company: 'A, "B"\nC' })])).toContain('"A, ""B""\nC"'))

test.each(['=1+1', '+1', '-1', '@x', '\t=1', '\r=1'])('CSV protects formula %j', (company) =>
  expect(applicationsCsv([app({ company })])).toContain(`"'${company}"`),
)

test('JSON holds every record', () => {
  const data: AllData = {
    applications: [app()],
    notes: [{ id: 'n', application_id: '1', text: 'Called', created_at: '2026-12-02T00:00:00Z' }],
    contacts: [],
    status_history: [],
    resumes: [],
  }
  expect(JSON.parse(allDataJson(data))).toEqual(data)
})
