'use client';
import { useLeague } from './League';

const PT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
export const pt = (iso) => (iso ? PT.format(new Date(iso)) : 'time not set');

// `title` comes in as a prop: React's version of passing an argument to a function.
export default function Header({ title }) {
  const { me, data, status, demo } = useLeague();
  const w = data?.week;
  return (
    <header className="head">
      <div className="row">
        <h1>{title ?? (w ? `Week ${w.rtn_week}` : 'Off season')}</h1>
        <span className="avatar" style={{ background: me.color }}>{me.name.slice(0, 2).toUpperCase()}</span>
      </div>
      {w && !title && <p className="muted">{w.locked ? `Locked ${pt(w.lock_at)}` : `Locks ${pt(w.lock_at)}, when the first meet starts`}</p>}
      {status && !title && <p className="status" role="status">{status}</p>}
      {demo && <p className="muted small">Demo mode: sample data, saved only in this browser.</p>}
    </header>
  );
}
