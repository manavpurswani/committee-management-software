-- started_at marks when the session row itself was created; mode_started_at
-- tracks when the CURRENT procedural mode began (GSL, moderated caucus,
-- etc.) — needed to compute caucus/mode timers the same way called_at
-- already anchors each individual speaker's timer.
alter table sessions add column mode_started_at timestamptz default now();

alter publication supabase_realtime add table motions;
