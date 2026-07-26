-- Live vote tallies and a live bathroom/request queue both need Realtime,
-- same reason speakers_list/motions/sessions were added earlier.
alter publication supabase_realtime add table votes, requests;
