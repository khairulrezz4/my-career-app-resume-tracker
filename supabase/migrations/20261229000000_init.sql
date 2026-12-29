-- The unique (id, user_id) keys let child rows prove that they belong to the same user.
create table public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null check (btrim(label) <> ''),
  file_name text not null check (btrim(file_name) <> ''),
  storage_path text not null unique,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  company text not null check (btrim(company) <> ''),
  role text not null check (btrim(role) <> ''),
  status text not null default 'Saved'
    check (status in ('Saved', 'Applied', 'Interview', 'Offer', 'Rejected', 'No reply')),
  date_applied date,
  job_link text check (job_link ~* '^https?://'),
  job_description text not null default '',
  next_action text not null default '',
  next_action_due date,
  resume_id uuid,
  last_update timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (resume_id, user_id) references public.resumes (id, user_id)
);

create table public.status_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  application_id uuid not null,
  status text not null,
  changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (application_id, user_id) references public.applications (id, user_id) on delete cascade
);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  application_id uuid not null,
  text text not null check (btrim(text) <> ''),
  created_at timestamptz not null default now(),
  foreign key (application_id, user_id) references public.applications (id, user_id) on delete cascade
);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  application_id uuid not null,
  name text not null check (btrim(name) <> ''),
  email text not null default '',
  phone text not null default '',
  job_title text not null default '',
  created_at timestamptz not null default now(),
  foreign key (application_id, user_id) references public.applications (id, user_id) on delete cascade
);

create index on public.applications (user_id);
create index on public.applications (resume_id);
create index on public.status_history (application_id);
create index on public.notes (application_id);
create index on public.contacts (application_id);

-- Access: the owner only, and only with a second factor.
do $$
declare
  t text;
begin
  foreach t in array array['applications', 'status_history', 'notes', 'contacts', 'resumes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format(
      'create policy own_rows on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy require_mfa on public.%I as restrictive for all to authenticated
         using ((select auth.jwt() ->> ''aal'') = ''aal2'') with check ((select auth.jwt() ->> ''aal'') = ''aal2'')', t);
  end loop;
end
$$;
grant select, insert, update, delete
  on public.applications, public.notes, public.contacts, public.resumes to authenticated;
grant select on public.status_history to authenticated;

create function public.set_last_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.last_update := now();
  return new;
end
$$;
create trigger set_last_update before update on public.applications
  for each row when (old.status is distinct from new.status) execute function public.set_last_update();

-- Security definer: users have no permission to write history themselves.
create function public.add_status_history() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.status_history (user_id, application_id, status)
  values (new.user_id, new.id, new.status);
  return null;
end
$$;
create trigger add_first_status after insert on public.applications
  for each row execute function public.add_status_history();
create trigger add_changed_status after update on public.applications
  for each row when (old.status is distinct from new.status) execute function public.add_status_history();

create function public.touch_application() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.applications set last_update = now() where id = new.application_id;
  return null;
end
$$;
create trigger touch_application after insert on public.notes
  for each row execute function public.touch_application();

revoke execute on function public.set_last_update(), public.add_status_history(), public.touch_application()
  from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resumes', 'resumes', false, 5242880,
  array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
);

create policy resumes_own_folder on storage.objects for all to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy resumes_require_mfa on storage.objects as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2')
  with check ((select auth.jwt() ->> 'aal') = 'aal2');
