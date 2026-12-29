# User requirements: job application tracker

Status: draft for review, 2026-12-29

## Problem

The user applies for many jobs and cannot keep track of each application.

## Goal

The user opens one screen and sees every application, its status, and the next
action.

## User

One person, in a web browser on any device. There are no other users in
version 1.

## Requirements

"Must" items are in version 1. "Should" items are in version 1 if they do not
delay a "Must" item.

| ID | The user can | Priority | Accepted when |
| --- | --- | --- | --- |
| UR-01 | Add an application with a company and a role | Must | The application is in the list after the user saves it. Only company and role are mandatory. |
| UR-02 | See all applications in one list or board | Must | Each list row shows company, role, status, date applied, and next action. |
| UR-03 | Set the status of an application | Must | The status is one of: Saved, Applied, Interview, Offer, Rejected, No reply. |
| UR-04 | See which applications need a follow-up | Must | An application with status Applied or Interview and no update for 14 days is at the top of the list, with a mark. |
| UR-05 | Keep the job link and a copy of the job description | Must | The user can read the description after the employer removes the posting. |
| UR-06 | Record which resume version was sent | Must | The application shows the resume file that the user attached. |
| UR-07 | Keep contacts and dated notes for an application | Must | The application shows its contacts, and its notes with the newest first. |
| UR-08 | Set a next action with a due date | Must | The list shows the action. An overdue action is at the top, with a mark. |
| UR-09 | Edit or delete an application | Must | The app asks for confirmation before it deletes. |
| UR-10 | Find an application by company, role, or status | Must | The list shows only the matching applications. |
| UR-11 | See when each status change occurred | Should | The application shows each status with its date. |
| UR-12 | Export all records to files | Must | One file opens in a spreadsheet program. One file holds every record. |
| UR-15 | Sign in before any data is visible | Must | A person who is not signed in sees only the sign-in page. No other person can create an account. |

An "update" in UR-04 is a status change or a new note.

## Privacy

Resumes, contacts, and notes are personal data.

- UR-13 (Must): Data is stored only in the user's Supabase project. Only the user
  can read it through the app. The app sends no data to other services.
- UR-14 (Must): Personal data never goes into the Git repository.

## Not in version 1

- Automatic job applications
- Job search
- Gmail or calendar sync
- AI resume writing
- Phone app from an app store, or more than one user

## Assumptions to confirm

These items are proposals. The user has not confirmed each one separately.

- The follow-up limit is 14 days.
- The six status names match how the user works.
- UR-08 to UR-15 add detail to the accepted proposal.
