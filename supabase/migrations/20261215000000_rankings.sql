-- National rankings from RTN, replaced by the sync about once a day.
-- kind 'team': id = team id. kind 'vt'/'ub'/'bb'/'fx'/'aa': id = gymnast id (RTN keeps gymnast ids
-- across seasons). Before the new season has rankings these are last season's final ones; season says which.
create table rankings (
  kind text not null,
  id int not null,
  team_id int,
  rank int not null,
  season int not null,
  week int not null,
  synced_at timestamptz not null default now(),
  primary key (kind, id)
);
create index on rankings (team_id);

alter table rankings enable row level security;
create policy "members read" on rankings for select using (is_member());
grant select on rankings to authenticated;
grant all on rankings to service_role;
