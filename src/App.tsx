import type { SupabaseClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApplicationList } from './ApplicationList'
import type { AllData, Api } from './api'
import { Board } from './Board'
import { filterApplications, localDate, STATUSES, type Status } from './domain'
import { allDataJson, applicationsCsv } from './export'
import { SignIn } from './SignIn'

function download(text: string, type: string, extension: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = `export-${localDate(new Date())}.${extension}`
  link.click()
  URL.revokeObjectURL(url)
}

function withStatus(data: AllData | null, id: string, status: Status): AllData | null {
  if (!data) return null
  return { ...data, applications: data.applications.map((a) => (a.id === id ? { ...a, status } : a)) }
}

export function App({ client, api }: { client: SupabaseClient; api: Api }) {
  const [session, setSession] = useState<'checking' | 'out' | 'in'>('checking')
  const [data, setData] = useState<AllData | null>(null)
  const [message, setMessage] = useState('')
  const [loadFailed, setLoadFailed] = useState(false)
  const [view, setView] = useState<'list' | 'board'>('list')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<Status | ''>('')
  const lastLoad = useRef(0)

  const showError = useCallback((action: string, error: unknown) => {
    setMessage(`${action} ${error instanceof Error ? error.message : String(error)}`)
  }, [])

  const load = useCallback(async () => {
    // An older answer must not replace a newer one, or show data after sign-out.
    lastLoad.current += 1
    const thisLoad = lastLoad.current
    try {
      const loaded = await api.loadAll()
      if (thisLoad !== lastLoad.current) return
      setData(loaded)
      setLoadFailed(false)
    } catch (error) {
      if (thisLoad !== lastLoad.current) return
      setLoadFailed(true)
      showError('The applications did not load.', error)
    }
  }, [api, showError])

  useEffect(() => {
    client.auth.mfa.getAuthenticatorAssuranceLevel().then(
      ({ data: level }) => setSession(level?.currentLevel === 'aal2' ? 'in' : 'out'),
      () => setSession('out'),
    )
    const { data: listener } = client.auth.onAuthStateChange((event) => {
      if (event !== 'SIGNED_OUT') return
      lastLoad.current += 1
      setSession('out')
      setData(null)
      setMessage('')
      setLoadFailed(false)
    })
    return () => listener.subscription.unsubscribe()
  }, [client])

  useEffect(() => {
    if (session === 'in') load()
  }, [session, load])

  async function changeStatus(id: string, status: Status) {
    const before = data?.applications.find((application) => application.id === id)
    if (!before) return
    setMessage('')
    setData((current) => withStatus(current, id, status))
    try {
      await api.setStatus(id, status)
    } catch (error) {
      setData((current) => withStatus(current, id, before.status))
      showError(`The status of ${before.company} did not change.`, error)
      return
    }
    await load()
  }

  async function signOut() {
    const { error } = await client.auth.signOut()
    if (error) showError('You are still signed in.', error)
  }

  function tryAgain() {
    setMessage('')
    load()
  }

  if (session === 'checking') return <main aria-busy="true" />
  if (session === 'out') return <SignIn client={client} onReady={() => setSession('in')} />

  const View = view === 'list' ? ApplicationList : Board
  const shown = data ? filterApplications(data.applications, search, statusFilter) : []

  return (
    <>
      <header>
        <h1>Job tracker</h1>
        {data && (
          <>
            <button
              type="button"
              onClick={() => download(applicationsCsv(data.applications), 'text/csv', 'csv')}
            >
              Export CSV
            </button>
            <button type="button" onClick={() => download(allDataJson(data), 'application/json', 'json')}>
              Export JSON
            </button>
          </>
        )}
        <button type="button" onClick={signOut}>
          Sign out
        </button>
      </header>
      <main>
        {message && (
          <div role="alert">
            {message}
            {loadFailed && (
              <button type="button" onClick={tryAgain}>
                Try again
              </button>
            )}
          </div>
        )}
        {!data && !loadFailed && <p>Loading your applications…</p>}
        {data && (
          <>
            <div className="controls">
              <fieldset>
                <legend>View</legend>
                <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>
                  List
                </button>
                <button type="button" aria-pressed={view === 'board'} onClick={() => setView('board')}>
                  Board
                </button>
              </fieldset>
              <label>
                Search
                <input
                  type="search"
                  placeholder="Company or role"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <label>
                Status
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as Status | '')}
                >
                  <option value="">All</option>
                  {STATUSES.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </label>
            </div>
            {shown.length === 0 && (
              <p>{data.applications.length === 0 ? 'No applications yet.' : 'No application matches.'}</p>
            )}
            {(shown.length > 0 || view === 'board') && (
              <View applications={shown} now={new Date()} onOpen={() => {}} onStatus={changeStatus} />
            )}
          </>
        )}
      </main>
    </>
  )
}
