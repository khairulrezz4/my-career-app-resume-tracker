# Job Application Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a private web app where one person tracks job applications on a list and a board.

**Architecture:** A React page speaks directly to Supabase. Row-level security, triggers, and storage policies in SQL protect the data. Cloudflare serves the page files only.

**Tech Stack:** TypeScript, React, Vite, Supabase, Biome, Vitest, pgTAP, GitHub Actions, Wrangler.

**Spec:** `docs/software-requirements.md` (implements `docs/user-requirements.md`)

## Global Constraints

- Statuses, exact text and order: `Saved`, `Applied`, `Interview`, `Offer`, `Rejected`, `No reply`.
- Follow-up limit: 14 days. Resume limit: 5 MB (5242880 bytes), PDF and DOCX only. Resume link life: 60 seconds.
- Exact versions, installed with `--save-exact`: react and react-dom 19.3.1, @supabase/supabase-js 2.121.0, vite 8.4.6, @vitejs/plugin-react 6.4.0, typescript 7.1.2, vitest 5.1.2, jsdom 31.3.0, @testing-library/react 16.3.3, @testing-library/dom 10.4.2, @testing-library/user-event 14.6.15, @types/react 19.3.4, @types/react-dom 19.3.0, @biomejs/biome 2.6.12, supabase 3.8.0, wrangler 4.177.0. Ask the user before you add any other dependency.
- Node.js 24 in CI.
- Pin every action to a full commit SHA. Set `permissions:` and `timeout-minutes` on every job. No `${{ }}` inside `run:`.
- The repository is public: no personal data, secret key, password, or token in any file or log. Tests use invented data only.
- Never use `dangerouslySetInnerHTML`.
- Do not weaken a check to make it pass. Stop and ask.
- A change that weakens or removes a test or an eval needs its own pull request and the user's explicit approval.
- Every commit, push, pull request, and merge needs the user's approval. Subagents never do these.

## Review Focus

1. More than 1,000 rows: Supabase returns at most 1,000 rows by default. The export must still hold every record (Task 4).
2. The session expires during an edit: the save fails with a message, and the typed text stays (Task 6).
3. A double click on Save: only one application is created (Task 6).
4. An action due today, late in the evening in a time zone ahead of UTC: it is not overdue (Task 2).
5. A board move that fails to save: the card returns to its old column, and a message appears (Task 5).

## Files

| Path | Responsibility |
| --- | --- |
| `src/domain.ts` | Types, order, follow-up, overdue, filter, link check |
| `src/export.ts` | CSV and JSON text |
| `src/config.ts` | Supabase URL and publishable key |
| `src/api.ts` | Every Supabase call |
| `src/SignIn.tsx` | Password and TOTP steps |
| `src/App.tsx` | Session, data loading, screen choice, messages |
| `src/ApplicationList.tsx`, `src/Board.tsx` | The two views |
| `src/ApplicationForm.tsx`, `src/ApplicationDetails.tsx` | Edit fields; notes, contacts, history, resume |
| `src/styles.css` | Styles |
| `supabase/migrations/20261229000000_init.sql` | Tables, triggers, policies, bucket |
| `supabase/tests/access.test.sql`, `supabase/tests/behavior.test.sql` | pgTAP tests |
| `public/_headers`, `wrangler.jsonc` | Security headers, page host |
| `.github/workflows/pipeline_dso.yaml` | Pipeline |
| `evals/security/` | Known defects that the tests must catch |
| `.claude/skills/verify-job-tracker/` | Steps to check the app in a real browser |
| `docs/runbook.md` | Setup, deploy, restore, lost authenticator |

---

### Task 1: Project skeleton and pipeline checks

