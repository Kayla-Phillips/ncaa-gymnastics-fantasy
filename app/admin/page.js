'use client';
// Admin tools: lock time, prop lines, featured meets, fixing scores, CSV upload, invites.
// The page only hides itself from non-admins; the database's RLS rules are what actually block them.
import { useEffect, useState } from 'react';
import Header, { pt } from '@/components/Header';
import { useLeague } from '@/components/League';
import { admin, demo, parseCsv, toCsv } from '@/lib/data';

// <input type="datetime-local"> wants "2027-01-08T16:00" in your own time zone.
const toLocalInput = (iso) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '');

export default function AdminPage() {
  const { me } = useLeague();
  const [a, setA] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false); // true while an action saves, so a second tap does nothing
  const reload = () => admin.load().then(setA).catch((e) => setMsg(e.message));
  useEffect(() => { if (!demo && me.is_admin) reload(); }, [me]);

  // Wrap every admin action: run it, show what happened, refresh the page's data.
  const run = (label, fn) => async (...args) => {
    if (busy) return;
    setBusy(true);
    setMsg(`${label}…`);
    try { const out = await fn(...args); setMsg(typeof out === 'string' ? out : `${label}: done`); await reload(); }
    catch (e) { setMsg(`${label} failed: ${e.message}`); }
    finally { setBusy(false); }
  };

  if (!me.is_admin) return <><Header title="Admin" /><p className="muted">Only the league admin can see this page.</p></>;
  if (demo) return <><Header title="Admin" /><p className="muted">Admin tools need the real backend. Finish the Supabase setup in the README, then come back.</p></>;
  if (!a) return <><Header title="Admin" />{msg && <p className="toast">{msg}</p>}</>;
  if (!a.week) return <><Header title="Admin" /><p className="muted">No current week. The sync creates weeks once the season schedule is on RTN.</p></>;

  const { week, meets, props, teams } = a;
  const featured = Object.fromEntries(props.filter((p) => p.kind === 'meet_winner').map((p) => [p.meet_id, p]));

  return (
    <>
      <Header title="Admin" />
      {msg && <p className="toast" role="status">{msg}</p>}

      <section className="card stack">
        <h2>Week {week.rtn_week}</h2>
        <form className="stack tight" onSubmit={(e) => { e.preventDefault(); run('Lock time saved', admin.setLock)(week.id, new Date(e.target.lock.value).toISOString()); }}>
          <label htmlFor="lock" className="muted small">Lock time (your time zone). Now: {pt(week.lock_at)}</label>
          <div className="row"><input id="lock" name="lock" type="datetime-local" defaultValue={toLocalInput(week.lock_at)} required /><button className="primary">Save</button></div>
        </form>
        <button className="secondary" onClick={run('Sync', async () => `Synced: ${(await admin.sync()).log?.join(', ') || 'nothing new'}`)}>Sync scores from RTN now</button>
      </section>

      <section className="card stack">
        <h2>Over/under lines</h2>
        {props.filter((p) => p.kind === 'over_under').map((p) => (
          <form key={p.id} className="row" onSubmit={(e) => { e.preventDefault(); run('Line saved', admin.setLine)(p.id, Number(e.target.line.value)); }}>
            <label htmlFor={`line-${p.id}`} className="grow small">{p.label}{p.answer && <span className="muted"> · settled: {p.answer}</span>}</label>
            <input id={`line-${p.id}`} name="line" type="number" step="0.025" defaultValue={p.line ?? ''} required style={{ width: 110 }} />
            <button className="secondary">Save</button>
          </form>
        ))}
      </section>

      <section className="card stack">
        <h2>Featured meets</h2>
        <p className="muted small">Auto-picked when every team in the meet is top 20. Tap to add or remove.</p>
        <ul className="list">
          {meets.filter((m) => m.team_ids.length >= 2).map((m) => (
            <li key={m.id}>
              <button aria-pressed={!!featured[m.id]} disabled={busy} onClick={featured[m.id] ? run('Removed', admin.unfeature).bind(null, featured[m.id].id) : run('Featured', admin.feature).bind(null, week.id, m)}>
                <span className="grow"><span>{m.team_ids.map((t) => teams[t]).join(' vs ')}</span><span className="small sub">{pt(m.starts_at)}</span></span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <ScoreEditor meets={meets} teams={teams} run={run} />
      <Invites invites={a.invites} members={a.members} run={run} />
    </>
  );
}

function ScoreEditor({ meets, teams, run }) {
  const [meetId, setMeetId] = useState('');
  const [rows, setRows] = useState(null);
  const meet = meets.find((m) => String(m.id) === meetId);
  const open = async (id) => { setMeetId(id); setRows(null); const m = meets.find((x) => String(x.id) === id); if (m) setRows(await admin.meetSheet(m)); };
  const edit = (i, ev, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [ev]: v, dirty: true } : r)));

  // Downloads work on a normal website: build a file in memory and click a hidden link.
  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: `meet-${meetId}.csv` }).click();
    URL.revokeObjectURL(url);
  };
  const upload = async (file) => {
    const parsed = parseCsv(await file.text()).filter((r) => r.gymnast_id);
    await run(`Uploaded ${parsed.length} rows`, admin.saveScores)(meet.id, parsed);
    open(meetId);
  };

  return (
    <section className="card stack">
      <h2>Fix scores</h2>
      <p className="muted small">Saved scores are marked manual, so the RTN sync won&apos;t overwrite them. Run a sync afterward to update results.</p>
      <label htmlFor="meet" className="muted small">Meet</label>
      <select id="meet" value={meetId} onChange={(e) => open(e.target.value)}>
        <option value="">Choose a meet</option>
        {meets.map((m) => <option key={m.id} value={m.id}>{m.team_ids.map((t) => teams[t]).join(', ') || m.label}</option>)}
      </select>
      {meet && !rows && <p className="muted small">Loading…</p>}
      {rows && (
        <>
          <div className="row wrap">
            <button className="secondary" onClick={download}>Download CSV template</button>
            <label className="secondary file">Upload CSV<input type="file" accept=".csv,text/csv" onChange={(e) => e.target.files[0] && upload(e.target.files[0])} /></label>
          </div>
          <div className="scroll">
            <table className="sheet">
              <thead><tr><th>Gymnast</th><th>VT</th><th>UB</th><th>BB</th><th>FX</th><th>AA</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.gymnast_id}>
                    <td>{r.name}<span className="muted small"> {teams[r.team_id]}</span></td>
                    {['vt', 'ub', 'bb', 'fx', 'aa'].map((ev) => (
                      <td key={ev}><input aria-label={`${r.name} ${ev}`} inputMode="decimal" value={r[ev] ?? ''} onChange={(e) => edit(i, ev, e.target.value)} /></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="primary" onClick={async () => { await run('Scores saved', admin.saveScores)(meet.id, rows.filter((r) => r.dirty)); open(meetId); }}>
            Save {rows.filter((r) => r.dirty).length} changed
          </button>
        </>
      )}
    </section>
  );
}

function Invites({ invites, members, run }) {
  const [email, setEmail] = useState('');
  const joined = new Set(members.map((m) => m.name));
  return (
    <section className="card stack">
      <h2>League</h2>
      <p className="muted small">{members.length} joined: {[...joined].join(', ')}</p>
      <form className="row" onSubmit={(e) => { e.preventDefault(); run('Invited', admin.invite)(email, false); setEmail(''); }}>
        <label htmlFor="invite" className="sr-only">Gmail address to invite</label>
        <input id="invite" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="friend@gmail.com" required className="grow" />
        <button className="primary">Invite</button>
      </form>
      <ul className="list">
        {invites.map((i) => (
          <li key={i.email} className="row pad">
            <span className="grow small">{i.email}{i.is_admin && ' · admin'}</span>
            {!i.is_admin && <button className="secondary" onClick={() => confirm(`Remove ${i.email}? If they've joined, their lineups and results are deleted too.`) && run('Removed', admin.uninvite)(i.email)}>Remove</button>}
          </li>
        ))}
      </ul>
      <p className="muted small">No email is sent: send them the link. They sign in with that Google account and join, even if they tried before you invited them.</p>
    </section>
  );
}
