-- anon had insert/update/delete on every table, left over from a blanket
-- grant needed only so RLS policies (which subquery other tables, e.g. the
-- users policy referencing committee_members) don't hit "permission denied
-- for table X" during evaluation. RLS still blocks anon today since
-- current_app_user_id() resolves to null for an unauthenticated request and
-- null never equals anything — but there's no legitimate anonymous write
-- path anywhere in the app, so this is unused attack surface that would
-- become a real hole the moment any policy is loosened later. Anonymous
-- reads (e.g. a future public display-mode route) go through a service-role
-- server component instead, so select isn't needed by anon either.

revoke insert, update, delete on all tables in schema public from anon;

alter default privileges in schema public
  revoke insert, update, delete on tables from anon;
