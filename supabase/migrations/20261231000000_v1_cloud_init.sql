-- Content Creator Manager v1.0 — fondasi cloud (Supabase Postgres)
-- Semua data pengguna dilindungi RLS per auth.uid().
-- Token OAuth platform tidak dapat diakses client; hanya service role/Edge Function.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- helpers

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------- tables

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  view text not null default 'focus' check (view in ('focus', 'galeri', 'tabel', 'papan')),
  sfx boolean not null default false,
  motion boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.contents (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 120),
  title text not null check (char_length(btrim(title)) between 1 and 140),
  platform text not null check (platform in ('YouTube', 'TikTok', 'Instagram', 'Blog', 'Podcast', 'Lainnya')),
  format text not null check (format in ('Video Pendek', 'Long-form', 'Carousel', 'Artikel', 'Thread', 'Live')),
  status text not null check (status in ('idea', 'scripting', 'production', 'ready', 'published')),
  target_date date,
  hook text not null default '' check (char_length(hook) <= 200),
  audience text not null default '',
  notes text not null default '',
  checklist jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array'),
  created_at timestamptz not null,
  archived_at timestamptz,
  evaluation text not null default '' check (char_length(evaluation) <= 1000),
  revenue bigint not null default 0 check (revenue >= 0 and revenue <= 1000000000000),
  revenue_note text not null default '' check (char_length(revenue_note) <= 200),
  post_url text check (post_url is null or (char_length(post_url) <= 500 and post_url ~* '^https?://')),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  constraint contents_status_target_date_chk check (status not in ('ready', 'published') or target_date is not null),
  constraint contents_archive_status_chk check (archived_at is null or status = 'published')
);

create table if not exists public.metric_snapshots (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 120),
  content_id text not null,
  date date not null,
  views bigint not null default 0 check (views >= 0 and views <= 1000000000),
  likes bigint not null default 0 check (likes >= 0 and likes <= 1000000000),
  comments bigint not null default 0 check (comments >= 0 and comments <= 1000000000),
  source text not null default 'manual' check (source in ('manual', 'import', 'auto')),
  fetched_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, id),
  constraint metric_snapshots_content_fk foreign key (user_id, content_id)
    references public.contents (user_id, id) on delete cascade,
  constraint metric_snapshots_one_per_date unique (user_id, content_id, date)
);

-- Token OAuth disimpan terenkripsi (AES-GCM oleh Edge Function) di tabel
-- server-only. RLS aktif tanpa policy = tidak ada akses anon/authenticated.
create table if not exists public.platform_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('youtube', 'instagram', 'tiktok')),
  platform_user_id text,
  platform_username text,
  access_token text not null,
  refresh_token text,
  token_type text,
  scopes text[] not null default '{}',
  expires_at timestamptz,
  status text not null default 'active' check (status in ('active', 'expired', 'error')),
  last_sync_at timestamptz,
  last_sync_status text,
  last_sync_message text,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, platform)
);

-- State OAuth sekali pakai (CSRF + PKCE verifier). Server-only.
create table if not exists public.oauth_states (
  id uuid primary key default gen_random_uuid(),
  state text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('youtube', 'instagram', 'tiktok')),
  code_verifier text,
  return_to text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('youtube', 'instagram', 'tiktok')),
  status text not null check (status in ('success', 'partial', 'error')),
  items_checked integer not null default 0,
  snapshots_created integer not null default 0,
  snapshots_updated integer not null default 0,
  message text,
  created_at timestamptz not null default now()
);

create index if not exists contents_user_status_idx on public.contents (user_id, status);
create index if not exists contents_user_updated_idx on public.contents (user_id, updated_at desc);
create index if not exists metric_snapshots_user_content_date_idx on public.metric_snapshots (user_id, content_id, date desc);
create index if not exists sync_logs_user_created_idx on public.sync_logs (user_id, created_at desc);
create index if not exists oauth_states_expires_idx on public.oauth_states (expires_at);

drop trigger if exists user_preferences_set_updated_at on public.user_preferences;
create trigger user_preferences_set_updated_at
  before update on public.user_preferences
  for each row execute function public.set_updated_at();

drop trigger if exists contents_set_updated_at on public.contents;
create trigger contents_set_updated_at
  before update on public.contents
  for each row execute function public.set_updated_at();

drop trigger if exists platform_connections_set_updated_at on public.platform_connections;
create trigger platform_connections_set_updated_at
  before update on public.platform_connections
  for each row execute function public.set_updated_at();

-- Preferensi default untuk pengguna baru.
create or replace function public.handle_new_user_preferences()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_preferences on auth.users;
create trigger on_auth_user_created_preferences
  after insert on auth.users
  for each row execute function public.handle_new_user_preferences();

-- ---------------------------------------------------------------- RLS

alter table public.user_preferences enable row level security;
alter table public.contents enable row level security;
alter table public.metric_snapshots enable row level security;
alter table public.platform_connections enable row level security;
alter table public.oauth_states enable row level security;
alter table public.sync_logs enable row level security;

drop policy if exists "user_preferences_owner_all" on public.user_preferences;
create policy "user_preferences_owner_all" on public.user_preferences
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "contents_owner_all" on public.contents;
create policy "contents_owner_all" on public.contents
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "metric_snapshots_owner_all" on public.metric_snapshots;
create policy "metric_snapshots_owner_all" on public.metric_snapshots
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "sync_logs_owner_select" on public.sync_logs;
create policy "sync_logs_owner_select" on public.sync_logs
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- platform_connections & oauth_states: RLS aktif tanpa policy (server-only).
revoke all on table public.platform_connections from anon, authenticated;
revoke all on table public.oauth_states from anon, authenticated;

-- Hak akses eksplisit (tidak hanya mengandalkan default privileges Supabase).
revoke all on public.user_preferences from anon;
revoke all on public.contents from anon;
revoke all on public.metric_snapshots from anon;
revoke all on public.sync_logs from anon;
revoke insert, update, delete on public.sync_logs from authenticated;

grant select, insert, update, delete on public.user_preferences to authenticated;
grant select, insert, update, delete on public.contents to authenticated;
grant select, insert, update, delete on public.metric_snapshots to authenticated;
grant select on public.sync_logs to authenticated;

grant all on public.user_preferences to service_role;
grant all on public.contents to service_role;
grant all on public.metric_snapshots to service_role;
grant all on public.platform_connections to service_role;
grant all on public.oauth_states to service_role;
grant all on public.sync_logs to service_role;

-- ---------------------------------------------------------------- RPC aman

create or replace function public.list_platform_connections()
returns table (
  platform text,
  platform_username text,
  status text,
  connected_at timestamptz,
  last_sync_at timestamptz,
  last_sync_status text,
  last_sync_message text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.platform,
    c.platform_username,
    c.status,
    c.connected_at,
    c.last_sync_at,
    c.last_sync_status,
    c.last_sync_message
  from public.platform_connections c
  where c.user_id = auth.uid()
  order by c.platform;
$$;

create or replace function public.disconnect_platform(p_platform text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  removed integer;
begin
  delete from public.platform_connections
  where user_id = auth.uid() and platform = p_platform;
  get diagnostics removed = row_count;
  return removed > 0;
end;
$$;

revoke all on function public.list_platform_connections() from public;
revoke all on function public.disconnect_platform(text) from public;
grant execute on function public.list_platform_connections() to authenticated;
grant execute on function public.disconnect_platform(text) to authenticated;
