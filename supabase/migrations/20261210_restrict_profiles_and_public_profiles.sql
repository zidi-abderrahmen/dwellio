-- Restrict profiles SELECT to own row; introduce public_profiles for public owner info
alter table public.profiles enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid());

-- Keep profiles_update as-is (recreate for idempotency)
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Public owner info table (only non-sensitive fields)
create table if not exists public.public_profiles (
  id uuid primary key references public.profiles(id) on delete cascade,
  full_name text,
  avatar_url text
);
alter table public.public_profiles enable row level security;

-- Allow authenticated to read public profile info
grant select on public.public_profiles to authenticated;

drop policy if exists public_profiles_select on public.public_profiles;
create policy public_profiles_select on public.public_profiles for select to authenticated
  using (true);

-- No client INSERT/UPDATE/DELETE policies (managed by triggers)

-- Extend handle_new_user to populate public_profiles
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''));
  insert into public.public_profiles (id, full_name, avatar_url)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), null)
  on conflict (id) do nothing;
  return new;
end; $$;

-- Sync public_profiles on profile update
create or replace function public.sync_public_profiles()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.full_name is distinct from old.full_name or new.avatar_url is distinct from old.avatar_url then
    insert into public.public_profiles (id, full_name, avatar_url)
    values (new.id, new.full_name, new.avatar_url)
    on conflict (id) do update set full_name = excluded.full_name, avatar_url = excluded.avatar_url;
  end if;
  return new;
end; $$;

drop trigger if exists profiles_sync_public on public.profiles;
create trigger profiles_sync_public after update on public.profiles
  for each row execute function public.sync_public_profiles();

-- One-time backfill
insert into public.public_profiles (id, full_name, avatar_url)
select id, full_name, avatar_url from public.profiles
on conflict (id) do update set full_name = excluded.full_name, avatar_url = excluded.avatar_url;
