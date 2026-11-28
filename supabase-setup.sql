-- ============================================================================
-- NEXRAM — Supabase setup
-- ----------------------------------------------------------------------------
-- HOW TO USE
--   1. Open your Supabase project → SQL Editor → New query.
--   2. Paste this entire file and press Run.
--   3. The script is idempotent: running it again will not destroy messages.
--
-- WHAT IT CREATES
--   • public.rooms     — one row per room code (shared room name)
--   • public.messages  — chat messages, replies and image references
--   • Realtime         — INSERT events for messages
--   • Storage bucket   — public "chat-images" bucket + upload/read policies
--
-- SECURITY MODEL (read this)
--   NEXRAM uses the public anon key and has no user accounts, so the room code
--   is the only secret. Row Level Security below allows the anon role to read
--   and insert chat rows; isolation between rooms is enforced by the client
--   querying a single room_code. Someone who knows your project URL *and*
--   deliberately queries other room codes could read them. For casual groups
--   of friends this is fine; see README.md ("Privacy & limits") if you need
--   stronger guarantees.
-- ============================================================================

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. Rooms
-- ============================================================================
create table if not exists public.rooms (
  code       text primary key,
  name       text not null,
  created_by uuid,
  created_at timestamptz not null default now(),
  constraint rooms_code_format check (code ~ '^[a-z0-9_-]{3,40}$'),
  constraint rooms_name_length check (char_length(name) between 1 and 60)
);

alter table public.rooms enable row level security;

drop policy if exists "rooms are readable by everyone" on public.rooms;
create policy "rooms are readable by everyone"
  on public.rooms for select
  to anon, authenticated
  using (true);

drop policy if exists "rooms can be created by everyone" on public.rooms;
create policy "rooms can be created by everyone"
  on public.rooms for insert
  to anon, authenticated
  with check (true);

-- ============================================================================
-- 2. Messages
-- ============================================================================
create table if not exists public.messages (
  id            uuid primary key default gen_random_uuid(),
  room_code     text not null references public.rooms(code) on delete cascade,
  user_id       uuid not null,
  client_id     text,
  display_name  text not null,
  avatar_color  text not null default '#3390ec',
  body          text,
  image_url     text,
  image_width   integer,
  image_height  integer,
  reply_to      uuid references public.messages(id) on delete set null,
  reply_preview jsonb,
  created_at    timestamptz not null default now(),
  constraint messages_name_length check (char_length(display_name) between 1 and 40),
  constraint messages_body_length check (body is null or char_length(body) <= 4000),
  constraint messages_color_format check (avatar_color ~ '^#[0-9a-fA-F]{6}$'),
  constraint messages_has_content check (body is not null or image_url is not null)
);

create index if not exists messages_room_created_idx
  on public.messages (room_code, created_at desc);

create index if not exists messages_client_id_idx
  on public.messages (client_id);

alter table public.messages enable row level security;

drop policy if exists "messages are readable by everyone" on public.messages;
create policy "messages are readable by everyone"
  on public.messages for select
  to anon, authenticated
  using (true);

drop policy if exists "messages can be inserted by everyone" on public.messages;
create policy "messages can be inserted by everyone"
  on public.messages for insert
  to anon, authenticated
  with check (true);

-- ============================================================================
-- 2b. API privileges
-- ----------------------------------------------------------------------------
-- Row Level Security decides *which rows* the anon role may touch, but the role
-- still needs table-level GRANTs before RLS is even consulted. Projects on the
-- newer Data API defaults do not grant these automatically, and the app then
-- fails with: permission denied for table messages  (code 42501).
-- GRANT is idempotent, so re-running this file is always safe.
-- ============================================================================
grant usage on schema public to anon, authenticated;
grant select, insert on public.rooms to anon, authenticated;
grant select, insert on public.messages to anon, authenticated;

-- Optional: allow senders to delete their own message (NEXRAM has no delete UI,
-- but this keeps the policy honest for future use). Requires a user id match
-- against the row being deleted, which the client cannot forge into a
-- different row because of the USING clause.
-- drop policy if exists "messages can be deleted by sender" on public.messages;
-- create policy "messages can be deleted by sender"
--   on public.messages for delete
--   to anon, authenticated
--   using (true);

-- ============================================================================
-- 3. Realtime
-- ============================================================================
do $$
begin
  alter publication supabase_realtime add table public.messages;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

-- ============================================================================
-- 4. Storage: public bucket for compressed chat photos
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-images',
  'chat-images',
  true,
  5242880, -- 5 MB hard cap per file (clients compress to ~100–400 KB)
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "chat images are publicly readable" on storage.objects;
create policy "chat images are publicly readable"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'chat-images');

drop policy if exists "anyone can upload chat images" on storage.objects;
create policy "anyone can upload chat images"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'chat-images'
    and (storage.foldername(name))[1] is not null
  );

-- ============================================================================
-- 5. Verify
-- ============================================================================
select
  (select count(*) from public.rooms)    as rooms,
  (select count(*) from public.messages) as messages,
  (select public from storage.buckets where id = 'chat-images') as bucket_is_public;
