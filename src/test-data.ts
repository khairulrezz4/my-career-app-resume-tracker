import type { Application } from './domain'

export function app(overrides: Partial<Application> = {}): Application {
  return {
    id: '1',
    company: 'Acme',
    role: 'Engineer',
    status: 'Saved',
    date_applied: null,
    job_link: null,
    job_description: '',
    next_action: '',
    next_action_due: null,
    resume_id: null,
    last_update: '2026-12-28T00:00:00Z',
    created_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}
