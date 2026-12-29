import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { App } from './App'
import type { AllData, Api } from './api'
import type { Application, Status } from './domain'
import { fakeAuth } from './test-auth'
import { app } from './test-data'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const applications = [
  app({ id: 'a', company: 'Acme', role: 'Engineer' }),
  app({ id: 'b', company: 'Beta', role: 'Analyst', status: 'Applied' }),
]

// A small store, so that a reload shows what was really saved.
function fakeApi(rows: Application[]) {
  let saved = rows
  const loadAll = vi.fn(
    async (): Promise<AllData> => ({
      applications: saved,
      notes: [],
      contacts: [],
      status_history: [],
      resumes: [],
    }),
  )
  const setStatus = vi.fn(async (id: string, status: Status) => {
    saved = saved.map((a) => (a.id === id ? { ...a, status } : a))
  })
  return { loadAll, setStatus }
}

async function setup(aal: 'aal1' | 'aal2' | null = 'aal2', rows = applications) {
  const auth = fakeAuth()
  if (aal) await auth.startSession(aal)
  const api = fakeApi(rows)
  render(<App client={auth.client} api={api as unknown as Api} />)
  return { ...auth, api, user: userEvent.setup() }
}

const column = (name: string) => screen.getByRole('region', { name: new RegExp(`^${name}`) })
const menu = () => screen.getByRole('combobox', { name: 'Status of Acme, Engineer' })

test('with no session, shows sign-in and loads nothing', async () => {
  const { api } = await setup(null)
  expect(await screen.findByLabelText('Password')).toBeTruthy()
  expect(api.loadAll).not.toHaveBeenCalled()
})

test('with only the password step done, asks for sign-in and loads nothing', async () => {
  const { api } = await setup('aal1')
  expect(await screen.findByLabelText('Password')).toBeTruthy()
  expect(api.loadAll).not.toHaveBeenCalled()
})

test('loads the data after both sign-in steps', async () => {
  const { user, api } = await setup(null)
  await user.type(await screen.findByLabelText('Email'), 'me@example.com')
  await user.type(screen.getByLabelText('Password'), 'right')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  await user.type(await screen.findByLabelText('6-digit code'), '123456')
  expect(api.loadAll).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Confirm code' }))
  expect(await screen.findByText('Acme')).toBeTruthy()
})

test('search and the status filter change both views', async () => {
  const { user } = await setup()
  await screen.findByText('Acme')
  await user.type(screen.getByLabelText('Search'), 'anal')
  expect(screen.queryByText('Acme')).toBeNull()
  expect(screen.getByText('Beta')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Board' }))
  expect(screen.queryByText('Acme')).toBeNull()
  expect(screen.getByText('Beta')).toBeTruthy()
  await user.clear(screen.getByLabelText('Search'))
  await user.selectOptions(screen.getByLabelText('Status'), 'Saved')
  expect(screen.getByText('Acme')).toBeTruthy()
  expect(screen.queryByText('Beta')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'List' }))
  expect(screen.queryByText('Beta')).toBeNull()
})

test('a status change moves the card and reloads the data', async () => {
  const { user, api } = await setup()
  await user.click(await screen.findByRole('button', { name: 'Board' }))
  await user.selectOptions(menu(), 'Offer')
  await vi.waitFor(() => expect(api.loadAll).toHaveBeenCalledTimes(2))
  expect(within(column('Offer')).getByText('Acme')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('when the status save fails, the card goes back and a message appears', async () => {
  const { user, api } = await setup()
  let fail = (_: Error) => {}
  api.setStatus.mockReturnValueOnce(
    new Promise((_, reject) => {
      fail = reject
    }),
  )
  await user.click(await screen.findByRole('button', { name: 'Board' }))
  await user.selectOptions(menu(), 'Offer')
  expect(within(column('Offer')).getByText('Acme')).toBeTruthy()
  fail(new Error('No connection'))
  expect((await screen.findByRole('alert')).textContent).toContain('No connection')
  expect(within(column('Saved')).getByText('Acme')).toBeTruthy()
})

test('when loading fails, shows a message and can try again', async () => {
  const auth = fakeAuth()
  await auth.startSession('aal2')
  const api = fakeApi(applications)
  api.loadAll.mockRejectedValueOnce(new Error('No connection'))
  render(<App client={auth.client} api={api as unknown as Api} />)
  expect((await screen.findByRole('alert')).textContent).toContain('No connection')
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('Acme')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('sign-out ends the session and hides the data', async () => {
  const { user, calls } = await setup()
  await screen.findByText('Acme')
  await user.click(screen.getByRole('button', { name: 'Sign out' }))
  expect(await screen.findByLabelText('Password')).toBeTruthy()
  expect(screen.queryByText('Acme')).toBeNull()
  expect(calls).toContain('POST /logout')
})

test('exports every application, also when a filter is on', async () => {
  const { user } = await setup()
  await screen.findByText('Acme')
  const files: { name: string; blob: Blob }[] = []
  let blob = new Blob()
  URL.createObjectURL = vi.fn((value) => {
    blob = value as Blob
    return 'blob:test'
  })
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    files.push({ name: this.download, blob })
  })
  await user.type(screen.getByLabelText('Search'), 'Acme')
  await user.click(screen.getByRole('button', { name: 'Export CSV' }))
  await user.click(screen.getByRole('button', { name: 'Export JSON' }))
  expect(files.map((f) => f.name.replace(/\d{4}-\d{2}-\d{2}/, 'DATE'))).toEqual([
    'export-DATE.csv',
    'export-DATE.json',
  ])
  expect(await files[0]?.blob.text()).toContain('"Beta"')
  expect(JSON.parse((await files[1]?.blob.text()) ?? '').applications).toHaveLength(2)
})
