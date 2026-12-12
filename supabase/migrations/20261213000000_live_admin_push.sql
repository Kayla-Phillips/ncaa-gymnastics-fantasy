-- Live scoring, admin page and reminders.

alter table meets add column synced_at timestamptz;                 -- last RTN fetch, for live polling
alter table weeks add column open_notified_at timestamptz;          -- "picks are open" push sent
alter table weeks add column reminder_notified_at timestamptz;      -- "2 hours to lock" push sent

-- The admin page manages invites.
create policy "admin manages invites" on invites for all using (is_admin()) with check (is_admin());
