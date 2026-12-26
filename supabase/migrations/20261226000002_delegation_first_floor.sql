-- Delegation-first floor.
--
-- On a real committee floor the chair works with placards, not accounts:
-- "France, you have the floor", "Kenya moves for a moderated caucus",
-- "Brazil votes yes". Many delegates never sign in, or share one seat as a
-- double delegation. So the speakers list, motions, votes and attendance
-- now carry the delegation's name, and the chair can record any of them
-- for a delegation that has no account at all.
--
-- A signed-in delegate's own rows always carry their seat's delegation: the
-- trigger below overwrites whatever they send, so nobody can speak, move or
-- vote as another country. Only a chair may write a delegation by name.

-- 1. Columns --------------------------------------------------------------
alter table speakers_list
  add column delegation text check (delegation is null or char_length(delegation) between 1 and 120),
  -- Chair's manual order. Empty means "in the order they joined".
  add column position double precision;
alter table motions add column delegation text check (delegation is null or char_length(delegation) between 1 and 120);
alter table votes add column delegation text check (delegation is null or char_length(delegation) between 1 and 120);
alter table attendance add column delegation text check (delegation is null or char_length(delegation) between 1 and 120);

-- Backfill from the roster. Attendance and votes keep one row per delegation.
update speakers_list sl set delegation = cm.delegation
  from committee_members cm
  where cm.committee_id = sl.committee_id and cm.user_id = sl.delegate_id and sl.delegation is null;
update motions m set delegation = cm.delegation
  from committee_members cm
  where cm.committee_id = m.committee_id and cm.user_id = m.delegate_id and m.delegation is null;
with ranked as (
  select a.id, cm.delegation,
         row_number() over (partition by a.committee_id, a.session_date, cm.delegation order by a.id) as n
  from attendance a
  join committee_members cm on cm.committee_id = a.committee_id and cm.user_id = a.delegate_id
  where cm.delegation is not null
)
update attendance a set delegation = r.delegation from ranked r where r.id = a.id and r.n = 1;
with ranked as (
  select v.id, cm.delegation,
         row_number() over (partition by v.motion_id, cm.delegation order by v.cast_at, v.id) as n
  from votes v
  join motions m on m.id = v.motion_id
  join committee_members cm on cm.committee_id = m.committee_id and cm.user_id = v.delegate_id
  where cm.delegation is not null
)
update votes v set delegation = r.delegation from ranked r where r.id = v.id and r.n = 1;

-- One vote and one attendance row per delegation (rows without a delegation stay keyed by person).
alter table votes add constraint votes_one_per_delegation unique (motion_id, delegation);
alter table attendance add constraint attendance_one_per_delegation unique (committee_id, session_date, delegation);
-- A delegation waits on a list at most once at a time (it may queue again while speaking).
create unique index speakers_list_one_wait_per_delegation
  on speakers_list (session_id, list_type, delegation) where status = 'waiting';

-- 2. Fill and protect the delegation --------------------------------------
create function fill_floor_delegation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  comm uuid;
  seat text;
  chair boolean;
begin
  if tg_table_name = 'votes' then
    select committee_id into comm from motions where id = new.motion_id;
  else
    comm := new.committee_id;
  end if;
  chair := is_committee_chair(comm);

  if new.delegate_id is not null then
    select delegation into seat from committee_members where committee_id = comm and user_id = new.delegate_id;
    -- Delegates always act as their own seat; a chair may correct the name.
    if not chair or new.delegation is null then
      new.delegation := seat;
    end if;
  elsif not chair and current_app_user_id() is not null then
    -- Only a chair records something for a delegation without an account.
    raise exception 'delegation_requires_chair' using errcode = '42501';
  end if;

  if new.delegate_id is null and new.delegation is null then
    raise exception 'delegation_required';
  end if;

  if tg_table_name = 'speakers_list' and not chair then
    -- Only the chair reorders the list.
    if tg_op = 'INSERT' then
      new.position := null;
    else
      new.position := old.position;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function fill_floor_delegation() from public, anon, authenticated;

-- BEFORE triggers run in name order: "floor_..." runs before the abstention
-- check and the session check, so they see the final delegation.
create trigger floor_delegation_fill before insert or update on speakers_list
  for each row execute function fill_floor_delegation();
