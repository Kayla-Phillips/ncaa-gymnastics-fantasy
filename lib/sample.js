// Demo mode data: invented gymnasts and friends, used until Supabase keys are set.
import { bestScores, weeklyScore, rank, placementPoints, EVENTS } from '@/supabase/functions/_shared/scoring.js';

export const me = { user_id: 'kp', name: 'Kayla', color: '#C4B5FD', is_admin: true };
const FRIENDS = [me, { user_id: 'mr', name: 'Maya', color: '#F0997B' }, { user_id: 'jd', name: 'Jordan', color: '#97C459' },
  { user_id: 'sj', name: 'Sam', color: '#5DCAA5' }, { user_id: 'pp', name: 'Priya', color: '#85B7EB' }];

const TEAMS = { 1: 'Oklahoma', 2: 'LSU', 3: 'Florida', 4: 'Utah', 5: 'UCLA', 6: 'Alabama' };
const FIRST = ['Ava', 'Brooke', 'Camila', 'Dani', 'Emma', 'Faith', 'Gabi', 'Hannah', 'Isla', 'Jada', 'Kendall', 'Lucy', 'Mia', 'Nora', 'Olivia', 'Paige', 'Quinn', 'Riley'];
const LAST = ['Thompson', 'Ellis', 'Reyes', 'Brooks', 'Lin', 'Morgan', 'Santos', 'Price', 'Grant', 'Moore', 'Hayes', 'Park', 'Cole', 'Diaz', 'Ward', 'Fox', 'Hart', 'Lane'];
const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 100003; return h; };
const fake = (id, ev, salt) => { const h = hash(id + ev + salt); return h % 17 === 0 ? 10 : 9.6 + (h % 16) * 0.025; };

const gymnasts = FIRST.map((f, i) => {
  const id = 100 + i, aa = i % 3 === 0;
  const avg = Object.fromEntries(EVENTS.map((e) => [e, Number(fake(id, e, 'avg').toFixed(3))]));
  if (aa) avg.aa = Number(EVENTS.reduce((t, e) => t + avg[e], 0).toFixed(3));
  return { id, name: `${f} ${LAST[i]}`, team_id: (i % 6) + 1, avg, competing: true };
});

const lockAt = new Date(Date.now() + 2 * 864e5);
lockAt.setHours(15, 0, 0, 0);
const meets = [
  { id: 1, label: 'Florida at Oklahoma', team_ids: [3, 1], starts_at: lockAt.toISOString() },
  { id: 2, label: 'Alabama at LSU', team_ids: [6, 2], starts_at: new Date(+lockAt + 1.5 * 36e5).toISOString() },
  { id: 3, label: 'Utah at UCLA', team_ids: [4, 5], starts_at: new Date(+lockAt + 27 * 36e5).toISOString() },
];
const props = [
  ...meets.map((m) => ({ id: m.id, kind: 'meet_winner', meet_id: m.id, label: m.label })),
  { id: 10, kind: 'over_under', stat: 'tens', label: 'Number of 10s this week', line: 6.5 },
  { id: 11, kind: 'over_under', stat: 'top_team_score', label: 'Highest team score this week', line: 197.825 },
];

const KEY = 'demo-lineup';
const ids = (start) => [0, 1, 2, 3, 4, 5].map((k) => gymnasts[(start + k) % gymnasts.length].id); // 6 in a row = 6 different schools
const defaultLineup = { picks: { vt: ids(0).slice(0, 5), ub: ids(1), bb: ids(2), fx: ids(4) }, captain_id: 100, prop_answers: { 1: '3' } };

export function loadWeek() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch {}
  // Until you change something, demo mode acts like it copied last week's lineup.
  return { week: { id: 3, rtn_week: 3, lock_at: lockAt.toISOString(), locked: false }, meets, teams: TEAMS, gymnasts, props, lineup: saved ?? defaultLineup, copied: !saved };
}
export function saveLineup(lineup) {
  try { localStorage.setItem(KEY, JSON.stringify(lineup)); } catch {}
}

export function loadBoard() {
  // Last week: everyone's lineup scored with the real rules.
  const scoreRows = gymnasts.map((g) => ({ gymnast_id: g.id, ...Object.fromEntries(EVENTS.map((e) => [e, fake(g.id, e, 'wk2')])), aa: g.avg.aa ? Number(EVENTS.reduce((t, e) => t + fake(g.id, e, 'wk2'), 0).toFixed(3)) : null }));
  const best = bestScores(scoreRows);
  const settled = [{ id: 1, answer: '1' }, { id: 2, answer: '2' }, { id: 10, answer: 'over' }];
  const lineups = FRIENDS.map((f, i) => ({ user_id: f.user_id, picks: Object.fromEntries(EVENTS.map((e, ei) => [e, ids(i * 2 + ei)])), captain_id: gymnasts[(i * 3) % gymnasts.length].id, prop_answers: { 1: '1', 2: i % 2 ? '2' : '6', 10: i % 3 ? 'over' : 'under' } }));
  const ranked = rank(lineups.map((l) => ({ ...l, breakdown: weeklyScore(l, best, settled) })).map((r) => ({ ...r, total: r.breakdown.total })), 'total');
  const rows = ranked.map((r) => ({ ...FRIENDS.find((f) => f.user_id === r.user_id), ...r, points: placementPoints(r.place, ranked.length), lineup: r }));
  const season = FRIENDS.map((f, i) => ({ ...f, points: rows.find((r) => r.user_id === f.user_id).points + [4, 5, 1, 2, 3][i], weeks: 2 }));
  return { weeks: [{ id: 2, rtn_week: 2 }], week: { id: 2, rtn_week: 2 }, rows, best, names: Object.fromEntries(gymnasts.map((g) => [g.id, g.name])), season, weeksPlayed: 2 };
}
