// Every database read and write the pages make. With no Supabase keys it serves sample data
// instead, so the site works on GitHub Pages before the backend exists.
import { supabase } from './supabase';
import { bestScores, EVENTS } from '@/supabase/functions/_shared/scoring.js';
import * as sample from './sample';

export const demo = !supabase;
const must = ({ data, error }) => { if (error) throw error; return data; };
const EMPTY = { picks: { vt: [], ub: [], bb: [], fx: [] }, captain_id: null, prop_answers: {} };
const seasonOf = (d = new Date()) => (d.getMonth() >= 7 ? d.getFullYear() + 1 : d.getFullYear());
const fullName = (g) => `${g.first_name} ${g.last_name}`;

// Supabase returns at most 1,000 rows per request, so bigger reads come in pages.
// `make` builds the query fresh each time; it needs an .order() so pages don't overlap.
async function all(make) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const page = must(await make().range(from, from + 999));
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

export async function signIn() {
  // GitHub Pages serves us under /<repo>/, so send Google back to that path, not the domain root.
  await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/' } });
}
export const signOut = () => supabase.auth.signOut();

export async function getMe() {
  if (demo) return sample.me;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const member = must(await supabase.from('members').select('*').eq('user_id', session.user.id).maybeSingle());
  return member ?? { notInvited: true, email: session.user.email };
}

// The week you're picking for: the first one that hasn't ended.
async function currentWeek() {
  const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
  const week = must(await supabase.from('weeks').select('*').eq('season', seasonOf()).gte('ends_on', today).order('rtn_week').limit(1).maybeSingle());
  return week && { ...week, locked: !!week.lock_at && Date.now() >= Date.parse(week.lock_at) };
}

export async function loadWeek(me) {
  if (demo) return sample.loadWeek();
  const season = seasonOf();
  const week = await currentWeek();
  if (!week) return null;
  const meets = must(await supabase.from('meets').select('*').eq('week_id', week.id).order('starts_at'));
  const teamIds = [...new Set(meets.flatMap((m) => m.team_ids))];
  const [teams, gyms, avgs, props, mine, rankRows] = await Promise.all([
    supabase.from('teams').select('*').in('id', teamIds).then(must),
    all(() => supabase.from('gymnasts').select('*').eq('season', season).in('team_id', teamIds).order('id')),
    all(() => supabase.from('gymnast_averages').select('*').eq('season', season).in('team_id', teamIds).order('gymnast_id')),
    supabase.from('props').select('*').eq('week_id', week.id).order('id').then(must),
    supabase.from('lineups').select('*').eq('week_id', week.id).eq('user_id', me.user_id).maybeSingle().then(must),
    all(() => supabase.from('rankings').select('kind,id,rank,season').in('team_id', teamIds).order('kind').order('id')),
  ]);
  // No lineup yet this week? Start from your latest one. (The sync job also saves this copy
  // before lock, so you have a score even if you never open the site.)
  let lineup = mine, copied = false;
  if (!lineup) {
    const last = must(await supabase.from('lineups').select('picks,captain_id').eq('user_id', me.user_id).lt('week_id', week.id).order('week_id', { ascending: false }).limit(1).maybeSingle());
    lineup = last ? { ...EMPTY, ...last } : EMPTY;
    copied = !!last;
  }

  // Picks whose team isn't competing this week still show (they just score nothing).
  const have = new Set(gyms.map((g) => g.id));
  const missing = [...EVENTS.flatMap((e) => lineup.picks[e] ?? []), lineup.captain_id].filter((id) => id && !have.has(id));
  const others = missing.length ? must(await supabase.from('gymnasts').select('*').in('id', missing)) : [];
  const otherTeams = others.length ? must(await supabase.from('teams').select('*').in('id', others.map((g) => g.team_id))) : [];

  const avgOf = Object.fromEntries(avgs.map((a) => [a.gymnast_id, a]));
  // ranks.team[teamId] and ranks.vt[gymnastId] etc.: national rank, missing = unranked.
  const ranks = {};
  for (const r of rankRows) (ranks[r.kind] ??= {})[r.id] = r.rank;
  const toGymnast = (competing) => (g) => ({ id: g.id, name: fullName(g), team_id: g.team_id, avg: avgOf[g.id] ?? {}, competing });
  return {
    week,
    meets,
    teams: Object.fromEntries([...teams, ...otherTeams].map((t) => [t.id, t.name])),
    gymnasts: [...gyms.map(toGymnast(true)), ...others.map(toGymnast(false))],
    props,
    lineup,
    copied,
    ranks,
    rankSeason: rankRows[0]?.season ?? null,
  };
}

export async function saveLineup(me, weekId, lineup) {
  if (demo) return sample.saveLineup(lineup);
  must(await supabase.from('lineups').upsert({ user_id: me.user_id, week_id: weekId, ...lineup, updated_at: new Date().toISOString() }));
}

