import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { ApplicationList } from './ApplicationList'
import { app } from './test-data'

afterEach(cleanup)

const now = new Date(2026, 11, 29, 12)
const applications = [
  app({ id: 'new', company: 'Newest' }),
  app({ id: 'wait', company: 'Waiting', status: 'Applied', last_update: '2026-12-01T00:00:00Z' }),
  app({
    id: 'late',
    company: 'Late',
    role: 'Analyst',
    status: 'Interview',
    date_applied: '2026-12-10',
    next_action: 'Send the test',
    next_action_due: '2026-12-28',
  }),
]

function setup() {
  const onOpen = vi.fn()
  const onStatus = vi.fn()
  render(<ApplicationList applications={applications} now={now} onOpen={onOpen} onStatus={onStatus} />)
  const rows = screen.getAllByRole('row').slice(1)
  return { onOpen, onStatus, rows, user: userEvent.setup() }
}

test('shows urgent applications first, with marks in words', () => {
  const { rows } = setup()
  const [late, waiting, newest] = rows.map((row) => row.textContent)
  expect(late).toContain('Late')
  expect(late).toContain('Overdue')
  expect(waiting).toContain('Waiting')
  expect(waiting).toContain('Follow up')
  expect(newest).toContain('Newest')
  expect(newest).not.toMatch(/Overdue|Follow up/)
})

test('a row shows role, status, date applied, and next action', () => {
  const row = setup().rows[0] as HTMLElement
  for (const text of ['Analyst', '2026-12-10', 'Send the test', '2026-12-28']) {
    expect(row.textContent).toContain(text)
  }
  expect(within(row).getByRole<HTMLSelectElement>('combobox').value).toBe('Interview')
})

test('opens an application and changes its status', async () => {
  const { user, onOpen, onStatus } = setup()
  await user.click(screen.getByRole('button', { name: 'Late' }))
  expect(onOpen).toHaveBeenCalledWith('late')
  await user.selectOptions(screen.getByRole('combobox', { name: 'Status of Late, Analyst' }), 'Offer')
  expect(onStatus).toHaveBeenCalledWith('late', 'Offer')
})