**Files:** Create `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `biome.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/App.test.tsx`, `.gitignore`, `.gitattributes`, `README.md`, `.github/workflows/pipeline_dso.yaml`, `.github/pipeline/build-list.json`, `.github/pipeline/deployment-targets.json`, `.github/dependabot.yml`

**Interfaces:**
- Produces: scripts `build` = `tsc --noEmit && vite build`, `test` = `biome ci . && vitest run`. Build output is `dist`. Job id `devsecops` has output `artifact-sha256` and artifact name `web-dist`.

- [ ] **Step 1:** Run `git init -b main`, then create branch `feat/skeleton`. `.gitignore` holds `node_modules/`, `dist/`, `.env*`, `.wrangler/`, `supabase/.temp/`, `supabase/.branches/`, `.claude/settings.local.json`, `*.csv`, `*.pdf`, `*.docx`, and `export-*.json`. `.gitattributes` holds `* text=auto eol=lf`.
- [ ] **Step 2:** Install the packages at the versions in Global Constraints.
- [ ] **Step 3: Write the failing test** in `src/App.test.tsx`

```tsx
test('shows the app name', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Job tracker' })).toBeTruthy()
})
```

- [ ] **Step 4:** Run `npm test`. Expected: FAIL. Implement `App`, then run `npm test && npm run build`. Expected: PASS, and `dist/index.html` exists.
- [ ] **Step 5:** Copy the three files in `.github/boilerplate/node/.github` from `my-devsecops-project` at commit `10188bbff9c4f4c50bd50c96bd8fe08035d95a1f`. Then change them:
  - Replace `@main` with that SHA and the comment `# main 2026-12-27`.
  - Set `runtime-version: '24'`. Remove the `tags` trigger. Keep `deploy-enabled: false`.
  - In `deployment-targets.json`, keep one target: environment `production`, branch `main`, `requiresApproval: true`.
  - Keep `id-token: write` on the `devsecops` job. The central workflow does not start without it.
- [ ] **Step 6:** `.github/dependabot.yml` updates `npm` and `github-actions` weekly.
- [ ] **Step 7:** From `my-devsecops-project`, run `python scripts/check_caller.py ../my-career-app-resume-tracker`. Expected: it passes and lists the manual settings.
- [ ] **Step 8:** After approval, commit `feat: add project skeleton and pipeline checks`, create the public repository `my-career-app-resume-tracker`, and open the first pull request. Expected: all `devsecops` checks pass.
- [ ] **Step 9:** After approval, turn on secret scanning with push protection, and add a ruleset for `main`: pull request required, checks required, no force-push. If GitHub refuses the ruleset, stop and tell the user.

### Task 2: Domain rules

**Files:** Create `src/domain.ts`; Test `src/domain.test.ts`

**Interfaces:**
- Produces:

```ts
export const STATUSES = ['Saved', 'Applied', 'Interview', 'Offer', 'Rejected', 'No reply'] as const
export type Status = (typeof STATUSES)[number]
export interface Application {
  id: string; company: string; role: string; status: Status
  date_applied: string | null      // YYYY-MM-DD
  job_link: string | null; job_description: string
  next_action: string; next_action_due: string | null   // YYYY-MM-DD
  resume_id: string | null; last_update: string; created_at: string   // ISO time
}
export type ApplicationInput = Omit<Application, 'id' | 'last_update' | 'created_at'>
export interface Note { id: string; application_id: string; text: string; created_at: string }
export interface Contact { id: string; application_id: string; name: string; email: string; phone: string; job_title: string; created_at: string }
export interface StatusChange { id: string; application_id: string; status: Status; changed_at: string }
export interface Resume { id: string; label: string; file_name: string; storage_path: string; created_at: string }
export function localDate(now: Date): string
export function isOverdue(app: Application, now: Date): boolean
export function needsFollowUp(app: Application, now: Date): boolean
export function sortApplications(apps: Application[], now: Date): Application[]
export function filterApplications(apps: Application[], text: string, status: Status | ''): Application[]
export function isSafeLink(value: string): boolean
```

