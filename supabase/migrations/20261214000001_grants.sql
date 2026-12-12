-- New Supabase projects don't expose tables to the API until you grant access.
-- Signed-in users get table access, but RLS policies still decide which rows they can see or change.
-- The service role (used only by our Edge Functions) gets everything.
grant usage on schema public to authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated, service_role;
