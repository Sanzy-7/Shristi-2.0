-- Shristi 2.0 database schema. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'Community member',
  role text not null default 'member' check (role in ('member','helper')),
  area text,
  bio text,
  created_at timestamptz not null default now()
);

create table if not exists public.help_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 90),
  description text not null check (char_length(description) between 3 and 1200),
  category text not null,
  area text,
  status text not null default 'open' check (status in ('open','in_progress','completed','cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.help_requests(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.help_requests enable row level security;
alter table public.messages enable row level security;

drop policy if exists "Profiles are publicly viewable" on public.profiles;
create policy "Profiles are publicly viewable" on public.profiles for select using (true);
drop policy if exists "Users create own profile" on public.profiles;
create policy "Users create own profile" on public.profiles for insert with check (auth.uid() = id);
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Open requests are viewable" on public.help_requests;
create policy "Open requests are viewable" on public.help_requests for select using (status = 'open' or auth.uid() = user_id);
drop policy if exists "Signed-in users create requests" on public.help_requests;
create policy "Signed-in users create requests" on public.help_requests for insert with check (auth.uid() = user_id);
drop policy if exists "Owners update requests" on public.help_requests;
create policy "Owners update requests" on public.help_requests for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Owners delete requests" on public.help_requests;
create policy "Owners delete requests" on public.help_requests for delete using (auth.uid() = user_id);

drop policy if exists "Participants view request messages" on public.messages;
create policy "Signed-in users view messages on open requests" on public.messages for select using (
  auth.uid() is not null and exists (
    select 1 from public.help_requests r where r.id = request_id and (r.status = 'open' or r.user_id = auth.uid())
  )
);
drop policy if exists "Signed-in users send messages" on public.messages;
create policy "Signed-in users send messages" on public.messages for insert with check (
  auth.uid() = sender_id and exists (select 1 from public.help_requests r where r.id = request_id and r.status = 'open')
);

-- Enable Realtime for live request and message updates.
alter publication supabase_realtime add table public.help_requests;
alter publication supabase_realtime add table public.profiles;
alter publication supabase_realtime add table public.messages;

-- Create profiles automatically after signup. Metadata role is constrained to safe values.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name','Community member'),
    case when new.raw_user_meta_data->>'role' = 'helper' then 'helper' else 'member' end
  ) on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();