- [ ] **Step 1: Write the failing tests.** Helper `app(overrides)` returns a valid `Application`. Set `process.env.TZ = 'Asia/Kuala_Lumpur'` for this file.

```ts
const now = new Date('2026-12-29T17:00:00Z') // 01:00 on 30 December in Kuala Lumpur
test('uses the local date', () => expect(localDate(now)).toBe('2026-12-30'))
test('due today is not overdue', () => expect(isOverdue(app({ next_action_due: '2026-12-30' }), now)).toBe(false))
test('due yesterday is overdue', () => expect(isOverdue(app({ next_action_due: '2026-12-29' }), now)).toBe(true))
test('no due date is not overdue', () => expect(isOverdue(app({ next_action_due: null }), now)).toBe(false))
test.each([
  ['Applied', '2026-12-15T17:00:00Z', true],
  ['Interview', '2026-12-15T17:00:00Z', true],
  ['Applied', '2026-12-15T17:00:01Z', false],
  ['Saved', '2026-01-01T00:00:00Z', false],
  ['Rejected', '2026-01-01T00:00:00Z', false],
] as const)('%s updated %s: follow-up %s', (status, last_update, expected) =>
  expect(needsFollowUp(app({ status, last_update }), now)).toBe(expected))
test('order is overdue, follow-up, newest update', () => {
  const old = app({ id: 'old', status: 'Offer', last_update: '2026-12-01T00:00:00Z' })
  const fresh = app({ id: 'fresh', last_update: '2026-12-28T00:00:00Z' })
  const stale = app({ id: 'stale', status: 'Applied', last_update: '2026-12-01T00:00:00Z' })
  const overdue = app({ id: 'overdue', next_action_due: '2026-12-01' })
  expect(sortApplications([old, fresh, stale, overdue], now).map((a) => a.id)).toEqual(['overdue', 'stale', 'fresh', 'old'])
})
test('filters by text in company or role, and by status', () => {
  const apps = [app({ id: '1', company: 'Acme', role: 'Dev', status: 'Applied' }), app({ id: '2', company: 'Globex', role: 'Acme lead', status: 'Saved' })]
  expect(filterApplications(apps, ' acme ', '').map((a) => a.id)).toEqual(['1', '2'])
  expect(filterApplications(apps, 'ACME', 'Saved').map((a) => a.id)).toEqual(['2'])
})
test.each([['https://a.example', true], ['http://a.example', true], ['javascript:alert(1)', false], ['data:text/html,x', false], ['a.example', false]])(
  'link %s: %s', (link, expected) => expect(isSafeLink(link)).toBe(expected))
```

- [ ] **Step 2:** Run `npx vitest run src/domain.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. `sortApplications` returns a new array. `isSafeLink` uses `new URL`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS. After approval, commit `feat: add application rules`.

### Task 3: Database, access rules, and database checks

**Files:** Create `supabase/config.jsonc` (from `npx supabase init`), the migration, and both pgTAP files; Modify `.github/workflows/pipeline_dso.yaml`

**Interfaces:**
- Produces: tables and columns that match the Task 2 types, plus `user_id`. Private bucket `resumes`. Object path `<user id>/<uuid>.<pdf|docx>`. Pipeline job id `database`.

- [ ] **Step 1: Write the failing tests** in `access.test.sql` and `behavior.test.sql`. Use two users in `auth.users`, and set `role` and `request.jwt.claims` for each case. Assert each line:
  - `anon` cannot select, insert, update, or delete on any of the five tables.
  - User A with `aal1` sees 0 rows and cannot insert.
  - User A with `aal2` sees their own rows. User B with `aal2` sees 0 of them, and an update or delete by B changes 0 rows.
  - A cannot insert a row with B's `user_id`, a note on B's application, or an application that uses B's resume.
  - A cannot insert, update, or delete in `status_history`.
  - Every table in `public` has row-level security on.
  - In `storage.objects`: B and `anon` cannot read A's file, A with `aal1` cannot read it, and A cannot insert into B's folder.
  - Bucket `resumes` is not public, has limit 5242880, and permits only the PDF and DOCX MIME types.
  - An empty or blank company or role, an unknown status, and a `javascript:` link are refused.
  - An insert writes one history row. A status change writes one more and sets `last_update`. A role change writes none and keeps `last_update`. A new note sets `last_update`.
  - A delete of an application removes its history, notes, and contacts, and keeps its resume. A delete of a resume in use fails.
- [ ] **Step 2: Write the migration.** Each table has `id uuid primary key default gen_random_uuid()`, `user_id uuid not null default auth.uid() references auth.users(id) on delete cascade`, and `created_at timestamptz not null default now()`. Text fields that are not null in the Task 2 types are `not null default ''`. Required decisions:

```sql
-- applications and resumes: the parent key that proves the same owner (SEC-02)
unique (id, user_id)
-- applications
foreign key (resume_id, user_id) references public.resumes (id, user_id) on delete restrict
check (btrim(company) <> '' and btrim(role) <> '')
check (status in ('Saved','Applied','Interview','Offer','Rejected','No reply'))
check (job_link ~* '^https?://')
-- status_history, notes, contacts
foreign key (application_id, user_id) references public.applications (id, user_id) on delete cascade