// Leaderboard for one week (the latest with results by default) plus season standings.
export async function loadBoard(weekId) {
  if (demo) return sample.loadBoard();
  const season = seasonOf();
  const weeks = must(await supabase.from('weeks').select('id,rtn_week').eq('season', season).order('rtn_week'));
  const results = must(await supabase.from('results').select('*').in('week_id', weeks.map((w) => w.id)));
  const members = must(await supabase.from('members').select('user_id,name,color'));
  const byUser = Object.fromEntries(members.map((m) => [m.user_id, m]));
  const playedWeeks = weeks.filter((w) => results.some((r) => r.week_id === w.id));
  const week = playedWeeks.find((w) => w.id === weekId) ?? playedWeeks.at(-1);

  let rows = [], best = {}, names = {};
  if (week) {
    const lineups = must(await supabase.from('lineups').select('*').eq('week_id', week.id));
    const ids = [...new Set(lineups.flatMap((l) => [...EVENTS.flatMap((e) => l.picks[e] ?? []), l.captain_id]).filter(Boolean))];
    const meetIds = must(await supabase.from('meets').select('id').eq('week_id', week.id)).map((m) => m.id);
    const [scoreRows, gyms] = await Promise.all([
      supabase.from('scores').select('*').in('meet_id', meetIds).in('gymnast_id', ids).then(must),
      supabase.from('gymnasts').select('*').in('id', ids).then(must),
    ]);
    best = bestScores(scoreRows);
    names = Object.fromEntries(gyms.map((g) => [g.id, fullName(g)]));
    rows = results.filter((r) => r.week_id === week.id).sort((a, b) => a.place - b.place)
      .map((r) => ({ ...r, ...byUser[r.user_id], lineup: lineups.find((l) => l.user_id === r.user_id) }));
  }
  return { weeks: playedWeeks, week, rows, best, names, season: seasonTotals(results, byUser), weeksPlayed: playedWeeks.length };
}

export function seasonTotals(results, byUser) {
  const totals = {};
  for (const r of results) {
    const t = (totals[r.user_id] ??= { ...byUser[r.user_id], user_id: r.user_id, points: 0, weeks: 0 });
    t.points += r.points;
    t.weeks += 1;
  }
  return Object.values(totals);
}

// ---------- Admin (the database only allows these for members with is_admin) ----------

export const admin = {
  async load() {
    const week = await currentWeek();
    if (!week) return { week: null };
    const [meets, props, invites, members] = await Promise.all([
      supabase.from('meets').select('*').eq('week_id', week.id).order('starts_at').then(must),
      supabase.from('props').select('*').eq('week_id', week.id).order('id').then(must),
      supabase.from('invites').select('*').order('email').then(must),
      supabase.from('members').select('*').order('name').then(must),
    ]);
    const teams = must(await supabase.from('teams').select('*').in('id', [...new Set(meets.flatMap((m) => m.team_ids))]));
    return { week, meets, props, invites, members, teams: Object.fromEntries(teams.map((t) => [t.id, t.name])) };
  },
  setLock: (weekId, iso) => supabase.from('weeks').update({ lock_at: iso }).eq('id', weekId).then(must),
  setLine: (propId, line) => supabase.from('props').update({ line }).eq('id', propId).then(must),
  feature: (weekId, m) => supabase.from('props').insert({ week_id: weekId, kind: 'meet_winner', meet_id: m.id, label: m.label }).then(must),
  unfeature: (propId) => supabase.from('props').delete().eq('id', propId).then(must),
  invite: (email, is_admin) => supabase.from('invites').upsert({ email: email.trim().toLowerCase(), is_admin }).then(must),
  uninvite: (email) => supabase.from('invites').delete().eq('email', email).then(must),

  // Everyone on the teams in a meet, with whatever scores we have for them.
  async meetSheet(meet) {
    const gyms = must(await supabase.from('gymnasts').select('*').eq('season', seasonOf()).in('team_id', meet.team_ids).order('team_id').order('last_name'));
    const scores = must(await supabase.from('scores').select('*').eq('meet_id', meet.id));
    const byG = Object.fromEntries(scores.map((s) => [s.gymnast_id, s]));
    return gyms.map((g) => ({ gymnast_id: g.id, name: fullName(g), team_id: g.team_id, ...pickScores(byG[g.id]) }));
  },
  // Manual scores are marked so the RTN sync never overwrites them.
  saveScores: (meetId, rows) => supabase.from('scores').upsert(rows.map((r) => ({ meet_id: meetId, gymnast_id: r.gymnast_id, ...pickScores(r), manual: true }))).then(must),
  // Re-pull from RTN, settle props and recompute results right now instead of waiting for the cron.
  sync: () => supabase.functions.invoke('sync-rtn').then(({ data, error }) => { if (error) throw error; return data; }),
};

const pickScores = (r) => Object.fromEntries(['vt', 'ub', 'bb', 'fx', 'aa'].map((e) => [e, r?.[e] === '' || r?.[e] == null ? null : Number(r[e])]));

// Minimal CSV: header row, commas, no quoted commas (names never need them here).
export function parseCsv(text) {
  const [head, ...lines] = text.trim().split(/\r?\n/).map((l) => l.split(',').map((c) => c.trim()));
  const cols = head.map((h) => h.toLowerCase());
  return lines.filter((l) => l.some(Boolean)).map((l) => Object.fromEntries(cols.map((c, i) => [c, l[i] ?? ''])));
}
export const toCsv = (rows) => ['gymnast_id,name,vt,ub,bb,fx,aa', ...rows.map((r) => [r.gymnast_id, r.name, r.vt ?? '', r.ub ?? '', r.bb ?? '', r.fx ?? '', r.aa ?? ''].join(','))].join('\n');
