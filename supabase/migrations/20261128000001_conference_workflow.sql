-- The whole-conference workflow around the chair console:
--   topics and a country matrix per committee, delegate registration,
--   rules of procedure per conference, notes between delegates,
--   delegate-submitted working papers and resolutions, awards and feedback.
-- Every write respects the archive freeze from 20260728000003.

-- ---------------------------------------------------------------------------
-- Conference settings

alter table conferences
  add column rules jsonb not null default '{}'::jsonb,
  add column registration_open boolean not null default false,
  add column registration_note text,
  add column awards_published boolean not null default false;

comment on column conferences.rules is
  'Rules of procedure: {"quorum": 0.5, "simple_majority": 0.5, "substantive_majority": 0.666, "motion_order": ["point_of_personal_privilege", ...]}. Missing keys fall back to app defaults.';

-- ---------------------------------------------------------------------------
-- Topics and the country matrix

create table committee_topics (
  id uuid primary key default gen_random_uuid(),
  committee_id uuid not null references committees(id) on delete cascade,
  position int not null default 0,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  created_at timestamptz default now()
);
create index committee_topics_committee on committee_topics(committee_id, position);

create table delegations (
  id uuid primary key default gen_random_uuid(),
  committee_id uuid not null references committees(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  created_at timestamptz default now(),
  unique (committee_id, name)
);

alter table committee_topics enable row level security;
create policy "committee members read topics" on committee_topics for select using (is_committee_member(committee_id));
create policy "org admins manage topics" on committee_topics for all
  using (is_org_admin_of_committee(committee_id) and not committee_conference_is_archived(committee_id))
  with check (is_org_admin_of_committee(committee_id) and not committee_conference_is_archived(committee_id));
create policy "org admins read topics" on committee_topics for select using (is_org_admin_of_committee(committee_id));

alter table delegations enable row level security;
create policy "committee members read the matrix" on delegations for select using (is_committee_member(committee_id));
create policy "org admins manage the matrix" on delegations for all
  using (is_org_admin_of_committee(committee_id) and not committee_conference_is_archived(committee_id))
  with check (is_org_admin_of_committee(committee_id) and not committee_conference_is_archived(committee_id));
create policy "org admins read the matrix" on delegations for select using (is_org_admin_of_committee(committee_id));

-- ---------------------------------------------------------------------------
-- Registration. Public sign-ups are inserted by the server (service role)
-- only while conferences.registration_open is true; only org admins read them.

create type registration_status as enum ('pending', 'assigned', 'declined');

create table registrations (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references conferences(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 254),
  school text,
  committee_preferences uuid[] not null default '{}',
  delegation_preferences text,
  experience text,
  status registration_status not null default 'pending',
  assigned_committee_id uuid references committees(id) on delete set null,
  assigned_delegation text,
  created_at timestamptz default now(),
  unique (conference_id, email)
);

alter table registrations enable row level security;
create policy "org admins manage registrations" on registrations for all
  using (is_org_admin_of_conference(conference_id) and not conference_is_archived(conference_id))
  with check (is_org_admin_of_conference(conference_id) and not conference_is_archived(conference_id));
create policy "org admins read registrations" on registrations for select using (is_org_admin_of_conference(conference_id));

-- ---------------------------------------------------------------------------
-- Notes between delegates (or to the chair). Chairs can read every note in
-- their committee, as at most conferences, and can hold one back.

create type note_status as enum ('sent', 'held');

create table notes (
  id uuid primary key default gen_random_uuid(),
  committee_id uuid not null references committees(id) on delete cascade,
  from_user_id uuid not null references users(id) on delete cascade,
  -- null: to the chair
  to_user_id uuid references users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 600),
  status note_status not null default 'sent',
  created_at timestamptz default now()
);
create index notes_committee on notes(committee_id, created_at desc);

alter table notes enable row level security;
create policy "delegates read their own notes" on notes for select
  using (is_committee_member(committee_id) and (from_user_id = current_app_user_id() or (to_user_id = current_app_user_id() and status = 'sent')));
create policy "delegates send notes" on notes for insert
  with check (
    from_user_id = current_app_user_id()
    and is_committee_member(committee_id)
    and (to_user_id is null or exists (select 1 from committee_members m where m.committee_id = notes.committee_id and m.user_id = notes.to_user_id))
    and not committee_conference_is_archived(committee_id)
  );
