-- CareRelay initial schema, Two-Layer Double-Dose Guard, Row-Level Security (RLS),
-- Care Equity view, and Zero-Login Clinician Snapshot RPC.
-- Built for AWS Amplify Gen 3 (PostgreSQL 17 + Better Auth + PostgREST Data API).

-- ============================================================================
-- 1. Private helper schema (not exposed by PostgREST /rest/rpc)
-- ============================================================================
create schema if not exists private;

-- ============================================================================
-- 2. Core Tables (all in public schema; user IDs are text matching auth."user".id)
-- ============================================================================

create table public.profiles (
  id           text primary key default auth.uid() references auth."user"(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 80),
  created_at   timestamptz not null default now()
);

create table public.care_circles (
  id            bigint generated always as identity primary key,
  patient_name  text not null check (char_length(trim(patient_name)) between 1 and 100),
  patient_notes text not null default '',
  invite_code   text not null unique,
  created_by    text not null default auth.uid() references auth."user"(id) on delete cascade,
  created_at    timestamptz not null default now()
);

create index care_circles_created_by_idx on public.care_circles (created_by);

create table public.circle_members (
  id          bigint generated always as identity primary key,
  circle_id   bigint not null references public.care_circles(id) on delete cascade,
  user_id     text not null default auth.uid() references auth."user"(id) on delete cascade,
  member_name text not null check (char_length(trim(member_name)) between 1 and 80),
  role        text not null default 'caregiver' check (role in ('admin', 'caregiver')),
  joined_at   timestamptz not null default now(),
  unique (circle_id, user_id)
);

create index circle_members_user_id_idx on public.circle_members (user_id);
create index circle_members_circle_id_idx on public.circle_members (circle_id);

create table public.medications (
  id                 bigint generated always as identity primary key,
  circle_id          bigint not null references public.care_circles(id) on delete cascade,
  name               text not null check (char_length(trim(name)) between 1 and 120),
  dosage             text not null check (char_length(trim(dosage)) between 1 and 60),
  schedule_label     text not null check (char_length(trim(schedule_label)) between 1 and 80),
  scheduled_times    text[] not null check (cardinality(scheduled_times) >= 1),
  min_interval_hours integer not null default 6 check (min_interval_hours between 1 and 72),
  instructions       text not null default '',
  is_active          boolean not null default true,
  created_by         text default auth.uid() references auth."user"(id) on delete set null,
  created_at         timestamptz not null default now()
);

create index medications_circle_id_idx on public.medications (circle_id);
create index medications_created_by_idx on public.medications (created_by);

create table public.dose_logs (
  id                  bigint generated always as identity primary key,
  circle_id           bigint not null references public.care_circles(id) on delete cascade,
  medication_id       bigint not null references public.medications(id) on delete cascade,
  slot_date           date not null,
  slot_time           text not null check (slot_time ~ '^\d{2}:\d{2}$'),
  status              text not null default 'taken' check (status in ('taken', 'skipped', 'delayed')),
  logged_by           text default auth.uid() references auth."user"(id) on delete set null,
  logged_by_name      text not null check (char_length(trim(logged_by_name)) between 1 and 80),
  notes               text not null default '',
  override_confirmed  boolean not null default false,
  logged_at           timestamptz not null default now(),
  -- Layer 1 Double-Dose Guard: atomic uniqueness prevents concurrent duplicate logging of a scheduled slot.
  unique (medication_id, slot_date, slot_time)
);

create index dose_logs_circle_date_idx on public.dose_logs (circle_id, slot_date desc);
create index dose_logs_med_logged_at_idx on public.dose_logs (medication_id, logged_at desc);
create index dose_logs_logged_by_idx on public.dose_logs (logged_by);

create table public.shift_handoffs (
  id            bigint generated always as identity primary key,
  circle_id     bigint not null references public.care_circles(id) on delete cascade,
  author_id     text default auth.uid() references auth."user"(id) on delete set null,
  author_name   text not null check (char_length(trim(author_name)) between 1 and 80),
  shift_type    text not null check (shift_type in ('morning', 'afternoon', 'evening', 'overnight')),
  shift_hours   numeric(4,1) not null default 4.0 check (shift_hours > 0 and shift_hours <= 24),
  mood          text not null check (mood in ('good', 'tired', 'uncomfortable', 'needs_attention')),
  summary       text not null check (char_length(trim(summary)) between 1 and 1000),
  action_needed text not null default '',
  is_urgent     boolean not null default false,
  created_at    timestamptz not null default now()
);

create index shift_handoffs_circle_created_idx on public.shift_handoffs (circle_id, created_at desc);
create index shift_handoffs_author_id_idx on public.shift_handoffs (author_id);