-- each table t
alter table public.t enable row level security;
revoke all on public.t from anon, authenticated;
grant select, insert, update, delete on public.t to authenticated; -- status_history: select only
create policy own_rows on public.t for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy require_mfa on public.t as restrictive for all to authenticated
  using ((select auth.jwt()->>'aal') = 'aal2') with check ((select auth.jwt()->>'aal') = 'aal2');

-- storage.objects: the same pair; own_rows becomes
bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text
```

  Triggers: before update on `applications`, set `last_update = now()` only when `status` changes. After insert, or after a change of `status`, add a `status_history` row with the application's `user_id`. That function is `security definer` with `set search_path = ''`, and `public` cannot execute it. After insert on `notes`, set the application's `last_update`.
- [ ] **Step 3:** Add job `database` to the pipeline: `ubuntu-latest`, `timeout-minutes: 15`, `permissions: contents: read`. Use the checkout and setup-node SHAs from the central workflow, with `persist-credentials: false`. Run `npm ci`, `npx supabase db start`, `npx supabase test db`.
- [ ] **Step 4:** After approval, push the tests without the migration. Expected: `database` FAILS. Then push the migration. Expected: PASS. The PC has no container runtime, so this check runs only in GitHub Actions.
- [ ] **Step 5:** Ask the user for a security review of the migration before the merge.

### Task 4: Data access and export

**Files:** Create `src/config.ts`, `src/api.ts`, `src/export.ts`; Test `src/api.test.ts`, `src/export.test.ts`

**Interfaces:**
- Consumes: Task 2 types, Task 3 tables.
- Produces (every `api` function throws `Error` when Supabase returns an error):

```ts
// config.ts
// VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY replace the production values for local checks
export const SUPABASE_URL: string; export const SUPABASE_PUBLISHABLE_KEY: string
// api.ts
export interface AllData { applications: Application[]; notes: Note[]; contacts: Contact[]; status_history: StatusChange[]; resumes: Resume[] }
export function createApi(client: SupabaseClient): Api
export interface Api {
  loadAll(): Promise<AllData>
  saveApplication(id: string | null, input: ApplicationInput): Promise<void>
  setStatus(id: string, status: Status): Promise<void>
  deleteApplication(id: string): Promise<void>
  saveNote(id: string | null, applicationId: string, text: string): Promise<void>
  deleteNote(id: string): Promise<void>
  saveContact(id: string | null, applicationId: string, input: Pick<Contact, 'name' | 'email' | 'phone' | 'job_title'>): Promise<void>
  deleteContact(id: string): Promise<void>
  uploadResume(file: File, label: string): Promise<void>
  resumeLink(resume: Resume): Promise<string>
  deleteResume(resume: Resume): Promise<void>
}
// export.ts
export function applicationsCsv(apps: Application[]): string
export function allDataJson(data: AllData): string
```

- [ ] **Step 1: The user creates the Supabase project** and gives the project URL and the publishable key (`sb_publishable_...`) only. Both are safe in public code. If the secret scan flags the key, stop and ask.
- [ ] **Step 2: Write the failing tests** with a fake client:
  - `loadAll` with 2,001 notes in the fake returns 2,001 notes.
  - `uploadResume` refuses a `.txt` file and a file of 5,242,881 bytes before any call. If the row insert fails, it removes the uploaded file and throws.
  - `deleteResume` deletes the row first. If that fails, it does not remove the file.
  - `resumeLink` asks for 60 seconds.

```ts
test('quotes commas, quotes, and new lines', () =>
  expect(applicationsCsv([app({ company: 'A, "B"\nC' })])).toContain('"A, ""B""\nC"'))
