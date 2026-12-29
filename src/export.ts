import type { AllData } from './api'
import type { Application } from './domain'

function cell(value: string | null): string {
  const text = value ?? ''
  // A spreadsheet runs a cell that starts with one of these characters as a formula.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return `"${safe.replaceAll('"', '""')}"`
}

export function applicationsCsv(apps: Application[]): string {
  const header = [
    'Company',
    'Role',
    'Status',
    'Date applied',
    'Job link',
    'Next action',
    'Next action due',
    'Last update',
  ]
  const rows = apps.map((a) => [
    a.company,
    a.role,
    a.status,
    a.date_applied,
    a.job_link,
    a.next_action,
    a.next_action_due,
    a.last_update,
  ])
  // The byte order mark makes Excel read the file as UTF-8.
  return `\uFEFF${[header, ...rows].map((row) => `${row.map(cell).join(',')}\r\n`).join('')}`
}

export function allDataJson(data: AllData): string {
  return JSON.stringify(data, null, 2)
}
