// All game rules live here. Pure functions, no database: the website imports this
// file and so does the sync-rtn Edge Function, so scoring can never disagree.

export const EVENTS = ['vt', 'ub', 'bb', 'fx'];
export const EVENT_NAMES = { vt: 'Vault', ub: 'Bars', bb: 'Beam', fx: 'Floor' };
export const PICKS_PER_EVENT = 6;
export const COUNTING = 5;
export const MAX_PER_SCHOOL = 2;
export const TEN_BONUS = 0.5;
export const PROP_POINTS = 0.25;

// Work in thousandths so 9.925 + 9.9 never becomes 19.825000000000003.
const k = (v) => Math.round(Number(v) * 1000);
const unk = (n) => n / 1000;

// scoreRows: [{ gymnast_id, vt, ub, bb, fx, aa }], one per gymnast per meet this week.
// A gymnast who competes twice keeps her better score on each event (and her better AA).
export function bestScores(scoreRows) {
  const best = {};
  for (const row of scoreRows) {
    const b = (best[row.gymnast_id] ??= {});
    for (const ev of [...EVENTS, 'aa']) {
      const v = row[ev];
      if (v != null && (b[ev] == null || Number(v) > b[ev])) b[ev] = Number(v);
    }
  }
  return best;
}

// Top 5 of up to 6 picks. Picks who didn't compete add nothing.
export function eventTotal(ids, best, ev) {
  const scores = (ids ?? []).map((id) => best[id]?.[ev]).filter((v) => v != null).map(k);
  return unk(scores.sort((a, b) => b - a).slice(0, COUNTING).reduce((t, v) => t + v, 0));
}

// A 10 counts when she scores it on an event you picked her for, counting score or not.
export function countTens(picks, best) {
  let n = 0;
  for (const ev of EVENTS) for (const id of picks?.[ev] ?? []) if (best[id]?.[ev] === 10) n++;
  return n;
}

// prop: { id, kind: 'meet_winner' | 'over_under', answer }  answer is set once the result is known.
export function propsCorrect(props, answers) {
  return props.filter((p) => p.answer != null && answers?.[p.id] != null && String(answers[p.id]) === String(p.answer)).length;
}

// Over/under answer from the actual number. Equal to the line is a push: nobody gets it.
export function overUnder(actual, line) {
  if (actual == null || line == null || Number(actual) === Number(line)) return null;
  return Number(actual) > Number(line) ? 'over' : 'under';
}

// lineup: { picks: { vt: [ids], ... }, captain_id, prop_answers: { [propId]: answer } }
export function weeklyScore(lineup, best, props) {
  const events = Object.fromEntries(EVENTS.map((ev) => [ev, eventTotal(lineup.picks?.[ev], best, ev)]));
  const team = unk(EVENTS.reduce((t, ev) => t + k(events[ev]), 0));
  const aa = best[lineup.captain_id]?.aa ?? 0;
  const tens = countTens(lineup.picks, best);
  const correct = propsCorrect(props, lineup.prop_answers);
  const total = unk(k(team) + k(aa) + k(tens * TEN_BONUS) + k(correct * PROP_POINTS));
  return { events, team, aa, tens, tenBonus: tens * TEN_BONUS, propsCorrect: correct, propPoints: correct * PROP_POINTS, total };
}

// Ties stand and the next place is skipped: 1, 2, 2, 4.
export function rank(entries, key) {
  return entries
    .map((e) => ({ ...e, place: 1 + entries.filter((o) => k(o[key]) > k(e[key])).length }))
    .sort((a, b) => a.place - b.place);
}

// 1st gets N points (N = players that week), 2nd gets N-1, ...
export const placementPoints = (place, players) => players - place + 1;

// Returns an error message, or null when the pick is allowed.
export function pickError(picks, ev, gymnast, schoolOf) {
  const ids = picks?.[ev] ?? [];
  if (ids.includes(gymnast.id)) return `${gymnast.name} is already in your lineup.`;
  if (ids.length >= PICKS_PER_EVENT) return `Your ${EVENT_NAMES[ev].toLowerCase()} lineup is full. Remove someone first.`;
  const same = ids.filter((id) => schoolOf(id) === gymnast.team_id).length;
  if (same >= MAX_PER_SCHOOL) return `You already have ${MAX_PER_SCHOOL} gymnasts from that school on ${EVENT_NAMES[ev].toLowerCase()}.`;
  return null;
}

// Over/under line for the number of 10s: average of past weeks, landed on a .5 so there's no push.
export const tensLine = (pastCounts) =>
  pastCounts.length ? Math.floor(pastCounts.reduce((t, n) => t + n, 0) / pastCounts.length) + 0.5 : null;
