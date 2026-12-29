import { createClient } from '@supabase/supabase-js'
import { expect, test, vi } from 'vitest'
import { createApi } from './api'
import type { Resume } from './domain'
import { app } from './test-data'

interface Call {
  method: string
  path: string
  query: URLSearchParams
  body: unknown
}

// The real client runs against a fake network, so these tests check the real requests.
function setup(reply: (call: Call) => { status?: number; body: unknown }) {
  const calls: Call[] = []
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input))
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body
    const call = { method: init?.method ?? 'GET', path: url.pathname, query: url.searchParams, body }
    calls.push(call)
    const { status = 200, body: answer } = reply(call)
    return new Response(JSON.stringify(answer), {
      status,
      headers: { 'content-type': 'application/json' },
    })
  }
  const client = createClient('https://project.example', 'sb_publishable_test', {
    global: { fetch },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  vi.spyOn(client.auth, 'getSession').mockResolvedValue({
    data: { session: { user: { id: 'user-1' }, access_token: 'test' } },
    error: null,
  } as never)
  return { api: createApi(client), calls }
}

const denied = { status: 403, body: { message: 'permission denied', code: '42501' } }
const resume: Resume = {
  id: 'r1',
  label: 'CV',
  file_name: 'cv.pdf',
  storage_path: 'user-1/r1.pdf',
  created_at: '2026-12-01T00:00:00Z',
}
const { id: _id, last_update: _update, created_at: _created, ...input } = app()

test('loads more than one page of rows', async () => {
  const notes = Array.from({ length: 2001 }, (_, i) => ({ id: String(i) }))
  const { api } = setup(({ path, query }) => {
    if (!path.endsWith('/notes')) return { body: [] }
    const offset = Number(query.get('offset') ?? 0)
    return { body: notes.slice(offset, offset + Math.min(Number(query.get('limit')), 1000)) }
  })
  const data = await api.loadAll()
  expect(data.notes).toHaveLength(2001)
  expect(new Set(data.notes.map((n) => n.id)).size).toBe(2001)
  expect(data.applications).toEqual([])
})

test('a load error is thrown', async () => {
  const { api } = setup(() => denied)
  await expect(api.loadAll()).rejects.toThrow('permission denied')
})

test('saves a new application with an insert and an old one with an update', async () => {
  const { api, calls } = setup(() => ({ body: [{ id: '1' }] }))
  await api.saveApplication(null, input)
  await api.saveApplication('1', input)
  expect(calls.map((c) => c.method)).toEqual(['POST', 'PATCH'])
  expect(calls[0]?.body).toEqual(input)
  expect(calls[1]?.query.get('id')).toBe('eq.1')
})

test('a change that reaches no row is an error', async () => {
  const { api } = setup(() => ({ body: [] }))
  await expect(api.setStatus('1', 'Offer')).rejects.toThrow('not saved')
  await expect(api.deleteApplication('1')).rejects.toThrow('not saved')
})

test.each([
  ['cv.txt', 10, 'PDF or DOCX'],
  ['cv.pdf', 5_242_881, '5 MB'],
  ['cv.pdf', 0, 'empty'],
])('refuses resume %s of %d bytes', async (name, size, message) => {
  const { api, calls } = setup(() => ({ body: {} }))
  await expect(api.uploadResume(new File([new Uint8Array(size)], name), 'CV')).rejects.toThrow(message)
  expect(calls).toEqual([])
})

test('uploads a resume to the folder of the user', async () => {
  const { api, calls } = setup(({ path }) => ({
    body: path.includes('/storage/') ? { Key: 'k' } : [{ id: 'r1' }],
  }))
  await api.uploadResume(new File(['x'], 'My CV.PDF'), 'CV')
  expect(calls[0]?.path).toMatch(/^\/storage\/v1\/object\/resumes\/user-1\/[0-9a-f-]{36}\.pdf$/)
  expect(calls[1]?.body).toMatchObject({ label: 'CV', file_name: 'My CV.PDF' })
})

test('removes the uploaded file when the row is not saved', async () => {
  const { api, calls } = setup(({ path }) => (path.includes('/rest/') ? denied : { body: { Key: 'k' } }))
  await expect(api.uploadResume(new File(['x'], 'cv.pdf'), 'CV')).rejects.toThrow('permission denied')
  expect(calls.at(-1)).toMatchObject({ method: 'DELETE', path: '/storage/v1/object/resumes' })
})

test('a resume link expires after 60 seconds', async () => {
  const { api, calls } = setup(() => ({ body: { signedURL: '/object/sign/resumes/x?token=t' } }))
  expect(await api.resumeLink(resume)).toContain('token=t')
  expect(calls[0]?.body).toMatchObject({ expiresIn: 60 })
})

test('keeps the file when the resume row is not deleted', async () => {
  const inUse = { status: 409, body: { message: 'still referenced', code: '23503' } }
  const { api, calls } = setup(() => inUse)
  await expect(api.deleteResume(resume)).rejects.toThrow('in use')
  expect(calls.some((c) => c.path.includes('/storage/'))).toBe(false)
})

test('deletes the resume row, then the file', async () => {
  const { api, calls } = setup(() => ({ body: [{ id: 'r1' }] }))
  await api.deleteResume(resume)
  expect(calls.map((c) => c.path)).toEqual(['/rest/v1/resumes', '/storage/v1/object/resumes'])
})