create table public.vitals_logs (
  id               bigint generated always as identity primary key,
  circle_id        bigint not null references public.care_circles(id) on delete cascade,
  recorded_by      text default auth.uid() references auth."user"(id) on delete set null,
  recorded_by_name text not null check (char_length(trim(recorded_by_name)) between 1 and 80),
  systolic_bp      integer check (systolic_bp is null or systolic_bp between 50 and 260),
  diastolic_bp     integer check (diastolic_bp is null or diastolic_bp between 30 and 180),
  heart_rate       integer check (heart_rate is null or heart_rate between 30 and 220),
  blood_sugar_mgdl integer check (blood_sugar_mgdl is null or blood_sugar_mgdl between 20 and 600),
  temperature_c    numeric(4,1) check (temperature_c is null or temperature_c between 33.0 and 43.0),
  note             text not null default '',
  recorded_at      timestamptz not null default now()
);

create index vitals_logs_circle_recorded_idx on public.vitals_logs (circle_id, recorded_at desc);
create index vitals_logs_recorded_by_idx on public.vitals_logs (recorded_by);

create table public.clinician_share_tokens (
  id         bigint generated always as identity primary key,
  circle_id  bigint not null references public.care_circles(id) on delete cascade,
  token      text not null unique,
  label      text not null default 'Doctor Visit Summary' check (char_length(trim(label)) between 1 and 100),
  created_by text default auth.uid() references auth."user"(id) on delete set null,
  expires_at timestamptz not null,
  is_revoked boolean not null default false,
  created_at timestamptz not null default now()
);

create index clinician_share_tokens_circle_idx on public.clinician_share_tokens (circle_id);
create index clinician_share_tokens_created_by_idx on public.clinician_share_tokens (created_by);

-- ============================================================================
-- 3. Private Anti-Recursion RLS Helper Functions
--    Follows Amplify Gen 3 policy pattern (prevents 42P17 infinite recursion)
-- ============================================================================

create function private.my_circle_ids()
returns setof bigint
language sql
stable
security definer
set search_path = ''
as $$
  select circle_id
  from public.circle_members
  where user_id = (select auth.uid())
$$;

create function private.my_admin_circle_ids()
returns setof bigint
language sql
stable
security definer
set search_path = ''
as $$
  select circle_id
  from public.circle_members
  where user_id = (select auth.uid())
    and role = 'admin'
$$;

grant usage on schema private to authenticated;
grant execute on function private.my_circle_ids() to authenticated;
grant execute on function private.my_admin_circle_ids() to authenticated;

-- ============================================================================
-- 4. Layer 2 Double-Dose Guard Trigger (Database-Level Safety Window Enforcement)
-- ============================================================================

create function private.enforce_double_dose_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_min_hours integer;
  v_recent record;
begin
  if new.status <> 'taken' or new.override_confirmed then
    return new;
  end if;

  select m.min_interval_hours
  into v_min_hours
  from public.medications m
  where m.id = new.medication_id;

  if v_min_hours is null then
    return new;
  end if;

  select dl.logged_by_name, dl.logged_at, dl.slot_time
  into v_recent
  from public.dose_logs dl
  where dl.medication_id = new.medication_id
    and dl.status = 'taken'
    and dl.logged_at > (new.logged_at - make_interval(hours => v_min_hours))
    and dl.logged_at <= (new.logged_at + interval '15 minutes')
  order by dl.logged_at desc
  limit 1;

  if found then
    raise exception 'DOUBLE_DOSE_GUARD: Already given by % at % (minimum safe interval: %h)',
      v_recent.logged_by_name,
      to_char(v_recent.logged_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI UTC'),
      v_min_hours
      using errcode = '23P01';
  end if;

  return new;
end;
$$;

create trigger trg_dose_logs_double_dose_guard
before insert on public.dose_logs
for each row
execute function private.enforce_double_dose_guard();

grant execute on function private.enforce_double_dose_guard() to authenticated;

-- ============================================================================
-- 5. Enable Row-Level Security (RLS), Policies & Grants on Every Public Table
-- ============================================================================

-- 5a. profiles
alter table public.profiles enable row level security;

create policy "profiles_select_self_or_circle" on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1
      from public.circle_members cm
      where cm.user_id = public.profiles.id
        and cm.circle_id in (select private.my_circle_ids())
    )
  );

create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

grant select, insert, update on public.profiles to authenticated;

-- 5b. care_circles
alter table public.care_circles enable row level security;

create policy "care_circles_select_member" on public.care_circles
  for select to authenticated
  using (
    created_by = (select auth.uid())
    or id in (select private.my_circle_ids())
  );

create policy "care_circles_insert_own" on public.care_circles
  for insert to authenticated
  with check (created_by = (select auth.uid()));

