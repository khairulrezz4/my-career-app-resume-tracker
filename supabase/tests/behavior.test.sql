begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@example.com');

set local role authenticated;
set local request.jwt.claims = '{"role": "authenticated", "sub": "00000000-0000-0000-0000-00000000000a", "aal": "aal2"}';

select throws_ok($$insert into public.applications (company, role) values ('  ', 'Dev')$$, '23514', null, 'a blank company is refused');
select throws_ok($$insert into public.applications (company, role) values ('Acme', '')$$, '23514', null, 'an empty role is refused');
select throws_ok($$insert into public.applications (company, role, status) values ('Acme', 'Dev', 'Hired')$$, '23514', null, 'an unknown status is refused');
select throws_ok($$insert into public.applications (company, role, job_link) values ('Acme', 'Dev', 'javascript:alert(1)')$$, '23514', null, 'an unsafe link is refused');
select lives_ok($$insert into public.applications (company, role, status) select 'Acme', 'Dev', unnest(array['Saved', 'Applied', 'Interview', 'Offer', 'Rejected', 'No reply'])$$, 'the six statuses are accepted');

insert into public.resumes (id, label, file_name, storage_path) values ('10000000-0000-0000-0000-00000000000a', 'CV', 'cv.pdf', 'cv');
insert into public.applications (id, company, role, job_link, resume_id, last_update) values
  ('20000000-0000-0000-0000-00000000000a', 'Acme', 'Dev', 'https://a.example', '10000000-0000-0000-0000-00000000000a', '2026-01-01');
select results_eq(
  $$select status from public.status_history where application_id = '20000000-0000-0000-0000-00000000000a'$$,
  array['Saved'], 'a new application has one history row');

update public.applications set role = 'Lead' where id = '20000000-0000-0000-0000-00000000000a';
select results_eq(
  $$select (select count(*) from public.status_history h where h.application_id = a.id), last_update = '2026-01-01' from public.applications a where id = '20000000-0000-0000-0000-00000000000a'$$,
  $$values (1::bigint, true)$$, 'a role change adds no history and keeps the last update');

update public.applications set status = 'Applied' where id = '20000000-0000-0000-0000-00000000000a';
select results_eq(
  $$select (select count(*) from public.status_history h where h.application_id = a.id and h.status = 'Applied'), last_update = now() from public.applications a where id = '20000000-0000-0000-0000-00000000000a'$$,
  $$values (1::bigint, true)$$, 'a status change adds history and sets the last update');

update public.applications set last_update = '2026-01-01' where id = '20000000-0000-0000-0000-00000000000a';
insert into public.notes (application_id, text) values ('20000000-0000-0000-0000-00000000000a', 'Called');
select ok((select last_update = now() from public.applications where id = '20000000-0000-0000-0000-00000000000a'), 'a new note sets the last update');

insert into public.contacts (application_id, name) values ('20000000-0000-0000-0000-00000000000a', 'Sam');
select throws_ok($$delete from public.resumes$$, '23503', null, 'a resume in use cannot be deleted');
select lives_ok($$delete from public.applications where id = '20000000-0000-0000-0000-00000000000a'$$, 'the owner can delete an application');
select is_empty(
  $$select 1 from public.status_history where application_id = '20000000-0000-0000-0000-00000000000a'
    union all select 1 from public.notes union all select 1 from public.contacts$$,
  'history, notes, and contacts are deleted with it');
select isnt_empty($$select 1 from public.resumes$$, 'the resume stays');
select lives_ok($$delete from public.resumes$$, 'an unused resume can be deleted');

reset role;
select * from finish();
rollback;
