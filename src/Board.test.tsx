import { cleanup, createEvent, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { Board } from './Board'
import { app } from './test-data'

afterEach(cleanup)

const applications = [
  app({ id: 'a', company: 'Acme', status: 'Saved' }),
  app({ id: 'b', company: 'Beta', status: 'Applied', next_action_due: '2026-12-01' }),
]

function setup() {
  const onOpen = vi.fn()
  const onStatus = vi.fn()
  render(
    <Board applications={applications} now={new Date(2026, 11, 29)} onOpen={onOpen} onStatus={onStatus} />,
  )
  return { onOpen, onStatus, user: userEvent.setup() }
}

const column = (name: string) => screen.getByRole('region', { name: new RegExp(`^${name}`) })

// jsdom has no DataTransfer.
function transfer() {
  const values: Record<string, string> = {}
  return {
    setData: (type: string, value: string) => {
      values[type] = value
    },
    getData: (type: string) => values[type] ?? '',
  }
}

function drag(company: string, target: string) {
  const dataTransfer = transfer()
  const card = screen.getByRole('button', { name: company }).closest('li') as HTMLElement
  fireEvent.dragStart(card, { dataTransfer })
  const over = createEvent.dragOver(column(target), { dataTransfer })
  fireEvent(column(target), over)
  expect(over.defaultPrevented).toBe(true)
  fireEvent.drop(column(target), { dataTransfer })
}

test('shows the six statuses in order, with each card in its column', () => {
  setup()
  const names = screen.getAllByRole('heading', { level: 2 }).map((h) => h.firstChild?.textContent)
  expect(names).toEqual(['Saved', 'Applied', 'Interview', 'Offer', 'Rejected', 'No reply'])
  expect(within(column('Saved')).getByText('Acme')).toBeTruthy()
  expect(within(column('Applied')).getByText('Beta')).toBeTruthy()
  expect(within(column('Applied')).getByText('Overdue')).toBeTruthy()
})

test('a drop on another column changes the status', () => {
  const { onStatus } = setup()
  drag('Acme', 'Interview')
  expect(onStatus.mock.calls).toEqual([['a', 'Interview']])
})

test('a drop on the same column changes nothing', () => {
  const { onStatus } = setup()
  drag('Acme', 'Saved')
  expect(onStatus).not.toHaveBeenCalled()
})

test('a drop of something that is not a card changes nothing', () => {
  const { onStatus } = setup()
  const dataTransfer = transfer()
  dataTransfer.setData('text/plain', 'some text')
  fireEvent.drop(column('Offer'), { dataTransfer })
  expect(onStatus).not.toHaveBeenCalled()
})

test('the menu on a card changes the status', async () => {
  const { user, onStatus } = setup()
  await user.selectOptions(screen.getByRole('combobox', { name: 'Status of Acme, Engineer' }), 'No reply')
  expect(onStatus).toHaveBeenCalledWith('a', 'No reply')
})

test('opens an application', async () => {
  const { user, onOpen } = setup()
  await user.click(screen.getByRole('button', { name: 'Beta' }))
  expect(onOpen).toHaveBeenCalledWith('b')
})