create policy "care_circles_update_admin" on public.care_circles
  for update to authenticated
  using (id in (select private.my_admin_circle_ids()))
  with check (id in (select private.my_admin_circle_ids()));

create policy "care_circles_delete_admin" on public.care_circles
  for delete to authenticated
  using (id in (select private.my_admin_circle_ids()));

grant select, insert, update, delete on public.care_circles to authenticated;

-- 5c. circle_members
alter table public.circle_members enable row level security;

create policy "circle_members_select_member" on public.circle_members
  for select to authenticated
  using (circle_id in (select private.my_circle_ids()));

create policy "circle_members_insert_creator_or_admin" on public.circle_members
  for insert to authenticated
  with check (
    (
      user_id = (select auth.uid())
      and exists (
        select 1
        from public.care_circles c
        where c.id = circle_id
          and c.created_by = (select auth.uid())
      )
    )
    or circle_id in (select private.my_admin_circle_ids())
  );

create policy "circle_members_update_self_or_admin" on public.circle_members
  for update to authenticated
  using (
    user_id = (select auth.uid())
    or circle_id in (select private.my_admin_circle_ids())
  )
  with check (
    user_id = (select auth.uid())
    or circle_id in (select private.my_admin_circle_ids())
  );

create policy "circle_members_delete_self_or_admin" on public.circle_members
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    or circle_id in (select private.my_admin_circle_ids())
  );

grant select, insert, update, delete on public.circle_members to authenticated;

-- 5d. medications
alter table public.medications enable row level security;

create policy "medications_select_member" on public.medications
  for select to authenticated
  using (circle_id in (select private.my_circle_ids()));

create policy "medications_insert_member" on public.medications
  for insert to authenticated
  with check (
    circle_id in (select private.my_circle_ids())
    and created_by = (select auth.uid())
  );

create policy "medications_update_member" on public.medications
  for update to authenticated
  using (circle_id in (select private.my_circle_ids()))
  with check (circle_id in (select private.my_circle_ids()));

create policy "medications_delete_admin" on public.medications
  for delete to authenticated
  using (circle_id in (select private.my_admin_circle_ids()));

grant select, insert, update, delete on public.medications to authenticated;

-- 5e. dose_logs
alter table public.dose_logs enable row level security;

create policy "dose_logs_select_member" on public.dose_logs
  for select to authenticated
  using (circle_id in (select private.my_circle_ids()));

create policy "dose_logs_insert_member" on public.dose_logs
  for insert to authenticated
  with check (
    circle_id in (select private.my_circle_ids())
    and logged_by = (select auth.uid())
  );

create policy "dose_logs_update_member" on public.dose_logs
  for update to authenticated
  using (circle_id in (select private.my_circle_ids()))
  with check (circle_id in (select private.my_circle_ids()));

create policy "dose_logs_delete_owner_or_admin" on public.dose_logs
  for delete to authenticated
  using (
    logged_by = (select auth.uid())
    or circle_id in (select private.my_admin_circle_ids())
  );

grant select, insert, update, delete on public.dose_logs to authenticated;

-- 5f. shift_handoffs
alter table public.shift_handoffs enable row level security;

create policy "shift_handoffs_select_member" on public.shift_handoffs
  for select to authenticated
  using (circle_id in (select private.my_circle_ids()));

create policy "shift_handoffs_insert_member" on public.shift_handoffs
  for insert to authenticated
  with check (
    circle_id in (select private.my_circle_ids())
    and author_id = (select auth.uid())
  );

create policy "shift_handoffs_update_author_or_admin" on public.shift_handoffs
  for update to authenticated
  using (
    author_id = (select auth.uid())
    or circle_id in (select private.my_admin_circle_ids())
  )
  with check (
    circle_id in (select private.my_circle_ids())
  );

create policy "shift_handoffs_delete_author_or_admin" on public.shift_handoffs
  for delete to authenticated
  using (
    author_id = (select auth.uid())
    or circle_id in (select private.my_admin_circle_ids())
  );

grant select, insert, update, delete on public.shift_handoffs to authenticated;

-- 5g. vitals_logs
alter table public.vitals_logs enable row level security;

create policy "vitals_logs_select_member" on public.vitals_logs
  for select to authenticated
  using (circle_id in (select private.my_circle_ids()));

create policy "vitals_logs_insert_member" on public.vitals_logs
  for insert to authenticated
  with check (
    circle_id in (select private.my_circle_ids())
    and recorded_by = (select auth.uid())
  );

create policy "vitals_logs_update_owner_or_admin" on public.vitals_logs
  for update to authenticated
  using (
    recorded_by = (select auth.uid())
    or circle_id in (select private.my_admin_circle_ids())
  )
  with check (circle_id in (select private.my_circle_ids()));

