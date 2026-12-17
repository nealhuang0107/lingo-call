-- lingo-call MVP schema & Row Level Security policies
-- Follows PLAN.md Section 3.5 & Section 4

create extension if not exists pgcrypto;

-- ============================================================
-- 1. Tables
-- ============================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) > 0),
  lang text not null default 'zh-TW' check (lang in ('zh-TW', 'en', 'vi')),
  friend_code text not null unique check (char_length(friend_code) = 8),
  created_at timestamptz not null default now()
);

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  check (from_id <> to_id)
);

create index if not exists idx_friend_requests_to_status
  on public.friend_requests (to_id, status);
create index if not exists idx_friend_requests_from_status
  on public.friend_requests (from_id, status);

create table if not exists public.friendships (
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);

create index if not exists idx_friendships_user_b
  on public.friendships (user_b);

create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create index if not exists idx_blocks_blocked_id
  on public.blocks (blocked_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  room_id text not null,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) <= 4000),
  lang text not null check (lang in ('zh-TW', 'en', 'vi', 'system')),
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_room_created
  on public.messages (room_id, created_at desc);
create index if not exists idx_messages_created_at
  on public.messages (created_at);

create table if not exists public.message_translations (
  message_id uuid not null references public.messages (id) on delete cascade,
  lang text not null check (lang in ('zh-TW', 'en', 'vi')),
  text text not null,
  primary key (message_id, lang)
);

-- ============================================================
-- 2. Helper Functions
-- ============================================================

create or replace function public.build_room_id(u1 uuid, u2 uuid)
returns text
language sql
immutable
as $$
  select case when u1::text < u2::text
    then u1::text || '__' || u2::text
    else u2::text || '__' || u1::text
  end;
$$;

create or replace function public.is_blocked_between(u1 uuid, u2 uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks b
    where (b.blocker_id = u1 and b.blocked_id = u2)
       or (b.blocker_id = u2 and b.blocked_id = u1)
  );
$$;

create or replace function public.are_friends(u1 uuid, u2 uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friendships f
    where f.user_a = least(u1, u2)
      and f.user_b = greatest(u1, u2)
  );
$$;

create or replace function public.can_access_room(p_room_id text, p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friendships f
    where public.build_room_id(f.user_a, f.user_b) = p_room_id
      and (f.user_a = p_uid or f.user_b = p_uid)
      and not public.is_blocked_between(f.user_a, f.user_b)
  );
$$;

