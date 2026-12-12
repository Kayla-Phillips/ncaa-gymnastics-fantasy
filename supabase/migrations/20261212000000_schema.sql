-- League schema. Run with `supabase db push`, or paste into the Supabase SQL editor.
-- Row Level Security (RLS) is what keeps this safe: the website talks to the database
-- directly from the browser, so these policies are the only thing stopping a friend
-- from editing someone else's lineup.

create table teams (id int primary key, name text not null);

create table gymnasts (
  id int primary key,               -- RTN gymnast id
  team_id int references teams,
  first_name text, last_name text,
  season int not null
);

create table weeks (
  id serial primary key,
  season int not null,
  rtn_week int not null,
  starts_on date, ends_on date,
  lock_at timestamptz,              -- start of the week's first meet; admin can edit
  unique (season, rtn_week)
);

create table meets (
  id int primary key,               -- RTN meet id
  week_id int references weeks,
  starts_at timestamptz,
  label text,                       -- "Ohio State at Kentucky"
  team_ids int[] default '{}',
  team_scores jsonb default '{}'    -- { "<team id>": 197.325 }
);

create table scores (
  meet_id int references meets,
  gymnast_id int references gymnasts,
  vt numeric, ub numeric, bb numeric, fx numeric, aa numeric,
  manual boolean default false,     -- set by the admin; the sync never overwrites it
  primary key (meet_id, gymnast_id)
);

create table props (
  id serial primary key,
  week_id int references weeks,
  kind text check (kind in ('meet_winner', 'over_under')),
  meet_id int references meets,     -- meet_winner only
  stat text check (stat in ('tens', 'top_team_score')),  -- over_under only
  label text not null,
  line numeric,
  answer text                       -- winning team id, or 'over' / 'under'; null until settled
);

create table members (
  user_id uuid primary key references auth.users on delete cascade,
  name text not null,
  color text default '#C4B5FD',
  is_admin boolean default false
);

-- Only invited Google accounts join the league. Add a row here, then they sign in.
create table invites (email text primary key, is_admin boolean default false);
alter table invites enable row level security;  -- no policies: only the SQL editor touches it

create function join_league() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into members (user_id, name, is_admin)
  select new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)), i.is_admin
  from invites i where lower(i.email) = lower(new.email);
  return new;
end $$;
create trigger on_signup after insert on auth.users for each row execute function join_league();

create table lineups (
  user_id uuid references members on delete cascade,
  week_id int references weeks,
  picks jsonb not null default '{"vt":[],"ub":[],"bb":[],"fx":[]}',
  captain_id int references gymnasts,
  prop_answers jsonb not null default '{}',
  updated_at timestamptz default now(),
  primary key (user_id, week_id)
);

create table results (              -- written by sync-rtn, read by the leaderboard
  user_id uuid references members on delete cascade,
  week_id int references weeks,
  breakdown jsonb not null,         -- output of weeklyScore()
  total numeric not null,
  place int not null,
  points int not null,
  primary key (user_id, week_id)
);

create table push_subscriptions (
  endpoint text primary key,
  user_id uuid references members on delete cascade,
  subscription jsonb not null
);

-- Season averages per event, used to sort the "Add gymnasts" list.
create view gymnast_averages with (security_invoker = true) as
select s.gymnast_id, g.team_id, w.season,
  round(avg(s.vt), 3) vt, round(avg(s.ub), 3) ub, round(avg(s.bb), 3) bb,
  round(avg(s.fx), 3) fx, round(avg(s.aa), 3) aa
from scores s join meets m on m.id = s.meet_id join weeks w on w.id = m.week_id
join gymnasts g on g.id = s.gymnast_id
group by s.gymnast_id, g.team_id, w.season;

create function is_member() returns boolean language sql stable security definer set search_path = public
  as $$ select exists (select 1 from members where user_id = auth.uid()) $$;
create function is_admin() returns boolean language sql stable security definer set search_path = public
  as $$ select exists (select 1 from members where user_id = auth.uid() and is_admin) $$;
create function is_locked(w int) returns boolean language sql stable security definer set search_path = public
  as $$ select coalesce((select now() >= lock_at from weeks where id = w), false) $$;

alter table teams enable row level security;
alter table gymnasts enable row level security;
alter table weeks enable row level security;
alter table meets enable row level security;
alter table scores enable row level security;
alter table props enable row level security;
alter table members enable row level security;
alter table lineups enable row level security;
alter table results enable row level security;
alter table push_subscriptions enable row level security;

-- Game data: members read, admin writes (the sync function uses the service key, which skips RLS).
do $$ declare t text; begin
  foreach t in array array['teams','gymnasts','weeks','meets','scores','props','results'] loop
    execute format('create policy "members read" on %I for select using (is_member())', t);
    execute format('create policy "admin writes" on %I for all using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

create policy "members read" on members for select using (is_member());
create policy "update own name" on members for update using (user_id = auth.uid()) with check (user_id = auth.uid() and is_admin = (select is_admin from members where user_id = auth.uid()));
create policy "admin manages" on members for all using (is_admin()) with check (is_admin());

-- Your own lineup any time; everyone else's only after lock.
create policy "read lineups" on lineups for select using (user_id = auth.uid() or (is_member() and is_locked(week_id)));
create policy "write own before lock" on lineups for insert with check (user_id = auth.uid() and is_member() and not is_locked(week_id));
create policy "edit own before lock" on lineups for update using (user_id = auth.uid() and not is_locked(week_id)) with check (user_id = auth.uid() and not is_locked(week_id));

create policy "own subscriptions" on push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid() and is_member());