create policy "vitals_logs_delete_owner_or_admin" on public.vitals_logs
  for delete to authenticated
  using (
    recorded_by = (select auth.uid())
    or circle_id in (select private.my_admin_circle_ids())
  );

grant select, insert, update, delete on public.vitals_logs to authenticated;

-- 5h. clinician_share_tokens
alter table public.clinician_share_tokens enable row level security;

create policy "clinician_tokens_select_member" on public.clinician_share_tokens
  for select to authenticated
  using (circle_id in (select private.my_circle_ids()));

create policy "clinician_tokens_insert_member" on public.clinician_share_tokens
  for insert to authenticated
  with check (
    circle_id in (select private.my_circle_ids())
    and created_by = (select auth.uid())
  );

create policy "clinician_tokens_update_member" on public.clinician_share_tokens
  for update to authenticated
  using (circle_id in (select private.my_circle_ids()))
  with check (circle_id in (select private.my_circle_ids()));

create policy "clinician_tokens_delete_admin" on public.clinician_share_tokens
  for delete to authenticated
  using (circle_id in (select private.my_admin_circle_ids()));

grant select, insert, update, delete on public.clinician_share_tokens to authenticated;

-- ============================================================================
-- 6. Care Equity View (security_invoker = true so caller's RLS applies!)
-- ============================================================================

create view public.care_equity_summary
with (security_invoker = true) as
with recent_shifts as (
  select
    circle_id,
    author_name as caregiver_name,
    count(*)::integer as shift_count,
    coalesce(sum(shift_hours), 0)::numeric(6,1) as total_hours
  from public.shift_handoffs
  where created_at >= now() - interval '14 days'
  group by circle_id, author_name
),
recent_doses as (
  select
    circle_id,
    logged_by_name as caregiver_name,
    count(*)::integer as doses_logged
  from public.dose_logs
  where logged_at >= now() - interval '14 days'
    and status = 'taken'
  group by circle_id, logged_by_name
),
combined as (
  select
    coalesce(s.circle_id, d.circle_id) as circle_id,
    coalesce(s.caregiver_name, d.caregiver_name) as caregiver_name,
    coalesce(s.shift_count, 0) as shift_count,
    coalesce(s.total_hours, 0.0)::numeric(6,1) as total_hours,
    coalesce(d.doses_logged, 0) as doses_logged
  from recent_shifts s
  full outer join recent_doses d
    on s.circle_id = d.circle_id
   and s.caregiver_name = d.caregiver_name
)
select
  circle_id,
  caregiver_name,
  shift_count,
  total_hours,
  doses_logged
from combined;

grant select on public.care_equity_summary to authenticated;

-- ============================================================================
-- 7. Safe Application RPC Functions
-- ============================================================================

-- 7a. Atomic Care Circle Creation (SECURITY INVOKER — obeys RLS)
create function public.create_care_circle(
  p_patient_name  text,
  p_patient_notes text default '',
  p_member_name   text default 'Primary Caregiver'
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_uid text := auth.uid();
  v_code text;
  v_circle public.care_circles;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  v_code := 'CARE-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.care_circles (patient_name, patient_notes, invite_code, created_by)
  values (trim(p_patient_name), coalesce(trim(p_patient_notes), ''), v_code, v_uid)
  returning * into v_circle;

  insert into public.circle_members (circle_id, user_id, member_name, role)
  values (v_circle.id, v_uid, trim(p_member_name), 'admin');

  return jsonb_build_object(
    'id', v_circle.id,
    'patient_name', v_circle.patient_name,
    'patient_notes', v_circle.patient_notes,
    'invite_code', v_circle.invite_code,
    'created_at', v_circle.created_at
  );
end;
$$;

revoke execute on function public.create_care_circle(text, text, text) from public, anon;
grant execute on function public.create_care_circle(text, text, text) to authenticated;

-- 7b. Join Care Circle by Invite Code (scoped SECURITY DEFINER so invite lookup
--     never exposes other circles through RLS)
create function public.join_circle_by_code(
  p_invite_code text,
  p_member_name text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid text := auth.uid();
  v_circle public.care_circles;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Please sign in first.');
  end if;

  select *
  into v_circle
  from public.care_circles
  where upper(invite_code) = upper(trim(p_invite_code))
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'No Care Circle found with that invite code.');
  end if;

  insert into public.circle_members (circle_id, user_id, member_name, role)
  values (v_circle.id, v_uid, trim(p_member_name), 'caregiver')
  on conflict (circle_id, user_id) do update
    set member_name = excluded.member_name;

  return jsonb_build_object(
    'ok', true,
    'circle_id', v_circle.id,
    'patient_name', v_circle.patient_name
  );
end;
$$;

revoke execute on function public.join_circle_by_code(text, text) from public, anon;
grant execute on function public.join_circle_by_code(text, text) to authenticated;

-- 7c. Atomic Double-Dose Guarded Medication Logger (SECURITY INVOKER — obeys RLS)
--     Locks the medication row FOR UPDATE so two relatives tapping simultaneously
--     serialize cleanly, and returns structured guard feedback to the UI.
create function public.log_medication_dose(
  p_medication_id      bigint,
  p_slot_date          date,
  p_slot_time          text,
  p_status             text default 'taken',
  p_logged_by_name     text default 'Caregiver',
  p_notes              text default '',
  p_override_confirmed boolean default false
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_uid text := auth.uid();
  v_med public.medications;
  v_existing public.dose_logs;
  v_recent public.dose_logs;
  v_created public.dose_logs;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'guard_type', 'unauthenticated', 'message', 'Please sign in to log doses.');
  end if;

  -- Lock medication row (RLS ensures caller belongs to this medication's Care Circle)
  select *
  into v_med
  from public.medications
  where id = p_medication_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'guard_type', 'not_found', 'message', 'Medication not found in your Care Circle.');
  end if;

  -- Layer 1 Check: Was this exact scheduled slot already recorded?
  select *
  into v_existing
  from public.dose_logs
  where medication_id = p_medication_id
    and slot_date = p_slot_date
    and slot_time = p_slot_time
  limit 1;

  if found then
    return jsonb_build_object(
      'ok', false,
      'guard_type', 'slot_already_logged',
      'medication_name', v_med.name,
      'dosage', v_med.dosage,
      'message', format(
        'Double-Dose Guard blocked duplicate entry: %s (%s) for %s was already marked %s by %s.',
        v_med.name, v_med.dosage, p_slot_time, v_existing.status, v_existing.logged_by_name
      ),
      'existing_log', jsonb_build_object(
        'id', v_existing.id,
        'status', v_existing.status,
        'logged_by_name', v_existing.logged_by_name,
        'logged_at', v_existing.logged_at,
        'slot_time', v_existing.slot_time,
        'notes', v_existing.notes
      )
    );
  end if;

  -- Layer 2 Check: Was a 'taken' dose logged within min_interval_hours?
  if p_status = 'taken' and not p_override_confirmed then
    select *
    into v_recent
    from public.dose_logs
    where medication_id = p_medication_id
      and status = 'taken'
      and logged_at > (now() - make_interval(hours => v_med.min_interval_hours))
    order by logged_at desc
    limit 1;

    if found then
      return jsonb_build_object(
        'ok', false,
        'guard_type', 'interval_too_soon',
        'medication_name', v_med.name,
        'dosage', v_med.dosage,
        'min_interval_hours', v_med.min_interval_hours,
        'message', format(
          'Safety-Window Alert: %s (%s) was already given by %s less than %s hours ago.',
          v_med.name, v_med.dosage, v_recent.logged_by_name, v_med.min_interval_hours
        ),
        'existing_log', jsonb_build_object(
          'id', v_recent.id,
          'status', v_recent.status,
          'logged_by_name', v_recent.logged_by_name,
          'logged_at', v_recent.logged_at,
          'slot_time', v_recent.slot_time,
          'notes', v_recent.notes
        )
      );
    end if;
  end if;

  insert into public.dose_logs (
    circle_id,
    medication_id,
    slot_date,
    slot_time,
    status,
    logged_by,
    logged_by_name,
    notes,
    override_confirmed
  )
  values (
    v_med.circle_id,
    v_med.id,
    p_slot_date,
    p_slot_time,
    p_status,
    v_uid,
    trim(p_logged_by_name),
    coalesce(trim(p_notes), ''),
    p_override_confirmed
  )
  returning * into v_created;

  return jsonb_build_object(
    'ok', true,
    'dose_log', jsonb_build_object(
      'id', v_created.id,
      'circle_id', v_created.circle_id,
      'medication_id', v_created.medication_id,
      'slot_date', v_created.slot_date,
      'slot_time', v_created.slot_time,
      'status', v_created.status,
      'logged_by_name', v_created.logged_by_name,
      'notes', v_created.notes,
      'override_confirmed', v_created.override_confirmed,
      'logged_at', v_created.logged_at
    )
  );
end;
$$;

revoke execute on function public.log_medication_dose(bigint, date, text, text, text, text, boolean) from public, anon;
grant execute on function public.log_medication_dose(bigint, date, text, text, text, text, boolean) to authenticated;

-- 7d. Zero-Login Read-Only Clinician Snapshot RPC
--     Allows anon or authenticated doctor links to view ONLY sanitized 14-day summary
--     data when presenting a valid, unexpired, unrevoked share token.
create function public.get_clinician_snapshot(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tok public.clinician_share_tokens;
  v_circle public.care_circles;
  v_meds jsonb;
  v_doses jsonb;
  v_vitals jsonb;
  v_handoffs jsonb;
  v_taken_14d integer;
  v_total_14d integer;
  v_expected_14d integer;
  v_adherence_pct integer;
begin
  select *
  into v_tok
  from public.clinician_share_tokens
  where token = trim(p_token)
  limit 1;

  if not found then
    return jsonb_build_object('valid', false, 'reason', 'This clinician snapshot link does not exist.');
  end if;

  if v_tok.is_revoked then
    return jsonb_build_object('valid', false, 'reason', 'This clinician snapshot link was revoked by the family.');
  end if;

  if v_tok.expires_at <= now() then
    return jsonb_build_object('valid', false, 'reason', 'This clinician snapshot link has expired.');
  end if;

  select *
  into v_circle
  from public.care_circles
  where id = v_tok.circle_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', m.id,
      'name', m.name,
      'dosage', m.dosage,
      'schedule_label', m.schedule_label,
      'scheduled_times', m.scheduled_times,
      'min_interval_hours', m.min_interval_hours,
      'instructions', m.instructions
    ) order by m.id
  ), '[]'::jsonb)
  into v_meds
  from public.medications m
  where m.circle_id = v_tok.circle_id
    and m.is_active = true;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', dl.id,
      'medication_name', m.name,
      'dosage', m.dosage,
      'slot_date', dl.slot_date,
      'slot_time', dl.slot_time,
      'status', dl.status,
      'logged_by_name', dl.logged_by_name,
      'notes', dl.notes,
      'logged_at', dl.logged_at
    ) order by dl.slot_date desc, dl.slot_time desc
  ), '[]'::jsonb)
  into v_doses
  from public.dose_logs dl
  join public.medications m on m.id = dl.medication_id
  where dl.circle_id = v_tok.circle_id
    and dl.slot_date >= (current_date - 14);

  select
    count(*) filter (where dl.status = 'taken')::integer,
    count(*)::integer
  into v_taken_14d, v_total_14d
  from public.dose_logs dl
  where dl.circle_id = v_tok.circle_id
    and dl.slot_date >= (current_date - 14);

  select coalesce(sum(cardinality(m.scheduled_times)), 0)::integer * 14
  into v_expected_14d
  from public.medications m
  where m.circle_id = v_tok.circle_id
    and m.is_active = true;

  if v_total_14d > 0 then
    v_adherence_pct := least(100, round((v_taken_14d::numeric / greatest(v_total_14d, 1)) * 100)::integer);
  else
    v_adherence_pct := 0;
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', v.id,
      'recorded_by_name', v.recorded_by_name,
      'systolic_bp', v.systolic_bp,
      'diastolic_bp', v.diastolic_bp,
      'heart_rate', v.heart_rate,
      'blood_sugar_mgdl', v.blood_sugar_mgdl,
      'temperature_c', v.temperature_c,
      'note', v.note,
      'recorded_at', v.recorded_at
    ) order by v.recorded_at desc
  ), '[]'::jsonb)
  into v_vitals
  from (
    select *
    from public.vitals_logs
    where circle_id = v_tok.circle_id
    order by recorded_at desc
    limit 10
  ) v;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', h.id,
      'author_name', h.author_name,
      'shift_type', h.shift_type,
      'mood', h.mood,
      'summary', h.summary,
      'action_needed', h.action_needed,
      'is_urgent', h.is_urgent,
      'created_at', h.created_at
    ) order by h.created_at desc
  ), '[]'::jsonb)
  into v_handoffs
  from (
    select *
    from public.shift_handoffs
    where circle_id = v_tok.circle_id
    order by created_at desc
    limit 10
  ) h;

  return jsonb_build_object(
    'valid', true,
    'label', v_tok.label,
    'expires_at', v_tok.expires_at,
    'generated_at', now(),
    'patient_name', v_circle.patient_name,
    'patient_notes', v_circle.patient_notes,
    'adherence_14d', jsonb_build_object(
      'taken_count', v_taken_14d,
      'logged_count', v_total_14d,
      'expected_slots_14d', v_expected_14d,
      'adherence_percent', v_adherence_pct
    ),
    'medications', v_meds,
    'recent_doses', v_doses,
    'recent_vitals', v_vitals,
    'recent_handoffs', v_handoffs
  );
