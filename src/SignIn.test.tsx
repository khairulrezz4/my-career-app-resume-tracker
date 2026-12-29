import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { SignIn } from './SignIn'
import { FACTOR, fakeAuth } from './test-auth'

afterEach(cleanup)

function setup(factors?: object[]) {
  const auth = fakeAuth(factors)
  const onReady = vi.fn()
  render(<SignIn client={auth.client} onReady={onReady} />)
  return { ...auth, onReady, user: userEvent.setup() }
}

async function enterPassword(user: ReturnType<typeof userEvent.setup>, password = 'right') {
  await user.type(screen.getByLabelText('Email'), 'me@example.com')
  await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

test('asks for the password, then the code, then opens the app', async () => {
  const { user, onReady, calls } = setup()
  await enterPassword(user)
  await user.type(await screen.findByLabelText('6-digit code'), '123456')
  expect(onReady).not.toHaveBeenCalled()
  expect(screen.queryByRole('img')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Confirm code' }))
  await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce())
  expect(calls).not.toContain('POST /factors')
})

test('shows a message for a wrong password', async () => {
  const { user, onReady } = setup()
  await enterPassword(user, 'wrong')
  expect((await screen.findByRole('alert')).textContent).toContain('Invalid login credentials')
  expect(screen.getByLabelText('Password')).toBeTruthy()
  expect(onReady).not.toHaveBeenCalled()
})

test('a wrong code shows a message and keeps the user on the code step', async () => {
  const { user, onReady } = setup()
  await enterPassword(user)
  await user.type(await screen.findByLabelText('6-digit code'), '000000')
  await user.click(screen.getByRole('button', { name: 'Confirm code' }))
  expect((await screen.findByRole('alert')).textContent).toContain('Invalid TOTP code entered')
  expect(screen.getByLabelText('6-digit code')).toBeTruthy()
  expect(onReady).not.toHaveBeenCalled()
})

test('with no factor, shows the QR code and the text secret first', async () => {
  const { user, onReady } = setup([])
  await enterPassword(user)
  const image = await screen.findByRole('img', { name: /QR code/ })
  // A browser cuts a data URL at a bare #.
  expect(image.getAttribute('src')).toMatch(/^data:image\/svg\+xml[^#]+%23000/)
  expect(screen.getByText('TESTSECRET')).toBeTruthy()
  await user.type(screen.getByLabelText('6-digit code'), '123456')
  await user.click(screen.getByRole('button', { name: 'Confirm code' }))
  await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce())
})

test('removes an unfinished factor before it makes a new one', async () => {
  const { user, calls } = setup([{ ...FACTOR, id: 'old', status: 'unverified' }])
  await enterPassword(user)
  await screen.findByText('TESTSECRET')
  expect(calls.indexOf('DELETE /factors/old')).toBeGreaterThan(-1)
  expect(calls.indexOf('DELETE /factors/old')).toBeLessThan(calls.indexOf('POST /factors'))
})

test('has no sign-up link', () => {
  setup()
  expect(screen.queryByRole('link')).toBeNull()
  expect(screen.queryByText(/sign up|create.*account/i)).toBeNull()
})
