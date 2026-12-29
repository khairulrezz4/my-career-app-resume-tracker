import type { SupabaseClient } from '@supabase/supabase-js'
import { type FormEvent, useState } from 'react'

interface CodeStep {
  factorId: string
  setup: { qrCode: string; secret: string } | null
}

export function SignIn({ client, onReady }: { client: SupabaseClient; onReady: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<CodeStep | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function checkPassword() {
    const { error } = await client.auth.signInWithPassword({ email, password })
    if (error) throw error
    const factors = await client.auth.mfa.listFactors()
    if (factors.error) throw factors.error
    const factor = factors.data.totp[0]
    if (factor) {
      setStep({ factorId: factor.id, setup: null })
    } else {
      // The secret of an unfinished factor cannot be shown again, so start a new one.
      for (const old of factors.data.all) {
        const removed = await client.auth.mfa.unenroll({ factorId: old.id })
        if (removed.error) throw removed.error
      }
      const { data, error: enrollError } = await client.auth.mfa.enroll({ factorType: 'totp' })
      if (enrollError) throw enrollError
      // The client does not escape the SVG, and a browser cuts a data URL at a bare #.
      const qrCode = data.totp.qr_code.replaceAll('#', '%23')
      setStep({ factorId: data.id, setup: { qrCode, secret: data.totp.secret } })
    }
    setPassword('')
  }

  async function checkCode(factorId: string) {
    const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code })
    if (error) throw error
    onReady()
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      await (step ? checkCode(step.factorId) : checkPassword())
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="sign-in">
      <h1>Job tracker</h1>
      <form onSubmit={submit}>
        {step ? (
          <>
            {step.setup && (
              <>
                <p>Scan this code with your authenticator app. You do this only one time.</p>
                <img src={step.setup.qrCode} alt="QR code for your authenticator app" />
                <p>
                  Or type this secret in the app: <code>{step.setup.secret}</code>
                </p>
              </>
            )}
            <label>
              6-digit code
              <input
                key="code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                title="6 digits"
                required
              />
            </label>
          </>
        ) : (
          <>
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
                required
              />
            </label>
            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </label>
          </>
        )}
        {message && <p role="alert">{message}</p>}
        <button type="submit" className="primary" disabled={busy}>
          {step ? 'Confirm code' : 'Sign in'}
        </button>
      </form>
    </main>
  )
}