end;
$$;

revoke execute on function public.get_clinician_snapshot(text) from public;
grant execute on function public.get_clinician_snapshot(text) to anon, authenticated;

-- 7e. Isolated Sample Care Circle Seeder (SECURITY INVOKER — creates a private
--     realistic family demo circle for the currently signed-in user/judge!)
create function public.seed_demo_circle(
  p_member_name text default 'Priya (You)',
  p_today       date default current_date
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_uid text := auth.uid();
  v_circle_id bigint;
  v_code text;
  v_med_amlo bigint;
  v_med_met bigint;
  v_med_asp bigint;
  v_med_ator bigint;
  v_share_token text;
  v_today date := coalesce(p_today, current_date);
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  v_code := 'CARE-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.care_circles (patient_name, patient_notes, invite_code, created_by)
  values (
    'Ramesh Sharma (Dad)',
    'Post-cardiac stent recovery (Week 6). Allergic to Penicillin. Prefers warm water with morning pills; check BP before evening walk.',
    v_code,
    v_uid
  )
  returning id into v_circle_id;

  insert into public.circle_members (circle_id, user_id, member_name, role)
  values (v_circle_id, v_uid, trim(p_member_name), 'admin');

  insert into public.medications (circle_id, name, dosage, schedule_label, scheduled_times, min_interval_hours, instructions, created_by)
  values (v_circle_id, 'Amlodipine', '5 mg', 'Once daily (Morning)', array['08:00'], 18, 'Take after light breakfast. Do NOT double-dose if BP reads below 110/70.', v_uid)
  returning id into v_med_amlo;

  insert into public.medications (circle_id, name, dosage, schedule_label, scheduled_times, min_interval_hours, instructions, created_by)
  values (v_circle_id, 'Metformin', '500 mg', 'Twice daily (Breakfast & Dinner)', array['08:00', '20:00'], 8, 'Take with meals to avoid stomach upset.', v_uid)
  returning id into v_med_met;

  insert into public.medications (circle_id, name, dosage, schedule_label, scheduled_times, min_interval_hours, instructions, created_by)
  values (v_circle_id, 'Aspirin (Low-Dose)', '75 mg', 'Once daily (After Lunch)', array['13:00'], 18, 'Take with a full glass of water after lunch.', v_uid)
  returning id into v_med_asp;

  insert into public.medications (circle_id, name, dosage, schedule_label, scheduled_times, min_interval_hours, instructions, created_by)
  values (v_circle_id, 'Atorvastatin', '10 mg', 'Once daily (Bedtime)', array['21:00'], 18, 'Best taken at night before sleep.', v_uid)
  returning id into v_med_ator;

  -- Historical doses (past 3 days) + Today's 08:00 Amlodipine ALREADY logged so
  -- judges can immediately see & test the live Double-Dose Guard!
  insert into public.dose_logs (circle_id, medication_id, slot_date, slot_time, status, logged_by, logged_by_name, notes, override_confirmed, logged_at)
  values
    (v_circle_id, v_med_amlo, v_today - 3, '08:00', 'taken',   v_uid, 'Priya (Sister)',  'Taken smoothly after oats.',      false, now() - interval '72 hours'),
    (v_circle_id, v_med_met,  v_today - 3, '08:00', 'taken',   v_uid, 'Priya (Sister)',  'With breakfast.',                 false, now() - interval '72 hours'),
    (v_circle_id, v_med_asp,  v_today - 3, '13:00', 'taken',   v_uid, 'Aunt Meera',      'After dal & rice.',               false, now() - interval '67 hours'),
    (v_circle_id, v_med_met,  v_today - 3, '20:00', 'taken',   v_uid, 'Arjun (Brother)', 'Taken with dinner.',              false, now() - interval '60 hours'),
    (v_circle_id, v_med_ator, v_today - 3, '21:00', 'taken',   v_uid, 'Arjun (Brother)', 'Bedtime dose complete.',          false, now() - interval '59 hours'),

    (v_circle_id, v_med_amlo, v_today - 2, '08:00', 'taken',   v_uid, 'Arjun (Brother)', 'Morning BP looked calm.',         false, now() - interval '48 hours'),
    (v_circle_id, v_med_met,  v_today - 2, '08:00', 'taken',   v_uid, 'Arjun (Brother)', 'With breakfast.',                 false, now() - interval '48 hours'),
    (v_circle_id, v_med_asp,  v_today - 2, '13:00', 'skipped', v_uid, 'Aunt Meera',      'Mild acidity; paused per note.',  false, now() - interval '43 hours'),
    (v_circle_id, v_med_met,  v_today - 2, '20:00', 'taken',   v_uid, 'Priya (Sister)',  'No stomach discomfort tonight.',  false, now() - interval '36 hours'),
    (v_circle_id, v_med_ator, v_today - 2, '21:00', 'taken',   v_uid, 'Priya (Sister)',  'Slept early.',                    false, now() - interval '35 hours'),

    (v_circle_id, v_med_amlo, v_today - 1, '08:00', 'taken',   v_uid, 'Priya (Sister)',  'Good appetite this morning.',     false, now() - interval '24 hours'),
    (v_circle_id, v_med_met,  v_today - 1, '08:00', 'taken',   v_uid, 'Priya (Sister)',  'With breakfast.',                 false, now() - interval '24 hours'),
    (v_circle_id, v_med_asp,  v_today - 1, '13:00', 'taken',   v_uid, 'Aunt Meera',      'Felt totally fine after lunch.',  false, now() - interval '19 hours'),
    (v_circle_id, v_med_met,  v_today - 1, '20:00', 'taken',   v_uid, 'Arjun (Brother)', 'Taken after 15-min walk.',        false, now() - interval '12 hours'),
    (v_circle_id, v_med_ator, v_today - 1, '21:00', 'taken',   v_uid, 'Arjun (Brother)', 'Ready for sleep by 10 PM.',       false, now() - interval '11 hours'),

    -- Today's 08:00 Amlodipine ALREADY given ~35 mins ago so trying it again triggers Double-Dose Guard!
    (v_circle_id, v_med_amlo, v_today,     '08:00', 'taken',   v_uid, 'Priya (Sister)',  'Given with warm water after breakfast. Please do NOT repeat.', false, now() - interval '35 minutes');

  -- Realistic Shift Handoffs (powers both Handoff Feed & Care Equity Meter)
  insert into public.shift_handoffs (circle_id, author_id, author_name, shift_type, shift_hours, mood, summary, action_needed, is_urgent, created_at)
  values
    (v_circle_id, v_uid, 'Priya (Sister)',  'morning',   4.5, 'good',            'Dad woke up refreshed and finished his full breakfast. Already gave his 08:00 Amlodipine 5mg — Metformin 500mg is still due after tea.', 'Check BP again before evening walk and refill Aspirin strip before Friday.', true,  now() - interval '30 minutes'),
    (v_circle_id, v_uid, 'Arjun (Brother)', 'evening',   5.0, 'good',            '15-minute balcony walk went well, no shortness of breath. Dinner & bedtime pills completed on schedule.', '', false, now() - interval '11 hours'),
    (v_circle_id, v_uid, 'Aunt Meera',      'afternoon', 3.5, 'tired',           'Napped 2 hours after lunch. Drank 1.2L water by 5 PM.', 'Encourage an extra glass of water in the evening.', false, now() - interval '18 hours'),
    (v_circle_id, v_uid, 'Priya (Sister)',  'morning',   4.0, 'uncomfortable',   'Complained of mild morning dizziness when standing quickly; settled after 10 mins seated.', 'Mention mild orthostatic dizziness to Dr. Rao at Thursday checkup.', true,  now() - interval '25 hours'),
    (v_circle_id, v_uid, 'Arjun (Brother)', 'overnight', 6.0, 'good',            'Slept uninterrupted from 10:15 PM to 6:30 AM.', '', false, now() - interval '36 hours');

  -- Realistic Vitals Timeline
  insert into public.vitals_logs (circle_id, recorded_by, recorded_by_name, systolic_bp, diastolic_bp, heart_rate, blood_sugar_mgdl, temperature_c, note, recorded_at)
  values
    (v_circle_id, v_uid, 'Priya (Sister)',  124, 78, 70, 114, 36.7, 'Resting morning reading after breakfast', now() - interval '40 minutes'),
    (v_circle_id, v_uid, 'Arjun (Brother)', 128, 80, 74, 132, 36.8, 'Post-dinner check',                       now() - interval '12 hours'),
    (v_circle_id, v_uid, 'Priya (Sister)',  134, 84, 76, 118, 36.9, 'Slightly elevated right after waking',    now() - interval '25 hours'),
    (v_circle_id, v_uid, 'Aunt Meera',      122, 76, 68, 126, 36.6, 'Calm afternoon reading',                  now() - interval '42 hours');

  -- Pre-create 1 active 7-day Clinician Share Token for instant doctor preview
  v_share_token := replace(gen_random_uuid()::text, '-', '');
  insert into public.clinician_share_tokens (circle_id, token, label, created_by, expires_at)
  values (v_circle_id, v_share_token, 'Dr. Rao — Thursday Cardiology Follow-Up', v_uid, now() + interval '7 days');

  return jsonb_build_object(
    'circle_id', v_circle_id,
    'invite_code', v_code,
    'share_token', v_share_token
  );
end;
$$;

revoke execute on function public.seed_demo_circle(text, date) from public, anon;
grant execute on function public.seed_demo_circle(text, date) to authenticated;
