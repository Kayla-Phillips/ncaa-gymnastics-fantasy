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
export async function loadWeek(me) {
  if (demo) return sample.loadWeek();
  const season = seasonOf();
  const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
  const week = must(await supabase.from('weeks').select('*').eq('season', season).gte('ends_on', today).order('rtn_week').limit(1).maybeSingle());
  if (!week) return null;
  const meets = must(await supabase.from('meets').select('*').eq('week_id', week.id).order('starts_at'));
  const teamIds = [...new Set(meets.flatMap((m) => m.team_ids))];
  const [teams, gyms, avgs, props, mine] = await Promise.all([
    supabase.from('teams').select('*').in('id', teamIds).then(must),
    supabase.from('gymnasts').select('*').eq('season', season).in('team_id', teamIds).then(must),
    supabase.from('gymnast_averages').select('*').eq('season', season).in('team_id', teamIds).then(must),
    supabase.from('props').select('*').eq('week_id', week.id).order('id').then(must),
    supabase.from('lineups').select('*').eq('week_id', week.id).eq('user_id', me.user_id).maybeSingle().then(must),
  ]);
  const avgOf = Object.fromEntries(avgs.map((a) => [a.gymnast_id, a]));
  return {
    week: { ...week, locked: week.lock_at && Date.now() >= Date.parse(week.lock_at) },
    meets,
    teams: Object.fromEntries(teams.map((t) => [t.id, t.name])),
    gymnasts: gyms.map((g) => ({ id: g.id, name: fullName(g), team_id: g.team_id, avg: avgOf[g.id] ?? {} })),
    props,
    lineup: mine ?? EMPTY,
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
