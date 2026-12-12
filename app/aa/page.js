'use client';
// AA captain: one gymnast whose all-around score is added to your total.
import { useState } from 'react';
import Header from '@/components/Header';
import { useLeague } from '@/components/League';

export default function AAPage() {
  const { data, update } = useLeague();
  const [q, setQ] = useState('');
  if (!data) return <Header />;
  const { lineup, gymnasts, teams, week } = data;
  const cap = gymnasts.find((g) => g.id === lineup.captain_id);
  const list = gymnasts
    .filter((g) => g.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (b.avg.aa ?? 0) - (a.avg.aa ?? 0));
  const aa = (g) => (g.avg.aa != null ? Number(g.avg.aa).toFixed(3) : '');

  return (
    <>
      <Header />
      <div className="hero">
        <span className="small soft">Your AA captain</span>
        <strong>{cap ? cap.name : 'Not picked yet'}</strong>
        {cap && <span className="soft">{teams[cap.team_id]}{aa(cap) && ` · ${aa(cap)} AA avg`}</span>}
        <span className="small soft">Her all-around score is added to your total. If she doesn&apos;t compete AA this week, this slot scores 0. She can also be in your event lineups.</span>
      </div>
      {!week.locked && (
        <section className="stack">
          <div className="row baseline"><h2>Pick your captain</h2><span className="muted small">AA avg</span></div>
          <label htmlFor="aa-q" className="muted small">Search by name</label>
          <input id="aa-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Jada" autoComplete="off" />
          <ul className="list">
            {list.map((g) => (
              <li key={g.id}>
                <button aria-pressed={g.id === lineup.captain_id} onClick={() => update({ captain_id: g.id })}>
                  <span className="grow"><b>{g.name}</b><span className="small sub">{teams[g.team_id]}</span></span>
                  <span className="num">{aa(g)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
