-- Each conference keeps its own clock. Attendance is kept per day, and "today"
-- used to mean today in UTC, so an evening session in UTC-3 rolled over to
-- the next day at 21:00 and the roll call vanished mid-committee.

alter table conferences add column if not exists timezone text not null default 'UTC';

create or replace function check_conference_timezone()
returns trigger
language plpgsql
set search_path = public, pg_catalog
as $$
begin
  if not exists (select 1 from pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown time zone: %', new.timezone using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke execute on function check_conference_timezone() from public, anon, authenticated;

drop trigger if exists conference_timezone_valid on conferences;
create trigger conference_timezone_valid before insert or update of timezone on conferences
  for each row execute function check_conference_timezone();

-- Today's date where the committee's conference is held. Used inside
-- triggers only; the app works the date out itself, so nobody calls it over the API.
create or replace function committee_today(comm_id uuid)
returns date
language sql
stable
security definer
set search_path = public
as $$
  select (now() at time zone coalesce(c.timezone, 'UTC'))::date
  from committees cm
  join conferences c on c.id = cm.conference_id
  where cm.id = comm_id;
$$;
revoke execute on function committee_today(uuid) from public, anon, authenticated;

-- Abstention check: "present and voting" is looked up for the conference's today.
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
      and a.session_date = committee_today(m.committee_id)
      and a.present_and_voting
      and (a.delegate_id = new.delegate_id or (new.delegation is not null and a.delegation = new.delegation))
  ) then
    raise exception 'Delegations present and voting cannot abstain';
  end if;
  return new;
end;
$$;
revoke execute on function check_abstention() from public, anon, authenticated;
