begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- User A is ...a, user B is ...b. Application, resume, and contact IDs use the same last letter.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');
insert into public.resumes (id, user_id, label, file_name, storage_path) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'A', 'a.pdf', 'a'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'B', 'b.pdf', 'b');
insert into public.applications (id, user_id, company, role) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Acme', 'Dev'),
  ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Globex', 'Dev');
insert into public.notes (user_id, application_id, text) values
  ('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'note A');
insert into public.contacts (user_id, application_id, name) values
  ('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'contact A');
insert into storage.objects (bucket_id, name) values
  ('resumes', '00000000-0000-0000-0000-00000000000a/a.pdf');

create temp table app_tables (name text);
insert into app_tables values ('applications'), ('status_history'), ('notes'), ('contacts'), ('resumes');
grant select on app_tables to anon, authenticated;

select is(
  (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity),
  0::bigint, 'every public table has row-level security');
select set_eq(
  $$select relname::text from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')$$,
  $$select name from app_tables$$, 'these tests cover every public table');
select results_eq(
  $$select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'resumes'$$,
  $$values (false, 5242880::bigint, array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])$$,
  'the resume bucket is private and limited');

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok(format('select * from public.%I', name), '42501', null, 'anon cannot read ' || name) from app_tables;
select throws_ok(format('insert into public.%I default values', name), '42501', null, 'anon cannot insert ' || name) from app_tables;
select throws_ok(format('update public.%I set created_at = now()', name), '42501', null, 'anon cannot update ' || name) from app_tables;
select throws_ok(format('delete from public.%I', name), '42501', null, 'anon cannot delete ' || name) from app_tables;
select is_empty($$select 1 from storage.objects where bucket_id = 'resumes'$$, 'anon cannot see resume files');

set local role authenticated;
set local request.jwt.claims = '{"role": "authenticated", "sub": "00000000-0000-0000-0000-00000000000a", "aal": "aal1"}';
select is_empty(format('select 1 from public.%I', name), 'no second factor: cannot read ' || name) from app_tables;
select throws_ok($$insert into public.applications (company, role) values ('X', 'Y')$$, '42501', null, 'no second factor: cannot insert');
select is_empty($$update public.applications set role = 'X' returning 1$$, 'no second factor: cannot update');
select is_empty($$delete from public.applications returning 1$$, 'no second factor: cannot delete');
select is_empty($$select 1 from storage.objects where bucket_id = 'resumes'$$, 'no second factor: cannot see resume files');

set local request.jwt.claims = '{"role": "authenticated", "sub": "00000000-0000-0000-0000-00000000000b", "aal": "aal2"}';
select is_empty(
  format($$select 1 from public.%I where user_id = '00000000-0000-0000-0000-00000000000a'$$, name),
  'another user cannot read ' || name) from app_tables;
select is_empty($$update public.applications set role = 'X' where id = '20000000-0000-0000-0000-00000000000a' returning 1$$, 'another user cannot update');
select is_empty($$delete from public.applications where id = '20000000-0000-0000-0000-00000000000a' returning 1$$, 'another user cannot delete');
select is_empty($$select 1 from storage.objects where bucket_id = 'resumes'$$, 'another user cannot see resume files');

set local request.jwt.claims = '{"role": "authenticated", "sub": "00000000-0000-0000-0000-00000000000a", "aal": "aal2"}';
select isnt_empty(format('select 1 from public.%I', name), 'owner can read ' || name) from app_tables;
select isnt_empty($$select 1 from storage.objects where bucket_id = 'resumes'$$, 'owner can see resume files');
select lives_ok($$insert into public.applications (company, role, resume_id) values ('New', 'Dev', '10000000-0000-0000-0000-00000000000a')$$, 'owner can insert');
select throws_ok(
  $$insert into public.applications (user_id, company, role) values ('00000000-0000-0000-0000-00000000000b', 'X', 'Y')$$,
  '42501', null, 'cannot insert a row for another user');
select throws_ok(
  $$update public.applications set user_id = '00000000-0000-0000-0000-00000000000b' where company = 'New'$$,
  '42501', null, 'cannot give a row to another user');
select throws_ok(
  $$insert into public.applications (company, role, resume_id) values ('X', 'Y', '10000000-0000-0000-0000-00000000000b')$$,
  '23503', null, 'cannot use the resume of another user');
select throws_ok(
  $$insert into public.notes (application_id, text) values ('20000000-0000-0000-0000-00000000000b', 'x')$$,
  '23503', null, 'cannot add a note to the application of another user');
select throws_ok(
  $$insert into public.contacts (application_id, name) values ('20000000-0000-0000-0000-00000000000b', 'x')$$,
  '23503', null, 'cannot add a contact to the application of another user');
select throws_ok(
  $$insert into public.status_history (application_id, status) values ('20000000-0000-0000-0000-00000000000a', 'Offer')$$,
  '42501', null, 'cannot insert history');
select throws_ok($$update public.status_history set status = 'Offer'$$, '42501', null, 'cannot update history');
select throws_ok($$delete from public.status_history$$, '42501', null, 'cannot delete history');
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('resumes', '00000000-0000-0000-0000-00000000000a/new.pdf')$$,
  'owner can add a file to their folder');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('resumes', '00000000-0000-0000-0000-00000000000b/x.pdf')$$,
  '42501', null, 'cannot add a file to the folder of another user');

reset role;
select * from finish();
rollback;
