-- Abstaining is only possible on substantive votes (resolutions and
-- amendments), and never for a delegation that declared "present and voting"
-- today. The voting panel already hides the button; this makes the database
-- refuse it too, whatever a client sends.
create function check_abstention()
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
      and a.delegate_id = new.delegate_id
      and a.session_date = current_date
      and a.present_and_voting
  ) then
    raise exception 'Delegations present and voting cannot abstain';
  end if;
  return new;
end;
$$;

create trigger votes_check_abstention
  before insert or update on votes
  for each row execute function check_abstention();
