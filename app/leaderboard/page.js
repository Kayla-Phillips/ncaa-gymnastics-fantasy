'use client';
// Weekly and season standings. Tap a player to see their lineup (visible after lock).
import { useEffect, useState } from 'react';
import Header from '@/components/Header';
import { loadBoard } from '@/lib/data';
import { EVENTS, EVENT_NAMES, COUNTING, rank } from '@/supabase/functions/_shared/scoring.js';

const f3 = (n) => Number(n).toFixed(3);

export default function LeaderboardPage() {
  const [board, setBoard] = useState(null);
  const [view, setView] = useState('week');
  const [open, setOpen] = useState(null);
  const [error, setError] = useState('');
  // useEffect runs after the page first draws: the place to fetch data in a client component.
  const [updated, setUpdated] = useState(null);
  // Scores sync from RTN every 15 minutes during meets, so re-check every minute while you watch.
  // setInterval is plain JS; the returned cleanup function stops it when you leave the page.
  useEffect(() => {
    const load = () => loadBoard().then((b) => { setBoard(b); setUpdated(new Date()); }).catch((e) => setError(e.message));
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, []);

  if (error) return <><Header title="Leaderboard" /><p className="toast">{error}</p></>;
  if (!board) return <Header title="Leaderboard" />;
  if (!board.week) return <><Header title="Leaderboard" /><p className="muted">No results yet. Check back after the first lock.</p></>;

  const season = rank(board.season, 'points');
  return (
    <>
      <Header title="Leaderboard" />
      <div className="seg two">
        <button aria-selected={view === 'week'} onClick={() => setView('week')}>Week {board.week.rtn_week}</button>
        <button aria-selected={view === 'season'} onClick={() => setView('season')}>Season</button>
      </div>

      {view === 'week' ? (
        <div className="stack tight">
          <p className="bubble">{banter(board.rows)}</p>
          {updated && <p className="muted small">Live after lock · checked {updated.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</p>}
          {board.rows.map((r) => (
            <div key={r.user_id} className="card flush">
              <button className="player" aria-expanded={open === r.user_id} onClick={() => setOpen(open === r.user_id ? null : r.user_id)}>
                <span className="place">{r.place}</span>
                <span className="avatar sm" style={{ background: r.color }}>{r.name.slice(0, 2).toUpperCase()}</span>
                <span className="grow">{r.name}</span>
                <span className="right"><b className="num">{f3(r.total)}</b><span className="muted small">+{r.points} pts</span></span>
              </button>
              {open === r.user_id && <Breakdown r={r} best={board.best} names={board.names} />}
            </div>
          ))}
          <p className="muted small">Tap a player to see their lineup.</p>
        </div>
      ) : (
        <div className="stack tight">
          <p className="muted">Placement points: 1st gets one point per player, 2nd one fewer, and so on. Ties share a place and the next place is skipped.</p>
          {season.map((r) => (
            <div key={r.user_id} className="card player">
              <span className="place">{r.place}</span>
              <span className="avatar sm" style={{ background: r.color }}>{r.name.slice(0, 2).toUpperCase()}</span>
              <span className="grow">{r.name}<span className="muted small">{r.weeks} of {board.weeksPlayed} weeks played</span></span>
              <b className="num big">{r.points}</b>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function banter(rows) {
  const top = rows.filter((r) => r.place === 1).map((r) => r.name);
  const tens = [...rows].sort((a, b) => b.breakdown.tens - a.breakdown.tens)[0];
  const noAA = rows.filter((r) => !r.breakdown.aa).map((r) => r.name);
  return [
    top.length > 1 ? `${top.join(' and ')} tie for the week.` : `${top[0]} takes the week.`,
    tens?.breakdown.tens ? `${tens.name} had the most 10s (${tens.breakdown.tens}).` : '',
    noAA.length ? `${noAA.join(', ')}: your captain sat out AA.` : '',
  ].filter(Boolean).join(' ');
}

function Breakdown({ r, best, names }) {
  const b = r.breakdown;
  return (
    <div className="breakdown">
      <table>
        <thead><tr><th>Team</th><th>AA</th><th>10s</th><th>Predictions</th></tr></thead>
        <tbody><tr><td>{f3(b.team)}</td><td>{b.aa ? f3(b.aa) : '0 (no AA)'}</td><td>+{b.tenBonus.toFixed(2)}</td><td>+{b.propPoints.toFixed(2)}</td></tr></tbody>
      </table>
      {r.lineup ? (
        <>
          <p className="muted small">AA captain: {names[r.lineup.captain_id] ?? 'none'}</p>
          {EVENTS.map((ev) => {
            // Highest first; anyone who hasn't competed yet sinks to the bottom.
            const picks = (r.lineup.picks[ev] ?? []).map((id) => ({ id, v: best[id]?.[ev] })).sort((a, z) => (z.v ?? -1) - (a.v ?? -1));
            // The scores outside the top 5 (and anyone who didn't compete) are dropped.
            const counted = new Set([...picks].filter((p) => p.v != null).sort((a, z) => z.v - a.v).slice(0, COUNTING).map((p) => p.id));
            return (
              <div key={ev} className="event">
                <div className="row"><b>{EVENT_NAMES[ev]}</b><b className="num">{f3(b.events[ev])}</b></div>
                {picks.map((p) => (
                  <div key={p.id} className={`row small ${counted.has(p.id) ? '' : 'dropped'}`}>
                    <span>{names[p.id] ?? p.id}</span><span className="num">{p.v != null ? f3(p.v) : '—'}</span>
                  </div>
                ))}
              </div>
            );
          })}
          <p className="muted small">Struck-through scores don&apos;t count.</p>
        </>
      ) : <p className="muted small">Lineups show after lock.</p>}
    </div>
  );
}
