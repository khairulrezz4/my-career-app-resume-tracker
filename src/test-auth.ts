import { createClient } from '@supabase/supabase-js'

export const FACTOR = { id: 'factor-1', factor_type: 'totp', status: 'verified' }

function token(aal: string): string {
  const part = (value: object) =>
    btoa(JSON.stringify(value)).replaceAll('=', '').replaceAll('+', '-').replaceAll('/', '_')
  const exp = Math.floor(Date.now() / 1000) + 3600
  return `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: 'user-1', aal, exp })}.${part({})}`
}

// The real client runs against a fake sign-in service. The password is "right" and the code is "123456".
export function fakeAuth(factors: object[] = [FACTOR]) {
  const calls: string[] = []
  const user = { id: 'user-1', aud: 'authenticated', email: 'me@example.com', factors }
  const session = (aal: string) => ({
    access_token: token(aal),
    refresh_token: 'refresh',
    token_type: 'bearer',
    expires_in: 3600,
    user,
  })
  const answer = (path: string, method: string, body: Record<string, string>): [number, unknown] => {
    if (path === '/token') {
      return body.password === 'right'
        ? [200, session('aal1')]
        : [400, { code: 'invalid_credentials', msg: 'Invalid login credentials' }]
    }
    if (path === '/user') return [200, user]
    if (path === '/factors') {
      const totp = {
        qr_code: '<svg xmlns="http://www.w3.org/2000/svg" fill="#000"/>',
        secret: 'TESTSECRET',
        uri: '',
      }
      return [200, { id: 'factor-new', type: 'totp', totp }]
    }
    if (path.endsWith('/challenge')) return [200, { id: 'challenge-1', type: 'totp', expires_at: 0 }]
    if (path.endsWith('/verify')) {
      return body.code === '123456'
        ? [200, session('aal2')]
        : [422, { code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' }]
    }
    if (method === 'DELETE') return [200, { id: path.split('/').pop() }]
    if (path === '/logout') return [204, null]
    return [404, { msg: `No fake answer for ${method} ${path}` }]
  }
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input))
    const path = url.pathname.replace('/auth/v1', '')
    const method = init?.method ?? 'GET'
    calls.push(`${method} ${path}`)
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {}
    const [status, reply] = answer(path, method, body)
    return new Response(reply === null ? null : JSON.stringify(reply), {
      status,
      headers: { 'content-type': 'application/json' },
    })
  }
  const client = createClient('https://project.example', 'sb_publishable_test', {
    global: { fetch },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const startSession = async (aal: 'aal1' | 'aal2') => {
    const { error } = await client.auth.setSession({ access_token: token(aal), refresh_token: 'refresh' })
    if (error) throw error
  }
  return { client, calls, startSession }
}