-- Safe lookup of a user profile by exact 8-char friend code (prevents enumerating all users)
create or replace function public.lookup_profile_by_friend_code(p_code text)
returns table (
  id uuid,
  display_name text,
  lang text,
  friend_code text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.display_name, p.lang, p.friend_code, p.created_at
  from public.profiles p
  where upper(p.friend_code) = upper(trim(p_code))
    and not public.is_blocked_between(auth.uid(), p.id)
  limit 1;
$$;

-- Atomically accept a pending friend request and create the friendship
create or replace function public.accept_friend_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.friend_requests;
begin
  select * into v_req
  from public.friend_requests
  where id = p_request_id
    and to_id = auth.uid()
    and status = 'pending';

  if not found then
    raise exception 'Friend request not found or unauthorized';
  end if;

  if public.is_blocked_between(v_req.from_id, v_req.to_id) then
    raise exception 'Cannot accept request due to block';
  end if;

  update public.friend_requests
  set status = 'accepted'
  where id = p_request_id;

  insert into public.friendships (user_a, user_b)
  values (least(v_req.from_id, v_req.to_id), greatest(v_req.from_id, v_req.to_id))
  on conflict do nothing;
end;
$$;

-- Atomically block a user, remove friendship, and remove pending requests
create or replace function public.block_user(p_target_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or auth.uid() = p_target_id then
    raise exception 'Invalid target';
  end if;

  insert into public.blocks (blocker_id, blocked_id)
  values (auth.uid(), p_target_id)
  on conflict do nothing;

  delete from public.friendships
  where user_a = least(auth.uid(), p_target_id)
    and user_b = greatest(auth.uid(), p_target_id);

  delete from public.friend_requests
  where (from_id = auth.uid() and to_id = p_target_id)
     or (from_id = p_target_id and to_id = auth.uid());
end;
$$;

-- Delete all messages sent by the current user
create or replace function public.delete_my_messages()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.messages where sender_id = auth.uid();
$$;

-- Delete current user's profile and associated app data
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  delete from public.messages where sender_id = auth.uid();
  delete from public.profiles where id = auth.uid();
end;
$$;

-- Delete expired messages older than retention_days (can be scheduled with pg_cron)
create or replace function public.cleanup_expired_messages(retention_days integer default 7)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer;
begin
  if retention_days < 1 then
    raise exception 'retention_days must be >= 1';
  end if;

  delete from public.messages
  where created_at < now() - make_interval(days => retention_days);

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

-- ============================================================
-- 3. Row Level Security (RLS)
-- ============================================================

alter table public.profiles enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
alter table public.messages enable row level security;
alter table public.message_translations enable row level security;

-- profiles: read own profile, friends' profiles, pending request counterparties, or users I blocked
create policy "profiles_select_visible"
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or public.are_friends(auth.uid(), id)
    or exists (
      select 1 from public.friend_requests fr
      where (fr.from_id = auth.uid() and fr.to_id = profiles.id)
         or (fr.to_id = auth.uid() and fr.from_id = profiles.id)
    )
    or exists (
      select 1 from public.blocks b
      where b.blocker_id = auth.uid() and b.blocked_id = profiles.id
    )
  );

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "profiles_delete_own"
  on public.profiles for delete
  to authenticated
  using (id = auth.uid());

-- friend_requests
create policy "friend_requests_select_participant"
  on public.friend_requests for select
  to authenticated
  using (from_id = auth.uid() or to_id = auth.uid());

create policy "friend_requests_insert_sender"
  on public.friend_requests for insert
  to authenticated
  with check (
    from_id = auth.uid()
    and from_id <> to_id
    and status = 'pending'
    and not public.is_blocked_between(from_id, to_id)
    and not public.are_friends(from_id, to_id)
  );

create policy "friend_requests_update_recipient"
  on public.friend_requests for update
  to authenticated
  using (to_id = auth.uid())
  with check (to_id = auth.uid() and status in ('accepted', 'declined'));

create policy "friend_requests_delete_participant"
  on public.friend_requests for delete
  to authenticated
  using (from_id = auth.uid() or to_id = auth.uid());

-- friendships
create policy "friendships_select_member"
  on public.friendships for select
  to authenticated
  using (user_a = auth.uid() or user_b = auth.uid());

create policy "friendships_delete_member"
  on public.friendships for delete
  to authenticated
  using (user_a = auth.uid() or user_b = auth.uid());

-- blocks
create policy "blocks_select_own"
  on public.blocks for select
  to authenticated
  using (blocker_id = auth.uid());

create policy "blocks_insert_own"
  on public.blocks for insert
  to authenticated
  with check (blocker_id = auth.uid() and blocker_id <> blocked_id);

create policy "blocks_delete_own"
  on public.blocks for delete
  to authenticated
  using (blocker_id = auth.uid());

-- messages: only mutual non-blocked friends of room_id can read/write; sender can delete own
create policy "messages_select_room_member"
  on public.messages for select
  to authenticated
  using (public.can_access_room(room_id, auth.uid()));

create policy "messages_insert_room_member"
  on public.messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and public.can_access_room(room_id, auth.uid())
  );

create policy "messages_delete_own"
  on public.messages for delete
  to authenticated
  using (sender_id = auth.uid());

-- message_translations: only participants of the message's room can read/insert
create policy "message_translations_select_room_member"
  on public.message_translations for select
  to authenticated
  using (
    exists (
      select 1 from public.messages m
      where m.id = message_translations.message_id
        and public.can_access_room(m.room_id, auth.uid())
    )
  );

create policy "message_translations_insert_room_member"
  on public.message_translations for insert
  to authenticated
  with check (
    exists (
      select 1 from public.messages m
      where m.id = message_translations.message_id
        and public.can_access_room(m.room_id, auth.uid())
    )
  );

-- ============================================================
-- 4. Realtime publication
-- ============================================================

do $$
begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.friend_requests;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.friendships;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.blocks;
exception when duplicate_object then null;
end $$;