create trigger floor_delegation_fill before insert or update on motions
  for each row execute function fill_floor_delegation();
create trigger floor_delegation_fill before insert or update on votes
  for each row execute function fill_floor_delegation();
create trigger floor_delegation_fill before insert or update on attendance
  for each row execute function fill_floor_delegation();

-- 3. Abstentions: "present and voting" is declared per delegation ----------
create or replace function check_abstention()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  m motions%rowtype;
begin
  if new.value <> 'abstain' then
    return new;
  end if;
  select * into m from motions where id = new.motion_id;
  if m.motion_type not in ('vote_on_resolution', 'vote_on_amendment') then
    raise exception 'Abstentions are not allowed on procedural votes';
  end if;
  if exists (
    select 1 from attendance a
    where a.committee_id = m.committee_id
      and a.session_date = current_date
      and a.present_and_voting
      and (a.delegate_id = new.delegate_id or (new.delegation is not null and a.delegation = new.delegation))
  ) then
    raise exception 'Delegations present and voting cannot abstain';
  end if;
  return new;
end;
$$;
revoke execute on function check_abstention() from public, anon, authenticated;

-- 4. Room display: names come from the list itself, in the chair's order ---
create or replace function committee_display(comm_id uuid)
returns json
language sql
security definer
stable
set search_path = public
as $$
  with c as (select id, name from committees where id = comm_id),
  s as (
    select * from sessions where committee_id = comm_id and status = 'active'
    order by started_at desc limit 1
  ),
  q as (
    select sl.status, sl.called_at,
           coalesce(sl.position, extract(epoch from sl.joined_at)) as sort_key,
           coalesce(sl.delegation, cm.delegation) as delegation
    from speakers_list sl
    join s on sl.session_id = s.id
    left join committee_members cm on cm.committee_id = comm_id and cm.user_id = sl.delegate_id
    where sl.status in ('waiting', 'speaking')
      and sl.list_type = case s.mode when 'moderated_caucus' then 'moderated_caucus'::list_type else 'gsl'::list_type end
      and s.mode in ('gsl', 'moderated_caucus')
  )
  select json_build_object(
    'name', c.name,
    'mode', (select mode from s),
    'topic', (select topic from s),
    'mode_started_at', (select mode_started_at from s),
    'paused_at', (select paused_at from s),
    'total_time_seconds', (select total_time_seconds from s),
    'speaking_time_seconds', (select speaking_time_seconds from s),
    'speaking', (select delegation from q where status = 'speaking' limit 1),
    'speaking_called_at', (select called_at from q where status = 'speaking' limit 1),
    'waiting_count', (select count(*) from q where status = 'waiting'),
    'upcoming', coalesce((
      select json_agg(delegation order by sort_key)
      from (select delegation, sort_key from q where status = 'waiting' order by sort_key limit 5) u
    ), '[]'::json)
  )
  from c;
$$;
revoke execute on function committee_display(uuid) from public;
grant execute on function committee_display(uuid) to anon, authenticated;

-- 5. Speakers list: the chair gives the floor in one step -----------------
-- Ends the current speech (if any) and starts the next, atomically, so two
-- chairs clicking at once can't leave two people "speaking".
create function give_floor(p_entry uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  e speakers_list%rowtype;
begin
  select * into e from speakers_list where id = p_entry for update;
  if not found or e.status <> 'waiting' then
    raise exception 'not_waiting';
  end if;
  update speakers_list set status = 'done', finished_at = now()
    where session_id = e.session_id and status = 'speaking';
  update speakers_list set status = 'speaking', called_at = now() where id = p_entry;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function give_floor(uuid) from public, anon;
grant execute on function give_floor(uuid) to authenticated;

-- 6. Co-chairs see each other's roll call live.
alter publication supabase_realtime add table attendance;

-- 7. Visitors who aren't signed in reach the database only through the
-- three public functions (registration form, registration, room display).
-- Table access for anon is removed outright. Beyond tidiness this matters
-- for Realtime: a socket subscribed with only the public anon key made
-- Realtime evaluate these tables' policies as anon, hit "permission denied
-- for function", and stall the change feed for every committee. Without the
-- table grant, Realtime refuses that one subscription and carries on.
revoke select, insert, update, delete, truncate, references, trigger on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
