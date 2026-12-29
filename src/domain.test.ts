import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import {
  type Application,
  filterApplications,
  isOverdue,
  isSafeLink,
  localDate,
  needsFollowUp,
  sortApplications,
} from './domain'

const now = new Date('2026-12-29T17:00:00Z') // 01:00 on 30 December in Kuala Lumpur

beforeAll(() => {
  vi.stubEnv('TZ', 'Asia/Kuala_Lumpur')
})
afterAll(() => {
  vi.unstubAllEnvs()
})

function app(overrides: Partial<Application> = {}): Application {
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

test('uses the local date', () => expect(localDate(now)).toBe('2026-12-30'))

test.each([
  ['2026-12-30', false],
  ['2026-12-29', true],
  [null, false],
])('action due %s: overdue %s', (next_action_due, expected) =>
  expect(isOverdue(app({ next_action_due }), now)).toBe(expected),
)

test.each([
  ['Applied', '2026-12-15T17:00:00Z', true],
  ['Interview', '2026-12-15T17:00:00Z', true],
  ['Applied', '2026-12-15T17:00:01Z', false],
  ['Saved', '2026-01-01T00:00:00Z', false],
  ['Rejected', '2026-01-01T00:00:00Z', false],
] as const)('%s updated %s: follow-up %s', (status, last_update, expected) =>
  expect(needsFollowUp(app({ status, last_update }), now)).toBe(expected),
)

test('order is overdue, follow-up, newest update', () => {
  const old = app({ id: 'old', status: 'Offer', last_update: '2026-12-01T00:00:00Z' })
  const fresh = app({ id: 'fresh' })
  const stale = app({ id: 'stale', status: 'Applied', last_update: '2026-12-01T00:00:00Z' })
  const overdue = app({ id: 'overdue', next_action_due: '2026-12-01' })
  const input = [old, fresh, stale, overdue]
  expect(sortApplications(input, now).map((a) => a.id)).toEqual(['overdue', 'stale', 'fresh', 'old'])
  expect(input[0]).toBe(old)
})

test('filters by text in company or role, and by status', () => {
  const apps = [
    app({ id: '1', company: 'Acme', role: 'Dev', status: 'Applied' }),
    app({ id: '2', company: 'Globex', role: 'Acme lead', status: 'Saved' }),
  ]
  expect(filterApplications(apps, ' acme ', '').map((a) => a.id)).toEqual(['1', '2'])
  expect(filterApplications(apps, 'ACME', 'Saved').map((a) => a.id)).toEqual(['2'])
})

test.each([
  ['https://a.example', true],
  ['http://a.example', true],
  ['javascript:alert(1)', false],
  ['data:text/html,x', false],
  ['a.example', false],
])('link %s: %s', (link, expected) => expect(isSafeLink(link)).toBe(expected))
