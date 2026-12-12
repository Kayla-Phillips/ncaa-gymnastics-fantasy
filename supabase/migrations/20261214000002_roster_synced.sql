-- When the sync last fetched each team's roster (some teams have none posted yet).
alter table teams add column roster_synced_at timestamptz;
