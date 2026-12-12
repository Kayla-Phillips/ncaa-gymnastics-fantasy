// Supabase Edge Function: pulls schedule, rosters and scores from Road to Nationals,
// then settles props and writes weekly results. A cron job calls it every 15 minutes
// (see README). Plain JavaScript in a .ts file is fine: Deno runs both.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { bestScores, weeklyScore, rank, placementPoints, overUnder, tensLine } from '../_shared/scoring.js';

const RTN = 'https://www.roadtonationals.com/api/women';
const HOUR = 3600e3;
const get = async (path) => {
  const r = await fetch(`${RTN}/${path}`, { headers: { 'User-Agent': 'friends-fantasy-league (a few requests per meet)' } });
  if (!r.ok) throw new Error(`RTN ${path}: ${r.status}`);
  return r.json();
};
const num = (v) => (v == null || v === '' ? null : Number(v));
const seasonFor = (d) => (d.getUTCMonth() >= 7 ? d.getUTCFullYear() + 1 : d.getUTCFullYear());
const addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);

// RTN lists start times in Eastern time. Convert '2027-01-08' + '19:00:00' ET to UTC.
function etToIso(d, t) {
  const guess = new Date(`${d}T${t || '19:00:00'}Z`);
  const asEt = new Date(guess.toLocaleString('en-US', { timeZone: 'America/New_York' }));
  const asUtc = new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(guess.getTime() + (asUtc.getTime() - asEt.getTime())).toISOString();
}

// RTN's rankings for one season, from its latest ranked week, or null if it has none yet.
// results/{season}/{week}/0/5 = team rankings; .../1/{1-5} = gymnasts on VT, UB, BB, FX, AA.
async function fetchRankings(season) {
  const { week, max } = await get(`currentweek/${season}`);
  const wk = Number(week) === 100 ? Number(max) : Number(week) - 1; // 100 = season over
  if (!(wk >= 1)) return null;
  // A finished season's teams use RTN's Final ranking (postseason finish), not the last regular-season week.
  const final = Number(week) === 100 ? ((await get(`finalresults/${season}`)).data ?? []).map((t) => ({ tid: t.team_id, rank: parseInt(t.rank, 10) })) : [];
  const teams = final.length ? final : (await get(`results/${season}/${wk}/0/5`)).data ?? [];
  if (!teams.length) return null;
  const rows = new Map(teams.map((t) => [`team:${t.tid}`, { kind: 'team', id: t.tid, team_id: t.tid, rank: t.rank, season, week: wk }]));
  for (const [i, kind] of ['vt', 'ub', 'bb', 'fx', 'aa'].entries()) {
    for (const g of (await get(`results/${season}/${wk}/1/${i + 1}`)).data ?? []) {
      rows.set(`${kind}:${g.gid}`, { kind, id: g.gid, team_id: g.tid, rank: g.rank, season, week: wk });
    }
  }
  return [...rows.values()];
}

Deno.serve(async () => {
  // Report what went wrong instead of a bare 500, so the admin page and cron logs say why.
  try { return await sync(); } catch (e) { console.error(e); return Response.json({ ok: false, error: e.message ?? String(e) }, { status: 500 }); }
});

