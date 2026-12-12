'use client';
// Lineup: pick 6 per event, top 5 count.
import { useState } from 'react';
import Header from '@/components/Header';
import { useLeague } from '@/components/League';
import { EVENTS, EVENT_NAMES, PICKS_PER_EVENT, pickError } from '@/supabase/functions/_shared/scoring.js';

export default function LineupPage() {
  const { data, update } = useLeague();
  // useState is React's way to keep a value between renders; changing it re-draws the page.
  // In plain JS you'd keep a variable and update the DOM yourself.
  const [ev, setEv] = useState('vt');
  const [q, setQ] = useState('');
  const [team, setTeam] = useState('all');
  const [msg, setMsg] = useState('');
  if (!data) return <Header />;

  const { lineup, gymnasts, teams, week } = data;
  const byId = Object.fromEntries(gymnasts.map((g) => [g.id, g]));
  const mine = lineup.picks[ev] ?? [];
  const evName = EVENT_NAMES[ev].toLowerCase();

  const add = (g) => {
    const err = pickError(lineup.picks, ev, g, (id) => byId[id]?.team_id);
    setMsg(err ?? '');
    if (!err) update({ picks: { ...lineup.picks, [ev]: [...mine, g.id] } });
  };
  const remove = (id) => { setMsg(''); update({ picks: { ...lineup.picks, [ev]: mine.filter((x) => x !== id) } }); };

  const pool = gymnasts
    .filter((g) => !mine.includes(g.id) && (team === 'all' || g.team_id === Number(team)) && g.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (b.avg[ev] ?? 0) - (a.avg[ev] ?? 0));
  const avg = (g) => (g.avg[ev] != null ? Number(g.avg[ev]).toFixed(3) : 'no scores yet');

  return (
    <>
      <Header />
      <div className="seg" role="tablist">
        {EVENTS.map((e) => (
          <button key={e} role="tab" aria-selected={e === ev} onClick={() => { setEv(e); setMsg(''); }}>{e.toUpperCase()}</button>
        ))}
      </div>

      <div className="row baseline">
        <h2>Your {evName} lineup</h2>
        <span className="muted small">{mine.length} of {PICKS_PER_EVENT} · top 5 count</span>
      </div>
      <ol className="slots">
        {/* JSX: {...} drops JavaScript into the markup. .map() returns one <li> per item. */}
        {Array.from({ length: PICKS_PER_EVENT }, (_, i) => {
          const g = byId[mine[i]];
          return (
            <li key={i}>
              {g ? (
                <button className="card pick" onClick={() => remove(g.id)} disabled={week.locked} aria-label={`Remove ${g.name}`}>
                  <span className="muted">{i + 1}</span>
                  <span className="grow"><b>{g.name}</b><span className="muted small">{teams[g.team_id]} · {avg(g)}</span></span>
                  {!week.locked && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>}
                </button>
              ) : (
                <div className="open"><span>{i + 1}</span>Open spot. {week.locked ? 'Scores nothing.' : 'Add someone below.'}</div>
              )}
            </li>
          );
        })}
      </ol>
      {msg && <p className="toast" role="status">{msg}</p>}

      {!week.locked && (
        <section className="stack">
          <div className="row baseline"><h2>Add gymnasts</h2><span className="muted small">teams competing this week</span></div>
          <label htmlFor="pool-q" className="muted small">Search by name</label>
          <input id="pool-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Camila" autoComplete="off" />
          <div className="chips">
            {[['all', 'All'], ...Object.entries(teams)].map(([id, name]) => (
              <button key={id} aria-pressed={team === id} onClick={() => setTeam(id)}>{name}</button>
            ))}
          </div>
          <span className="muted small">Sorted by season average on {evName}</span>
          <ul className="list">
            {pool.map((g) => (
              <li key={g.id}>
                <button onClick={() => add(g)} aria-label={`Add ${g.name}`}>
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
