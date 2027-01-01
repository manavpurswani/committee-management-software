-- The committee's Realtime channel was public. Row changes were already
-- filtered by RLS, but presence was not: anyone with the public key and a
-- committee id (it's in the room-display link) could join `committee:<id>`,
-- see which chairs are online with their names, and announce a fake
-- "Chair ... is online". The app now joins the channel as private, and
-- these policies decide who may join and who may announce presence.
-- (The dashboard's Realtime "Allow public access" switch can then be
-- turned off too; see the README.)

create or replace function committee_of_topic(topic text)
returns uuid
language sql
immutable
set search_path = public
as $$
  select case when topic ~ '^committee:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then substr(topic, 11)::uuid end;
$$;
revoke execute on function committee_of_topic(text) from public, anon;
grant execute on function committee_of_topic(text) to authenticated;

drop policy if exists "committee members join their committee channel" on realtime.messages;
create policy "committee members join their committee channel"
on realtime.messages for select to authenticated
using (
  coalesce(is_committee_member(committee_of_topic((select realtime.topic()))), false)
);

drop policy if exists "chairs announce presence on their committee channel" on realtime.messages;
create policy "chairs announce presence on their committee channel"
on realtime.messages for insert to authenticated
with check (
  realtime.messages.extension = 'presence'
  and coalesce(is_committee_chair(committee_of_topic((select realtime.topic()))), false)
);
