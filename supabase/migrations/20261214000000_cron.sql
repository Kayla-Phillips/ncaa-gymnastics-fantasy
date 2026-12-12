-- Run sync-rtn and send-reminders every 15 minutes.
-- The anon key is public (it's also in the website); it only lets the call through to the function.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('sync-rtn', '*/15 * * * *', $$
  select net.http_post(url := 'https://ayvkerizeuwijnhhqdwv.supabase.co/functions/v1/sync-rtn',
    headers := '{"Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF5dmtlcml6ZXV3aWpuaGhxZHd2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwNTQ2MDEsImV4cCI6MjExMjYzMDYwMX0.4vef1D4pJLjlMH757_XhYfZevjBkSk1iV5sSQs6-W_w"}'::jsonb, timeout_milliseconds := 120000) $$);

select cron.schedule('send-reminders', '*/15 * * * *', $$
  select net.http_post(url := 'https://ayvkerizeuwijnhhqdwv.supabase.co/functions/v1/send-reminders',
    headers := '{"Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF5dmtlcml6ZXV3aWpuaGhxZHd2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwNTQ2MDEsImV4cCI6MjExMjYzMDYwMX0.4vef1D4pJLjlMH757_XhYfZevjBkSk1iV5sSQs6-W_w"}'::jsonb) $$);
