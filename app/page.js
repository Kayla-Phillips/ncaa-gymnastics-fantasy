'use client';
// Lineup: 6 per event (top 5 count) plus one AA captain, all on one page.
import { useState } from 'react';
import Header from '@/components/Header';
import { useLeague } from '@/components/League';
import { EVENTS, EVENT_NAMES, PICKS_PER_EVENT, pickError } from '@/supabase/functions/_shared/scoring.js';

const TABS = [...EVENTS, 'aa'];

export default function LineupPage() {
  const { data, update } = useLeague();
  // useState is React's way to keep a value between renders; changing it re-draws the page.
  // In plain JS you'd keep a variable and update the DOM yourself.
  const [ev, setEv] = useState('vt');
  const [q, setQ] = useState('');
  const [team, setTeam] = useState('all');
  const [msg, setMsg] = useState('');
  if (!data) return <Header />;

  const { lineup, gymnasts, teams, week, ranks = {}, rankSeason } = data;
  const byId = Object.fromEntries(gymnasts.map((g) => [g.id, g]));
  const isAA = ev === 'aa';
  const evName = isAA ? 'AA' : EVENT_NAMES[ev].toLowerCase();
  const mine = isAA ? [lineup.captain_id].filter(Boolean) : lineup.picks[ev] ?? [];
  const avg = (g) => (g.avg[ev] != null ? Number(g.avg[ev]).toFixed(3) : 'no scores yet');
  const sub = (g) => `${teams[g.team_id] ?? 'Unknown team'} · ${g.competing ? avg(g) : 'not competing this week'}`;

  const add = (g) => {
    if (isAA) { setMsg(''); return update({ captain_id: g.id }); }
    const err = pickError(lineup.picks, ev, g, (id) => byId[id]?.team_id);
    setMsg(err ?? '');
    if (!err) update({ picks: { ...lineup.picks, [ev]: [...mine, g.id] } });
  };
  const remove = (id) => {
    setMsg('');
    update(isAA ? { captain_id: null } : { picks: { ...lineup.picks, [ev]: mine.filter((x) => x !== id) } });
  };

  // National rank first (unranked go last), then season average, then name.
  const rankOn = (kind, id) => ranks[kind]?.[id] ?? Infinity;
  // Only the top 50 teams are pickable (no team rankings loaded = no limit).
  const TOP_TEAMS = 50;
  const pickable = (teamId) => !ranks.team || rankOn('team', teamId) <= TOP_TEAMS;
  const pool = gymnasts
    .filter((g) => g.competing && pickable(g.team_id) && !mine.includes(g.id) && (team === 'all' || g.team_id === Number(team)) && g.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => rankOn(ev, a.id) - rankOn(ev, b.id) || (b.avg[ev] ?? 0) - (a.avg[ev] ?? 0) || a.name.localeCompare(b.name));
  const teamChips = Object.entries(teams)
    .filter(([id]) => pickable(id) && gymnasts.some((g) => g.competing && g.team_id === Number(id)))
    .sort(([a, an], [b, bn]) => rankOn('team', a) - rankOn('team', b) || an.localeCompare(bn));
  const rankNote = rankSeason && rankSeason !== week.season ? `${rankSeason} final ranking` : 'national ranking';
  const slots = isAA ? 1 : PICKS_PER_EVENT;

  return (
    <>
      <Header />
      {data.copied && !week.locked && <p className="note">Copied from last week so you always have a score. Change anything before lock.</p>}
      <div className="seg five" role="tablist">
        {TABS.map((e) => (
          <button key={e} role="tab" aria-selected={e === ev} onClick={() => { setEv(e); setMsg(''); }}>{e.toUpperCase()}</button>
        ))}
      </div>

      <div className="row baseline">
        <h2>{isAA ? 'Your AA captain' : `Your ${evName} lineup`}</h2>
        <span className="muted small">{isAA ? 'her AA score is added' : `${mine.length} of ${PICKS_PER_EVENT} · top 5 count`}</span>
      </div>
      <ol className="slots">
        {/* JSX: {...} drops JavaScript into the markup. .map() returns one <li> per item. */}
        {Array.from({ length: slots }, (_, i) => {
          const g = byId[mine[i]];
          return (
            <li key={i}>
              {g ? (
                <button className={`card pick ${g.competing ? '' : 'out'}`} onClick={() => remove(g.id)} disabled={week.locked} aria-label={`Remove ${g.name}`}>
                  <span className="muted">{i + 1}</span>
                  <span className="grow"><b>{g.name}</b><span className="small sub">{sub(g)}</span></span>
                  {!week.locked && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>}
                </button>
              ) : (
                <div className="open"><span>{i + 1}</span>Open spot. {week.locked ? 'Scores nothing.' : 'Add someone below.'}</div>
              )}
            </li>
          );
        })}
      </ol>
      {isAA && <p className="muted small">If she doesn&apos;t compete AA this week, this slot scores 0. She can also be in your event lineups.</p>}
      {msg && <p className="toast" role="status">{msg}</p>}

      {!week.locked && (
        <section className="stack">
          <div className="row baseline"><h2>{isAA ? 'Pick your captain' : 'Add gymnasts'}</h2><span className="muted small">top {TOP_TEAMS} teams competing this week</span></div>
          <label htmlFor="pool-q" className="muted small">Search by name</label>
          <input id="pool-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Camila" autoComplete="off" />
          <div className="chips">
            {[['all', 'All'], ...teamChips].map(([id, name]) => (
              <button key={id} aria-pressed={team === id} onClick={() => setTeam(id)}>{name}</button>
            ))}
          </div>
          <span className="muted small">Sorted by {rankNote} on {evName}, then season average</span>
          <ul className="list">
            {pool.map((g) => (
              <li key={g.id}>
                <button onClick={() => add(g)} aria-label={isAA ? `Make ${g.name} captain` : `Add ${g.name}`}>
                  <span className="grow"><span>{g.name}</span><span className="muted small">{teams[g.team_id]}</span></span>
                  <span className="num">{avg(g)}</span>
                  <span className="plus" aria-hidden="true">+</span>
                </button>
              </li>
            ))}
            {!pool.length && <li className="muted pad">No one matches. Try another name or team.</li>}
          </ul>
        </section>
      )}
    </>
  );
}