async function sync() {
  const db = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
  const must = ({ data, error }) => { if (error) throw error; return data; };
  // Supabase returns at most 1,000 rows per request; a week's scores can pass that, so read them in pages.
  const all = async (make) => {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const page = must(await make().range(from, from + 999));
      rows.push(...page);
      if (page.length < 1000) return rows;
    }
  };
  const now = Date.now();
  const season = seasonFor(new Date());
  const log = [];

  // 1. Weeks. RTN's `date` is the Monday after the week ends.
  const rtnWeeks = await get(`yearweeks/${season}`);
  must(await db.from('weeks').upsert(
    rtnWeeks.map((w) => ({ season, rtn_week: w.wk, starts_on: addDays(w.date, -7), ends_on: addDays(w.date, -1) })),
    { onConflict: 'season,rtn_week', ignoreDuplicates: false },
  ));
  const weeks = must(await db.from('weeks').select('*').eq('season', season).order('rtn_week'));
  const cur = weeks.find((w) => w.rtn_week === rtnWeeks.find((x) => x.current)?.wk);
  if (!cur) return Response.json({ ok: true, note: 'no current week (off season)' });
  const prev = weeks.find((w) => w.rtn_week === cur.rtn_week - 1);

  // 2. The season's meets. RTN's schedule endpoint returns the whole season whatever week you ask for,
  // so each meet goes in the week its date falls in. One upsert keeps dates and labels current.
  const sched = Object.values(await get(`schedule/${season}/${cur.rtn_week}`)).flatMap((day) => day.meets ?? []);
  const weekOf = (d) => weeks.find((w) => w.starts_on <= d && d <= w.ends_on)?.id ?? null;
  // Neutral-site meets (e.g. the SFM Collegiate Quad) have no home team; use the meet's name instead.
  const label = (m) => (m.home_teams ? `${m.away_teams} at ${m.home_teams}` : `${m.meet_desc || 'Meet'}: ${m.away_teams}`);
  must(await db.from('meets').upsert(sched.map((m) => ({ id: m.meet_id, week_id: weekOf(m.d), starts_at: etToIso(m.d, m.time), label: label(m) }))));

  // 2b. National rankings (team, and each event for gymnasts), refreshed about once a day: 6 requests.
  // Until this season has rankings, last season's final ones stand in.
  const lastRank = must(await db.from('rankings').select('synced_at').limit(1).maybeSingle());
  if (!lastRank || Date.parse(lastRank.synced_at) < now - 20 * HOUR) {
    const rows = (await fetchRankings(season)) ?? (await fetchRankings(season - 1));
    if (rows) {
      must(await db.from('rankings').delete().neq('kind', ''));
      must(await db.from('rankings').insert(rows));
      log.push(`rankings: ${rows[0].season} week ${rows[0].week}`);
    }
  }

  // 3. Results. Fetch a meet when it's new (to learn team ids), while it's live (every run, ~15 min),
  // and once more the next morning for score corrections. That keeps it to a few requests per meet.
  // shortcut: cap RTN calls per run so one run stays inside Edge Function limits; the next run (15 min) picks up the rest.
  let budget = 12, rosterBudget = 15;
  const weekIds = [cur.id, prev?.id].filter(Boolean);
  const meets = must(await db.from('meets').select('*').in('week_id', weekIds));
  const manual = new Set(must(await db.from('scores').select('meet_id,gymnast_id').eq('manual', true)).map((s) => `${s.meet_id}:${s.gymnast_id}`));
  for (const m of meets) {
    const started = Date.parse(m.starts_at), synced = m.synced_at ? Date.parse(m.synced_at) : 0;
    const live = started < now && now < started + 5 * HOUR;
    const nextMorning = now > started + 12 * HOUR && now < started + 36 * HOUR && synced < started + 12 * HOUR;
    if (m.synced_at && !live && !nextMorning) continue; // never fetched yet = needs team ids
    if (budget-- <= 0) { log.push('more meets next run'); break; }
    const res = await get(`meetresults/${m.id}`);
    must(await db.from('teams').upsert(res.teams.map((t) => ({ id: t.tid, name: t.tname }))));
    const rows = res.scores.flat().filter((s) => s?.gid);
    if (rows.length) {
      must(await db.from('gymnasts').upsert(rows.map((s) => ({ id: s.gid, team_id: s.team_id, first_name: s.first_name, last_name: s.last_name, season }))));
      const scores = rows
        .map((s) => ({ meet_id: m.id, gymnast_id: s.gid, vt: num(s.vault), ub: num(s.bars), bb: num(s.beam), fx: num(s.floor), aa: num(s.all_around) }))
        .filter((s) => !manual.has(`${s.meet_id}:${s.gymnast_id}`));
      must(await db.from('scores').upsert(scores));
    }
    const team_scores = Object.fromEntries(res.teams.filter((t) => t.tscore != null).map((t) => [t.tid, Number(t.tscore)]));
    must(await db.from('meets').update({ team_ids: res.teams.map((t) => t.tid), team_scores, synced_at: new Date().toISOString() }).eq('id', m.id));
    log.push(`meet ${m.id}: ${rows.length} scores`);
  }

  // 4. Rosters, so the pick list exists before meets happen. Re-checked weekly (rosters change,
  // and some teams post theirs late).
  const teamIds = [...new Set(must(await db.from('meets').select('team_ids').eq('week_id', cur.id)).flatMap((m) => m.team_ids))];
  const stale = must(await db.from('teams').select('id,roster_synced_at').in('id', teamIds))
    .filter((t) => !t.roster_synced_at || Date.parse(t.roster_synced_at) < now - 7 * 24 * HOUR);
  for (const t of stale) {
    if (rosterBudget-- <= 0) { log.push('more rosters next run'); break; }
    const { gymnasts } = await get(`gymnasts2/${season}/${t.id}`);
    if (gymnasts?.length) must(await db.from('gymnasts').upsert(gymnasts.map((g) => ({ id: g.id, team_id: t.id, first_name: g.fname, last_name: g.lname, season }))));
    must(await db.from('teams').update({ roster_synced_at: new Date().toISOString() }).eq('id', t.id));
  }

  // 5. Lock time = first meet's start, unless the admin already set one.
  const curMeets = must(await db.from('meets').select('*').eq('week_id', cur.id).order('starts_at'));
  if (!cur.lock_at && curMeets[0]) must(await db.from('weeks').update({ lock_at: curMeets[0].starts_at }).eq('id', cur.id));

  // 5b. Anyone without a lineup this week gets a copy of their latest one, so they always score.
  const lockAt = cur.lock_at ?? curMeets[0]?.starts_at;
  if (lockAt && now < Date.parse(lockAt)) {
    const members = must(await db.from('members').select('user_id'));
    const have = new Set(must(await db.from('lineups').select('user_id').eq('week_id', cur.id)).map((l) => l.user_id));
    for (const { user_id } of members.filter((m) => !have.has(m.user_id))) {
      const last = must(await db.from('lineups').select('picks,captain_id').eq('user_id', user_id).lt('week_id', cur.id).order('week_id', { ascending: false }).limit(1).maybeSingle());
      if (last) must(await db.from('lineups').insert({ user_id, week_id: cur.id, ...last }));
    }
  }

  // 6. This week's props, created once.
  const seasonMeets = must(await db.from('meets').select('id,week_id,team_scores').in('week_id', weeks.map((w) => w.id)));
  if (!must(await db.from('props').select('id').eq('week_id', cur.id)).length) {
    // Featured = every team in the meet is ranked top 20 (quads count too).
    const top20 = new Set(must(await db.from('rankings').select('id').eq('kind', 'team').lte('rank', 20)).map((r) => r.id));
    const featured = curMeets.filter((m) => m.team_ids.length >= 2 && m.team_ids.every((t) => top20.has(t)));
    const pastWeeks = weeks.filter((w) => w.rtn_week < cur.rtn_week).slice(-3);
    const tensPerWeek = [];
    for (const w of pastWeeks) {
      const ids = seasonMeets.filter((m) => m.week_id === w.id).map((m) => m.id);
      const s = ids.length ? await all(() => db.from('scores').select('vt,ub,bb,fx').in('meet_id', ids).order('meet_id').order('gymnast_id')) : [];
      if (s.length) tensPerWeek.push(s.reduce((n, r) => n + ['vt', 'ub', 'bb', 'fx'].filter((e) => Number(r[e]) === 10).length, 0));
    }
    const lastTop = Math.max(0, ...seasonMeets.filter((m) => m.week_id === prev?.id).flatMap((m) => Object.values(m.team_scores ?? {})));
    must(await db.from('props').insert([
      ...featured.map((m) => ({ week_id: cur.id, kind: 'meet_winner', meet_id: m.id, label: m.label })),
      // Week 1 has no history: lines stay empty until the admin fills them (or the history import runs).
      { week_id: cur.id, kind: 'over_under', stat: 'tens', label: 'Number of 10s this week', line: tensLine(tensPerWeek) },
      { week_id: cur.id, kind: 'over_under', stat: 'top_team_score', label: 'Highest team score this week', line: lastTop || null },
    ]));
    log.push(`props: ${featured.length} featured meets`);
  }

  // 7. Settle props and write results for weeks that have locked.
  for (const w of [prev, cur].filter((x) => x?.lock_at && Date.parse(x.lock_at) <= now)) {
    const wMeets = must(await db.from('meets').select('*').eq('week_id', w.id));
    const scoreRows = wMeets.length ? await all(() => db.from('scores').select('*').in('meet_id', wMeets.map((m) => m.id)).order('meet_id').order('gymnast_id')) : [];
    const props = must(await db.from('props').select('*').eq('week_id', w.id));
    const weekOver = now > Date.parse(`${w.ends_on}T23:59:59-08:00`);
    for (const p of props) {
      let answer = null;
      const m = wMeets.find((x) => x.id === p.meet_id);
      if (p.kind === 'meet_winner' && m && Object.keys(m.team_scores ?? {}).length === m.team_ids.length) {
        answer = Object.entries(m.team_scores).sort((a, b) => b[1] - a[1])[0][0];
      } else if (p.kind === 'over_under' && weekOver) {
        const actual = p.stat === 'tens'
          ? scoreRows.reduce((n, r) => n + ['vt', 'ub', 'bb', 'fx'].filter((e) => Number(r[e]) === 10).length, 0)
          : Math.max(...wMeets.flatMap((x) => Object.values(x.team_scores ?? {})));
        answer = overUnder(actual, p.line);
      }
      if (answer !== p.answer) { p.answer = answer; must(await db.from('props').update({ answer }).eq('id', p.id)); }
    }
    const lineups = must(await db.from('lineups').select('*').eq('week_id', w.id));
    const best = bestScores(scoreRows);
    const ranked = rank(lineups.map((l) => ({ user_id: l.user_id, s: weeklyScore(l, best, props) })).map((x) => ({ ...x, total: x.s.total })), 'total');
    if (ranked.length) must(await db.from('results').upsert(ranked.map((r) => ({
      user_id: r.user_id, week_id: w.id, breakdown: r.s, total: r.total, place: r.place, points: placementPoints(r.place, ranked.length),
    }))));
    log.push(`week ${w.rtn_week}: ${ranked.length} results`);
  }

  return Response.json({ ok: true, log });
}
