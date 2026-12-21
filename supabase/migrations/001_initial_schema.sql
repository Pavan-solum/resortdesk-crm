-- ResortDesk CRM — Hardened Supabase schema, dynamic Roles & Access, triggers, and RLS
-- Preserves all access codes used by the frontend:
--   leads.read, leads.write, leads.import, insights.read,
--   users.read, users.write, roles.read, roles.write

create extension if not exists pgcrypto;

-- ============================================================================
-- Helpers (immutable / explicit search_path)
-- ============================================================================
create or replace function public.normalize_phone(raw text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when length(regexp_replace(coalesce(raw, ''), '\D', '', 'g')) > 10
      then right(regexp_replace(coalesce(raw, ''), '\D', '', 'g'), 10)
    else regexp_replace(coalesce(raw, ''), '\D', '', 'g')
  end;
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ============================================================================
-- Dynamic Roles & Access Tables
-- ============================================================================
create table if not exists public.access (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  module text not null,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.role_access (
  role_id uuid not null references public.roles (id) on delete cascade,
  access_id uuid not null references public.access (id) on delete cascade,
  primary key (role_id, access_id)
);

-- ============================================================================
-- Profiles (linked 1:1 to auth.users)
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  name text not null check (length(trim(name)) >= 1),
  role_id uuid not null references public.roles (id),
  active boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- Leads & Lead Notes
-- ============================================================================
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (length(trim(phone)) > 0),
  name text not null default '',
  notes text not null default '',
  visit_date text not null default '',
  purpose text not null default '',
  days integer check (days is null or days > 0),
  people integer check (people is null or people > 0),
  source text not null default 'call' check (source in ('excel', 'call', 'whatsapp')),
  status text not null default 'new' check (status in ('new', 'contacted', 'quotation', 'booked', 'lost')),
  assignee_id uuid references public.profiles (id) on delete set null,
  follow_up_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lead_notes (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null default '',
  text text not null check (length(trim(text)) > 0),
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_profiles_role_id on public.profiles (role_id);
create index if not exists idx_profiles_active on public.profiles (active);
create index if not exists idx_role_access_access on public.role_access (access_id);
create index if not exists idx_leads_assignee on public.leads (assignee_id);
create index if not exists idx_leads_status on public.leads (status);
create index if not exists idx_leads_follow_up on public.leads (follow_up_at);
create index if not exists idx_leads_created on public.leads (created_at desc);
create index if not exists idx_leads_created_by on public.leads (created_by);
create index if not exists idx_lead_notes_lead_created on public.lead_notes (lead_id, created_at desc);
create index if not exists idx_lead_notes_author on public.lead_notes (author_id);

-- Explicit Data API grants (anon has NO access to CRM tables)
revoke all on public.access, public.roles, public.role_access, public.profiles, public.leads, public.lead_notes from anon;
grant select on public.access to authenticated;
grant select, insert, update, delete on public.roles, public.role_access, public.leads to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, delete on public.lead_notes to authenticated;

-- ============================================================================
-- Seed built-in Access Codes & System Roles
-- ============================================================================
insert into public.access (code, name, module, description) values
  ('leads.read',    'View leads',      'Leads',    'Open Today, Lead register, and Pipeline views.'),
  ('leads.write',   'Manage leads',    'Leads',    'Add enquiries, edit details, add notes, schedule follow-ups, and reassign leads.'),
  ('leads.import',  'Import leads',    'Leads',    'Bulk upload Excel or CSV lead lists.'),
  ('insights.read', 'View insights',   'Insights', 'View booking conversion, lead sources, and team workload.'),
  ('users.read',    'View users',      'Admin',    'View the team directory and assign leads to team members.'),
  ('users.write',   'Manage users',    'Admin',    'Create users, assign roles, activate/deactivate accounts, and reset passwords.'),
  ('roles.read',    'View roles',      'Admin',    'View roles and their assigned access permissions.'),
  ('roles.write',   'Manage roles',    'Admin',    'Create custom roles, update permissions, and delete unused custom roles.')
on conflict (code) do nothing;

insert into public.roles (code, name, description, is_system) values
  ('admin', 'Admin', 'Full access to leads, imports, insights, users, and roles.', true),
  ('agent', 'Agent', 'View and manage assigned enquiries and follow-ups.', true)
on conflict (code) do nothing;

insert into public.role_access (role_id, access_id)
select r.id, a.id
from public.roles r
cross join public.access a
where r.code = 'admin'
on conflict do nothing;

insert into public.role_access (role_id, access_id)
select r.id, a.id
from public.roles r
join public.access a on a.code in ('leads.read', 'leads.write')
where r.code = 'agent'
on conflict do nothing;

-- ============================================================================
-- Authorization Helper Functions (SECURITY DEFINER, locked down from anon/PUBLIC)
-- ============================================================================
create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (select auth.uid()) is not null
     and exists (
       select 1
       from public.profiles
       where id = (select auth.uid())
         and active = true
     );
$$;

create or replace function public.current_role_code()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select r.code
  from public.profiles p
  join public.roles r on r.id = p.role_id
  where p.id = (select auth.uid())
    and p.active = true;
$$;

create or replace function public.current_user_role_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.role_id
  from public.profiles p
  where p.id = (select auth.uid())
    and p.active = true;
$$;

create or replace function public.has_access(p_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (select auth.uid()) is not null
     and exists (
       select 1
       from public.profiles p
       join public.role_access ra on ra.role_id = p.role_id
       join public.access a on a.id = ra.access_id
       where p.id = (select auth.uid())
         and p.active = true
         and a.code = p_code
     );
$$;

create or replace function public.can_view_all_leads()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (select auth.uid()) is not null
     and (
       public.current_role_code() = 'admin'
       or public.has_access('users.read')
       or public.has_access('insights.read')
       or public.has_access('leads.import')
     );
$$;

-- Global duplicate phone check without exposing other agents' leads
create or replace function public.check_phone_exists(p_phone text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  normalized text;
begin
  if not public.has_access('leads.write') then
    raise exception 'Permission denied';
  end if;
  normalized := public.normalize_phone(p_phone);
  if normalized = '' then
    return false;
  end if;
  return exists (
    select 1
    from public.leads
    where public.normalize_phone(phone) = normalized
  );
end;
$$;

-- Lock down SECURITY DEFINER functions from PUBLIC and anon
revoke all on function public.is_active_user() from public, anon;
revoke all on function public.current_role_code() from public, anon;
revoke all on function public.current_user_role_id() from public, anon;
revoke all on function public.has_access(text) from public, anon;
revoke all on function public.can_view_all_leads() from public, anon;
revoke all on function public.check_phone_exists(text) from public, anon;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.prevent_self_role_escalation() from public, anon, authenticated;
revoke all on function public.protect_last_admin() from public, anon, authenticated;

grant execute on function public.is_active_user() to authenticated;
grant execute on function public.current_role_code() to authenticated;
grant execute on function public.current_user_role_id() to authenticated;
grant execute on function public.has_access(text) to authenticated;
grant execute on function public.can_view_all_leads() to authenticated;
grant execute on function public.check_phone_exists(text) to authenticated;

-- ============================================================================
-- Triggers
-- ============================================================================
drop trigger if exists trg_roles_updated_at on public.roles;
create trigger trg_roles_updated_at
  before update on public.roles
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_leads_updated_at on public.leads;
create trigger trg_leads_updated_at
  before update on public.leads
  for each row execute function public.touch_updated_at();

create or replace function public.normalize_lead_phone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.phone := public.normalize_phone(new.phone);
  if new.phone = '' then
    raise exception 'Phone number is required';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_leads_normalize_phone on public.leads;
create trigger trg_leads_normalize_phone
  before insert or update of phone on public.leads
  for each row execute function public.normalize_lead_phone();

-- Auto-create profile when a user signs up in auth.users.
-- ALWAYS assigns the least-privilege system 'agent' role (ignores client metadata).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  default_role_id uuid;
  display_name text;
begin
  select id into default_role_id from public.roles where code = 'agent' limit 1;
  if default_role_id is null then
    raise exception 'System role "agent" is missing';
  end if;

  display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'User'
  );

  insert into public.profiles (id, email, name, role_id, active)
  values (new.id, lower(trim(new.email)), display_name, default_role_id, true)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Prevent users without users.write from escalating role_id, active, or email
create or replace function public.prevent_self_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select auth.uid()) is null or public.has_access('users.write') then
    return new;
  end if;
  if new.role_id is distinct from old.role_id then
    raise exception 'Permission denied: cannot change user role';
  end if;
  if new.active is distinct from old.active then
    raise exception 'Permission denied: cannot change account status';
  end if;
  if new.email is distinct from old.email then
    raise exception 'Email cannot be modified directly';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_prevent_escalation on public.profiles;
create trigger trg_profiles_prevent_escalation
  before update on public.profiles
  for each row execute function public.prevent_self_role_escalation();

-- Protect the last active admin from demotion, deactivation, or deletion
create or replace function public.protect_last_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  old_role_code text;
  new_role_code text;
  remaining integer;
begin
  select code into old_role_code from public.roles where id = old.role_id;
  if tg_op = 'DELETE' then
    if old_role_code = 'admin' and old.active = true then
      select count(*) into remaining
      from public.profiles p
      join public.roles r on r.id = p.role_id
      where p.id <> old.id and p.active = true and r.code = 'admin';
      if remaining = 0 then
        raise exception 'Cannot delete the last active admin';
      end if;
    end if;
    return old;
  end if;

  select code into new_role_code from public.roles where id = new.role_id;
  if old_role_code = 'admin' and old.active = true
     and (new_role_code <> 'admin' or new.active = false) then
    select count(*) into remaining
    from public.profiles p
    join public.roles r on r.id = p.role_id
    where p.id <> old.id and p.active = true and r.code = 'admin';
    if remaining = 0 then
      raise exception 'Cannot demote or deactivate the last active admin';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_protect_last_admin on public.profiles;
create trigger trg_profiles_protect_last_admin
  before update or delete on public.profiles
  for each row execute function public.protect_last_admin();

-- Protect system roles from deletion or code change
create or replace function public.protect_system_roles()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and old.is_system then
    raise exception 'System roles cannot be deleted';
  end if;
  if tg_op = 'UPDATE' and old.is_system and new.code is distinct from old.code then
    raise exception 'System role code cannot be changed';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists trg_roles_protect_system on public.roles;
create trigger trg_roles_protect_system
  before update or delete on public.roles
  for each row execute function public.protect_system_roles();

-- ============================================================================
-- Row-Level Security (RLS)
-- ============================================================================
alter table public.access enable row level security;
alter table public.roles enable row level security;
alter table public.role_access enable row level security;
alter table public.profiles enable row level security;
alter table public.leads enable row level security;
alter table public.lead_notes enable row level security;

-- access
drop policy if exists "access_select_authenticated" on public.access;
create policy "access_select_authenticated"
  on public.access for select to authenticated
  using (public.is_active_user());

-- roles
drop policy if exists "roles_select_scoped" on public.roles;
create policy "roles_select_scoped"
  on public.roles for select to authenticated
  using (
    public.is_active_user()
    and (
      public.has_access('roles.read')
      or public.has_access('users.read')
      or id = public.current_user_role_id()
    )
  );

drop policy if exists "roles_insert_admin" on public.roles;
create policy "roles_insert_admin"
  on public.roles for insert to authenticated
  with check (public.has_access('roles.write') and is_system = false);

drop policy if exists "roles_update_admin" on public.roles;
create policy "roles_update_admin"
  on public.roles for update to authenticated
  using (public.has_access('roles.write'))
  with check (public.has_access('roles.write'));

drop policy if exists "roles_delete_admin" on public.roles;
create policy "roles_delete_admin"
  on public.roles for delete to authenticated
  using (public.has_access('roles.write') and is_system = false);

-- role_access
drop policy if exists "role_access_select_scoped" on public.role_access;
create policy "role_access_select_scoped"
  on public.role_access for select to authenticated
  using (
    public.is_active_user()
    and (
      public.has_access('roles.read')
      or public.has_access('users.read')
      or role_id = public.current_user_role_id()
    )
  );

drop policy if exists "role_access_insert_admin" on public.role_access;
create policy "role_access_insert_admin"
  on public.role_access for insert to authenticated
  with check (public.has_access('roles.write'));

drop policy if exists "role_access_delete_admin" on public.role_access;
create policy "role_access_delete_admin"
  on public.role_access for delete to authenticated
  using (public.has_access('roles.write'));

-- profiles
drop policy if exists "profiles_select_scoped" on public.profiles;
create policy "profiles_select_scoped"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or public.has_access('users.read')
  );

drop policy if exists "profiles_update_scoped" on public.profiles;
create policy "profiles_update_scoped"
  on public.profiles for update to authenticated
  using (
    id = (select auth.uid())
    or public.has_access('users.write')
  )
  with check (
    id = (select auth.uid())
    or public.has_access('users.write')
  );

-- leads
drop policy if exists "leads_select_scoped" on public.leads;
create policy "leads_select_scoped"
  on public.leads for select to authenticated
  using (
    public.has_access('leads.read')
    and (
      public.can_view_all_leads()
      or assignee_id = (select auth.uid())
    )
  );

drop policy if exists "leads_insert_scoped" on public.leads;
create policy "leads_insert_scoped"
  on public.leads for insert to authenticated
  with check (
    public.has_access('leads.write')
    and (
      source <> 'excel' or public.has_access('leads.import')
    )
    and (
      public.can_view_all_leads()
      or assignee_id = (select auth.uid())
    )
  );

drop policy if exists "leads_update_scoped" on public.leads;
create policy "leads_update_scoped"
  on public.leads for update to authenticated
  using (
    public.has_access('leads.write')
    and (
      public.can_view_all_leads()
      or assignee_id = (select auth.uid())
    )
  )
  with check (
    public.has_access('leads.write')
    and (
      public.can_view_all_leads()
      or assignee_id = (select auth.uid())
    )
  );

drop policy if exists "leads_delete_scoped" on public.leads;
create policy "leads_delete_scoped"
  on public.leads for delete to authenticated
  using (
    public.has_access('leads.write')
    and public.can_view_all_leads()
  );

-- lead_notes
drop policy if exists "lead_notes_select_scoped" on public.lead_notes;
create policy "lead_notes_select_scoped"
  on public.lead_notes for select to authenticated
  using (
    public.has_access('leads.read')
    and (
      public.can_view_all_leads()
      or exists (
        select 1 from public.leads l
        where l.id = lead_notes.lead_id and l.assignee_id = (select auth.uid())
      )
    )
  );

drop policy if exists "lead_notes_insert_scoped" on public.lead_notes;
create policy "lead_notes_insert_scoped"
  on public.lead_notes for insert to authenticated
  with check (
    public.has_access('leads.write')
    and author_id = (select auth.uid())
    and (
      public.can_view_all_leads()
      or exists (
        select 1 from public.leads l
        where l.id = lead_notes.lead_id and l.assignee_id = (select auth.uid())
      )
    )
  );

drop policy if exists "lead_notes_delete_admin" on public.lead_notes;
create policy "lead_notes_delete_admin"
  on public.lead_notes for delete to authenticated
  using (public.current_role_code() = 'admin');
