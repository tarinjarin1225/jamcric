-- Admin access is stored on the profile row and checked only from the
-- authenticated database session. No service role key is needed by the app.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade
);

alter table public.profiles
  add column if not exists is_admin boolean not null default false,
  add column if not exists is_active boolean not null default true,
  add column if not exists subscription_expires_at timestamptz,
  add column if not exists plan_name text default 'trial',
  add column if not exists created_at timestamptz default now(),
  add column if not exists email text,
  add column if not exists full_name text,
  add column if not exists role text default 'Player';

create or replace function public.is_jamcric_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_admin = true
  );
$$;

revoke all on function public.is_jamcric_admin() from public;
grant execute on function public.is_jamcric_admin() to authenticated;

alter table public.profiles enable row level security;
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'profiles'
  loop execute format('drop policy if exists %I on public.profiles', p.policyname); end loop;
end
$$;

create policy jamcric_profiles_read_self_or_admin on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_jamcric_admin());
create policy jamcric_profiles_update_admin on public.profiles
  for update to authenticated using (public.is_jamcric_admin())
  with check (public.is_jamcric_admin());

-- Existing owner policies remain unchanged. This adds admin visibility to
-- match metadata (and therefore aggregate monitoring) for authenticated admins.
drop policy if exists jamcric_admin_matches_read on public.matches;
create policy jamcric_admin_matches_read on public.matches
  for select to authenticated using (public.is_jamcric_admin());

-- Keep the profile email in sync for admin account management without exposing
-- auth.users to the browser. Existing profile provisioning is left untouched.
create or replace function public.jamcric_sync_profile_email()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists jamcric_auth_user_email_sync on auth.users;
create trigger jamcric_auth_user_email_sync
  after insert or update of email on auth.users
  for each row execute function public.jamcric_sync_profile_email();

update public.profiles p set email = u.email
from auth.users u where u.id = p.id and p.email is distinct from u.email;

grant select, update on public.profiles to authenticated;