create policy "chairs read and hold notes" on notes for all
  using (is_committee_chair(committee_id) and not committee_conference_is_archived(committee_id));
create policy "chairs read notes" on notes for select using (is_committee_chair(committee_id));

-- ---------------------------------------------------------------------------
-- Working papers, draft resolutions and amendments, written by delegates.

create type submission_kind as enum ('working_paper', 'draft_resolution', 'amendment');
create type submission_status as enum ('submitted', 'approved', 'returned', 'introduced');

create table submissions (
  id uuid primary key default gen_random_uuid(),
  committee_id uuid not null references committees(id) on delete cascade,
  submitted_by uuid not null references users(id) on delete cascade,
  kind submission_kind not null,
  title text not null check (char_length(title) between 1 and 200),
  body text check (char_length(body) <= 60000),
  link text,
  sponsors text[] not null default '{}',
  signatories text[] not null default '{}',
  status submission_status not null default 'submitted',
  chair_comment text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index submissions_committee on submissions(committee_id, created_at desc);

alter table submissions enable row level security;
create policy "members read approved papers and their own" on submissions for select
  using (is_committee_member(committee_id) and (status in ('approved', 'introduced') or submitted_by = current_app_user_id()));
create policy "delegates submit papers" on submissions for insert
  with check (submitted_by = current_app_user_id() and is_committee_member(committee_id) and status = 'submitted' and not committee_conference_is_archived(committee_id));
create policy "delegates revise papers until approved" on submissions for update
  using (submitted_by = current_app_user_id() and status in ('submitted', 'returned') and not committee_conference_is_archived(committee_id))
  with check (submitted_by = current_app_user_id() and status = 'submitted');
create policy "chairs review papers" on submissions for all
  using (is_committee_chair(committee_id) and not committee_conference_is_archived(committee_id));
create policy "chairs read papers" on submissions for select using (is_committee_chair(committee_id));
create policy "org admins read papers" on submissions for select using (is_org_admin_of_committee(committee_id));

-- ---------------------------------------------------------------------------
-- Awards (given by chairs, visible to delegates once the secretariat publishes)
-- and feedback (from delegates, read only by the secretariat).

create table awards (
  id uuid primary key default gen_random_uuid(),
  committee_id uuid not null references committees(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  user_id uuid references users(id) on delete set null,
  delegation text,
  citation text,
  created_by uuid references users(id),
  created_at timestamptz default now()
);

alter table awards enable row level security;
create policy "chairs manage awards" on awards for all
  using (is_committee_chair(committee_id) and not committee_conference_is_archived(committee_id))
  with check (is_committee_chair(committee_id) and not committee_conference_is_archived(committee_id));
create policy "chairs read awards" on awards for select using (is_committee_chair(committee_id));
create policy "org admins manage awards" on awards for all
  using (is_org_admin_of_committee(committee_id) and not committee_conference_is_archived(committee_id))
  with check (is_org_admin_of_committee(committee_id) and not committee_conference_is_archived(committee_id));
create policy "org admins read awards" on awards for select using (is_org_admin_of_committee(committee_id));
create policy "members read published awards" on awards for select
  using (is_committee_member(committee_id) and (select awards_published from conferences where id = committee_conference_id(committee_id)));

create type feedback_about as enum ('chair', 'committee', 'conference');

create table feedback (
  id uuid primary key default gen_random_uuid(),
  committee_id uuid not null references committees(id) on delete cascade,
  from_user_id uuid not null references users(id) on delete cascade,
  about feedback_about not null,
  rating int not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 2000),
  created_at timestamptz default now(),
  unique (committee_id, from_user_id, about)
);

alter table feedback enable row level security;
create policy "members give feedback once per topic" on feedback for insert
  with check (from_user_id = current_app_user_id() and is_committee_member(committee_id) and not committee_conference_is_archived(committee_id));
create policy "members read their own feedback" on feedback for select using (from_user_id = current_app_user_id());
create policy "org admins read feedback" on feedback for select using (is_org_admin_of_committee(committee_id));

-- Live updates for the floor.
alter publication supabase_realtime add table notes, submissions;
