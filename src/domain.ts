export const STATUSES = ['Saved', 'Applied', 'Interview', 'Offer', 'Rejected', 'No reply'] as const
export type Status = (typeof STATUSES)[number]

export interface Application {
  id: string
  company: string
  role: string
  status: Status
  date_applied: string | null
  job_link: string | null
  job_description: string
  next_action: string
  next_action_due: string | null
  resume_id: string | null
  last_update: string
  created_at: string
}
export type ApplicationInput = Omit<Application, 'id' | 'last_update' | 'created_at'>

export interface Note {
  id: string
  application_id: string
  text: string
  created_at: string
}

export interface Contact {
  id: string
  application_id: string
  name: string
  email: string
  phone: string
  job_title: string
  created_at: string
}

export interface StatusChange {
  id: string
  application_id: string
  status: Status
  changed_at: string
}

export interface Resume {
  id: string
  label: string
  file_name: string
  storage_path: string
  created_at: string
}

const FOLLOW_UP_MS = 14 * 24 * 60 * 60 * 1000

export function localDate(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function isOverdue(app: Application, now: Date): boolean {
  return app.next_action_due !== null && app.next_action_due < localDate(now)
}

export function needsFollowUp(app: Application, now: Date): boolean {
  const waiting = app.status === 'Applied' || app.status === 'Interview'
  return waiting && now.getTime() - Date.parse(app.last_update) >= FOLLOW_UP_MS
}

export function sortApplications(apps: Application[], now: Date): Application[] {
  const rank = (app: Application) => (isOverdue(app, now) ? 0 : needsFollowUp(app, now) ? 1 : 2)
  return apps.toSorted((a, b) => rank(a) - rank(b) || Date.parse(b.last_update) - Date.parse(a.last_update))
}

export function filterApplications(apps: Application[], text: string, status: Status | ''): Application[] {
  const query = text.trim().toLowerCase()
  return apps.filter(
    (app) =>
      (status === '' || app.status === status) &&
      (app.company.toLowerCase().includes(query) || app.role.toLowerCase().includes(query)),
  )
}

export function isSafeLink(value: string): boolean {
  return /^https?:\/\//i.test(value) && URL.canParse(value)
}