test.each(['=1+1', '+1', '-1', '@x', '\t=1'])('protects formula %j', (company) =>
  expect(applicationsCsv([app({ company })])).toContain(`"'${company}"`))
test('JSON holds every record', () => expect(JSON.parse(allDataJson(data))).toEqual(data))
```

- [ ] **Step 3:** Run both files. Expected: FAIL. Implement: read pages of 1,000 with `.order('id').range()` until a page is short. The CSV quotes every cell, starts with a byte order mark, and has the columns company, role, status, date applied, job link, next action, next action due, last update.
- [ ] **Step 4:** Run `npm test`. Expected: PASS. After approval, commit `feat: add data access and export`.

### Task 5: Sign-in, list, and board

**Files:** Create `src/SignIn.tsx`, `src/ApplicationList.tsx`, `src/Board.tsx`, `src/styles.css`; Modify `src/App.tsx`, `src/main.tsx`; Test one `.test.tsx` file for each component

**Interfaces:**
- Consumes: `Api`, `AllData`, and the Task 2 functions.
- Produces:

```tsx
export function App(props: { client: SupabaseClient; api: Api }): JSX.Element
export function SignIn(props: { client: SupabaseClient; onReady: () => void }): JSX.Element
interface ViewProps { applications: Application[]; now: Date; onOpen: (id: string) => void; onStatus: (id: string, status: Status) => void }
export function ApplicationList(props: ViewProps): JSX.Element
export function Board(props: ViewProps): JSX.Element
```

- [ ] **Step 1: Write the failing tests:**
  - With no session, or a session at `aal1`, `App` shows sign-in and does not call `loadAll`.
  - `SignIn` asks for email and password, then a 6-digit code. With no factor yet, it shows the QR code and the text secret first. A wrong code shows a message and keeps the user on that step. There is no sign-up link.
  - `ApplicationList` rows show company, role, status, date applied, and next action, in `sortApplications` order. Marks use the text `Overdue` and `Follow up`, not color only.
  - `Board` shows six columns in `STATUSES` order. A drop on another column calls `onStatus(id, status)`. A drop on the same column does not. Each card has a status `select` with a label.
  - Search text and the status filter change both views.
  - When `setStatus` fails, the card returns to its old column and `role="alert"` shows a message.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL. Implement. Use native `draggable`, `onDragStart`, `onDragOver`, and `onDrop`. `App` reloads data after each change. It has List and Board buttons, a sign-out button, and two export buttons with file names `export-YYYY-MM-DD.csv` and `export-YYYY-MM-DD.json`.
- [ ] **Step 3:** Run `npm test && npm run build`. Expected: PASS. After approval, commit `feat: add sign-in, list, and board`.

### Task 6: Application form and details

**Files:** Create `src/ApplicationForm.tsx`, `src/ApplicationDetails.tsx`; Modify `src/App.tsx`; Test one `.test.tsx` file for each component

**Interfaces:**
- Consumes: `Api`, `AllData`, `ApplicationInput`, `isSafeLink`.
- Produces:

```tsx
export function ApplicationForm(props: { initial: Application | null; resumes: Resume[]; onSave: (input: ApplicationInput) => Promise<void>; onCancel: () => void }): JSX.Element
export function ApplicationDetails(props: { application: Application; data: AllData; api: Api; onChanged: () => Promise<void>; onClose: () => void }): JSX.Element
```

- [ ] **Step 1: Write the failing tests:**
  - A new form has status `Saved`. A blank company or role, or an unsafe link, shows a message next to the field and does not call `onSave`.
  - Two fast clicks on Save call `onSave` once.
  - When `onSave` rejects, `role="alert"` shows a message and every field keeps its text.
  - Details show notes newest first, contacts, and each status with its date. A note with the text `<img src=x onerror=alert(1)>` appears as that text, and no `img` element exists.
  - Delete of an application, note, contact, or resume asks for confirmation in a `<dialog>`. Cancel makes no API call.
  - Resume upload shows the refusal message from `api`. A resume in use shows that it cannot be deleted.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL. Implement. Job links use `target="_blank" rel="noopener noreferrer"`.
- [ ] **Step 3:** Run `npm test && npm run build`. Expected: PASS. After approval, commit `feat: add application form and details`.

### Task 7: Security evals

**Files:** Create `evals/security/run.sh`, `evals/security/README.md`, and one folder for each case with `defect.patch` and `expect.txt`; Modify `.github/workflows/pipeline_dso.yaml`

**Interfaces:**
- Produces: `bash evals/security/run.sh app|database`. Exit code 0 means that the tests caught every defect.

| Case | Suite | Defect |
| --- | --- | --- |
| `rls-off` | database | Row-level security is off on `applications` |
| `mfa-not-required` | database | The `require_mfa` policy on `applications` is gone |
| `foreign-resume` | database | The resume key does not check the owner |
| `public-bucket` | database | The bucket `resumes` is public |
| `unsafe-link` | app | `isSafeLink` accepts `javascript:` |
| `csv-formula` | app | The CSV does not protect formulas |

- [ ] **Step 1:** Write the cases. `expect.txt` holds the name of the test that must fail.
- [ ] **Step 2:** Write `run.sh` with `set -euo pipefail`. It stops if the working tree is not clean. It runs the suite without a defect first, and that run must pass. For each case it applies the patch, runs the suite, and reverses the patch, also after an error. A case passes only if the suite fails and its output names the test in `expect.txt`. A patch that does not apply is a failure. The database suite is `npx supabase db reset` and `npx supabase test db`. The app suite is `npx vitest run`.
- [ ] **Step 3:** Prove the runner: with an empty `defect.patch` replacement that changes only a comment, it must exit with an error. Remove that case after the check.
- [ ] **Step 4:** Add the app suite as job `evals`, and the database suite as a step in job `database`. Run the app suite on the PC. Expected: 2 of 2 defects caught. In GitHub Actions, expected: 4 of 4 database defects caught.
- [ ] **Step 5:** After approval, commit `test: add security evals`.

### Task 8: Browser verification skill

**Files:** Create `.claude/skills/verify-job-tracker/SKILL.md` and `features/README.md`, `features/sign-in.md`, `features/board.md`, `features/application.md`, `features/resume.md`, `features/export.md`

Adapted from pstack `create-verification-skill` (MIT, `cursor/plugins@21a2ea88a5d73022a8f8079f6a710399e343113b`). Keep the attribution in the file.

- [ ] **Step 1:** The user creates a second Supabase project for checks only. It holds invented data. The user applies the migration to it.
- [ ] **Step 2:** `SKILL.md` has Launch, Doctor, Drive, Evidence, and Cleanup sections. Launch passes the URL and key of the check project as environment variables. Doctor stops if the app uses the production project. The user enters the password and the 6-digit code. Evidence goes outside the repository.
- [ ] **Step 3:** Each feature file says what the feature is, how a user reaches it, how to drive it, and what result proves it.
- [ ] **Step 4:** Follow the skill once from start to end, for every feature. Correct each step that fails. After approval, commit `docs: add browser verification skill`.

### Task 9: Security headers, deployment, and runbook

**Files:** Create `public/_headers`, `wrangler.jsonc`, `docs/runbook.md`; Modify `.github/workflows/pipeline_dso.yaml`, `README.md`; Test `src/headers.test.ts`

**Interfaces:**
- Consumes: `SUPABASE_URL`, artifact `web-dist`, output `artifact-sha256`, jobs `devsecops`, `database`, and `evals`.

- [ ] **Step 1: Write the failing test:** `public/_headers` has one CSP that contains `default-src 'none'`, `script-src 'self'`, `style-src 'self'`, `img-src 'self' data:` (for the TOTP QR code), `connect-src ${SUPABASE_URL}`, `base-uri 'none'`, `form-action 'self'`, and `frame-ancestors 'none'`. It does not contain `unsafe-inline`, `unsafe-eval`, or `*`. The file also sets `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`.
- [ ] **Step 2:** Run it. Expected: FAIL. Write `_headers`. `wrangler.jsonc` sets `name`, `compatibility_date`, and `assets.directory: ./dist`, with no Worker script. Run `npm test`. Expected: PASS.
- [ ] **Step 3: Add job `deploy`:**
  - `needs: [devsecops, database, evals]`, `if: github.event_name == 'push' && github.ref == 'refs/heads/main'`, `environment: production`, concurrency group `deploy-production` with `cancel-in-progress: false`, `timeout-minutes: 15`, `permissions: actions: read, contents: read`.
  - Steps: checkout, setup-node, `npm ci`, then `khairulrezz4/my-devsecops-project/.github/actions/verify-package` at the Task 1 SHA. It unpacks the page into `$RUNNER_TEMP/artifact`.
  - Migrate step: `npx supabase link --project-ref "$SUPABASE_PROJECT_ID"`, then `npx supabase db push --yes`. Only this step gets `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD`.
  - Publish step: `npx wrangler deploy --assets "$RUNNER_TEMP/artifact"`. Only this step gets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
- [ ] **Step 4: Write `docs/runbook.md`** with numbered steps for:
  1. Supabase: turn off "Allow new users to sign up", create the one user, set the site URL, and create an access token that is limited to this project.
  2. Cloudflare: create a token from "Edit Cloudflare Workers", limited to one account.
  3. GitHub: create environment `production`, limit it to `main`, add the owner as reviewer, and leave "prevent self-review" off, because there is one owner. The user enters the secrets in GitHub, never in chat.
  4. First sign-in: add the authenticator at once. Until then, a person with the password could add their own.
  5. A lost authenticator: delete the factor with `auth.admin.mfa.deleteFactor`, from a trusted PC, with the secret key in an environment variable.
  6. A paused project, a monthly export, and a rollback: revert the pull request for the page, and write a new migration for the database.
- [ ] **Step 5:** Run `actionlint` and `yamllint` if available, and `check_caller.py` again. Report each tool that did not run.
- [ ] **Step 6:** The user completes the human security review and runbook items 1 to 3. After approval, merge. Then the user approves the deployment.
- [ ] **Step 7: Check the live app** with invented data:
  - A sign-up request to Supabase Auth with the publishable key is refused.
  - A request for `applications` with only the publishable key returns no data.
  - The response has the CSP, and the browser console shows no CSP error on sign-in, QR code, board, or resume download.
  - Add, move, edit, search, export, and delete work in Chrome, Edge, and a phone browser, and with a keyboard only.
