# Software requirements and design: job application tracker

Status: stack approved, 2026-12-29. This document implements
[user-requirements.md](user-requirements.md).

## Architecture

```
Browser ── page files ──> Cloudflare (static files only, no data)
   │
   └── sign-in, data ───> Supabase
                            ├─ Auth      one account, password + 2nd factor
                            ├─ Postgres  records, row-level security
                            └─ Storage   private bucket for resumes
```

The browser speaks directly to Supabase. There is no application server. The
database rules protect the data, because anyone can download the page files.

## Approaches

| Approach | Trade-off | Decision |
| --- | --- | --- |
| Supabase | Database, files, and sign-in in one free service. A project pauses after low activity for 7 days. The Free plan has no automatic backups. | Chosen by the user |
| Cloudflare Workers + D1 | Sign-in in front of the app and 7-day restore. File storage is a separate product. | Not chosen |
| Local app with SQLite | Data stays on the PC. No access from other devices. | Not chosen |

Supabase does not serve HTML on its default domain, so the page files need a
host. The user approved Cloudflare static assets: requests are free and
unlimited, and it can set security headers.

## Technology

| Part | Choice | Reason |
| --- | --- | --- |
| Frontend | TypeScript, React, Vite | The board, list, and forms must show the same data. |
| Backend | Supabase, with rules and triggers in SQL | There is no server to run or protect. |
| Database | Supabase Postgres | It is in the free plan. |
| Runtime dependencies | `react`, `react-dom`, `@supabase/supabase-js` | The board uses the browser's own drag and drop. |
| Checks | Biome, Vitest, Testing Library, jsdom | They cover lint, accessibility rules, and tests. |
| Database tests | pgTAP through the Supabase CLI | It needs a container runtime, so it runs in GitHub Actions. |
| Deployment tools | Supabase CLI, Wrangler | They are development dependencies, pinned by the lockfile. |

Pin every version and commit the lockfile.

## Pipeline

```
Pull request or push
  ├─ devsecops   central workflow: build, tests, secret, code, dependency scans
  ├─ database    start Supabase, apply migrations, run pgTAP and database evals
  └─ evals       put known defects in the app code; the tests must catch each one
        │
        ▼  push to main only, all jobs passed
     deploy      owner approves ─> migrate database ─> publish page
```

- `devsecops` calls `DEVSECOPS_WORKFLOW_MAIN.yml` from
  `khairulrezz4/my-devsecops-project`, pinned to a full commit SHA.
- The deployment job of the central workflow passes no secrets to its script.
  Supabase and Cloudflare need tokens, so `deploy` is a job in this repository.
- Deployment secrets stay in the `production` environment. Only branch `main`
  can use it, and the owner must approve each run.
- The repository is public. It holds code and access rules, never personal data.

## Data

Every table has `id`, `user_id`, and `created_at`.

| Table | Fields |
| --- | --- |
| `applications` | company, role, status, date applied, job link, job description, next action, next action due date, resume, last update |
| `status_history` | application, status, changed at |
| `notes` | application, text |
| `contacts` | application, name, email, phone, job title |
| `resumes` | label, original file name, storage path |

- One resume can belong to many applications.
- When the user deletes an application, the database also deletes its history,
  notes, and contacts. The resume stays.
- The app does not delete a resume that an application uses.

## Functional requirements

| ID | The software shall | From |
| --- | --- | --- |
| SR-01 | Save an application when company and role are not empty. The default status is Saved. | UR-01 |
| SR-02 | Show the list in this order: overdue actions, then applications that need a follow-up, then the others by newest update. | UR-02, UR-04, UR-08 |
| SR-03 | Permit only the six statuses. The database enforces this rule. | UR-03 |
| SR-04 | Mark an application for follow-up when its status is Applied or Interview and its last update is 14 or more days ago. | UR-04 |
| SR-05 | Write the status history and the last update in the database when a status changes. A new note also sets the last update. | UR-04, UR-11 |
| SR-06 | Mark an action as overdue when its due date is before today in the browser's time zone. | UR-08 |
| SR-07 | Store the job description as plain text that the user pastes. | UR-05 |
| SR-08 | Accept PDF and DOCX resumes up to 5 MB. The bucket enforces both limits. | UR-06 |
| SR-09 | Add, edit, and delete contacts and notes. Show the newest note first. | UR-07 |
| SR-10 | Edit an application. Ask for confirmation before a delete. | UR-09 |
| SR-11 | Filter the list by status and by text in company or role. | UR-10 |
| SR-12 | Export a CSV file of applications and a JSON file of all records. The export does not include resume files. | UR-12 |
| SR-14 | Show the applications as a list or as a board with one column for each status. The user moves a card with drag and drop or with a status menu on the card. | UR-02, UR-03 |
| SR-13 | Show a clear message when a save fails, and keep the text that the user typed. | UR-01 |

## Security requirements

| ID | The software shall | From |
| --- | --- | --- |
| SEC-01 | Turn on row-level security for every table. Give access only to a signed-in user, and only to that user's rows. Remove all access for `anon`. | UR-13, UR-15 |
| SEC-02 | Check that a linked application or resume belongs to the same user. | UR-13 |
| SEC-03 | Require a second factor (TOTP). Restrictive database and storage policies require `aal2`. | UR-15 |
| SEC-04 | Have new sign-ups turned off. The owner creates the one account in the Supabase dashboard. | UR-15 |
| SEC-05 | Keep resumes in a private bucket, in a folder for each user. Download links expire after 60 seconds. | UR-13 |
| SEC-06 | Use only the publishable key in the page. The secret key and database password never go into the page, the repository, or logs. | UR-14 |
| SEC-07 | Show stored text as text, never as HTML. Accept only `http` and `https` job links. | UR-13 |
| SEC-08 | Send a Content-Security-Policy that permits only the page's own files and the Supabase project. Do not permit other sites to frame the page. | UR-13 |
| SEC-09 | Protect CSV cells that start with `=`, `+`, `-`, or `@`, so that a spreadsheet does not run them as formulas. | UR-12 |

## Other requirements

| ID | Requirement |
| --- | --- |
| NFR-01 | The app stays in the free plans: 500 MB database, 1 GB files. |
| NFR-02 | The app works in current Chrome, Edge, and phone browsers. |
| NFR-03 | Every action works with a keyboard, and every field has a label. |
| NFR-04 | All database changes are migration files in the repository. |
| NFR-06 | Security evals put known defects into the code. A pull request fails if the tests do not catch each one. |
| NFR-05 | Database tests prove that `anon`, a second user, and a session without the second factor cannot read or write data. |

## Risks

| Risk | Response |
| --- | --- |
| The project pauses after low activity for 7 days | Supabase sends an email first. The user can restore a paused project for up to 1 year. |
| No automatic backups on the Free plan | The user exports regularly (SR-12) and keeps the original resume files. |
| A mistake in an access rule exposes data | NFR-05 tests, and human security review before deployment. |

## Verified facts

- TOTP is free and on by default in all Supabase projects.
- The Supabase admin API can delete a lost second factor.
- On GitHub Free, environment reviewers and environment secrets need a public
  repository. Standard runners are free for public repositories.

## Verify during the build

- A branch ruleset works on this public repository. The GitHub documents do not
  say this clearly for a personal Free account.

## Left to the builder

Visual style, file structure, field lengths, and message text.
