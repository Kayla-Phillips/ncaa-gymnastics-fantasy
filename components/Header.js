'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLeague } from './League';
import { enablePush, pushState } from '@/lib/push';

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
        <div className="links">
          {me.is_admin && <Link href="/admin/">Admin</Link>}
          <span className="avatar" style={{ background: me.color }}>{me.name.slice(0, 2).toUpperCase()}</span>
        </div>
      </div>
      {w && !title && <p className="muted">{w.locked ? `Locked ${pt(w.lock_at)}` : `Locks ${pt(w.lock_at)}, when the first meet starts`}</p>}
      {status && !title && <p className="status" role="status">{status}</p>}
      {!title && <Reminders me={me} />}
      {demo && <p className="muted small">Demo mode: sample data, saved only in this browser.</p>}
    </header>
  );
}

function Reminders({ me }) {
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');
  // pushState reads browser-only things (navigator, localStorage), so check it after the first render.
  useEffect(() => setState(pushState()), []);
  if (state === 'install') return <p className="muted small">For lock reminders on iPhone: tap Share, then Add to Home Screen, and open the app from there.</p>;
  if (state !== 'off') return null;
  return (
    <>
      <button className="link" onClick={() => enablePush(me).then(setState).catch((e) => setError(e.message))}>
        Turn on reminders: picks open, and 2 hours before lock
      </button>
      {error && <p className="status">Couldn&apos;t turn on reminders: {error}</p>}
    </>
  );
}
