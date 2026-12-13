'use client';
// Next.js: 'use client' marks code that runs in the browser (state, clicks, localStorage).
// Without it, Next.js treats a component as a "server component" that renders once at build time.

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { demo, getMe, loadWeek, saveLineup, signIn } from '@/lib/data';
import { usePathname } from 'next/navigation';

// React context: one shared copy of "who am I, which week, my lineup" for every page,
// loaded once in the layout instead of re-fetched on each page like separate HTML files would.
const League = createContext(null);
export const useLeague = () => useContext(League);

export function LeagueProvider({ children }) {
  const [me, setMe] = useState(undefined); // undefined = still loading, null = signed out
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('');
  const timer = useRef();
  const pathname = usePathname();

  useEffect(() => {
    getMe().then(async (m) => {
      setMe(m);
      if (m && !m.notInvited) setData(await loadWeek(m));
    }).catch((e) => setStatus(e.message));
    // No auth listener needed: after Google redirects back, supabase-js reads the session
    // from the URL before getSession() resolves, so getMe() already sees you signed in.
  }, []);

  // Changes save automatically, a moment after the last tap. Whatever is saved at lock counts.
  function update(change) {
    const lineup = { ...data.lineup, ...change };
    setData({ ...data, lineup, copied: false });
    setStatus('Saving…');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => saveLineup(me, data.week.id, lineup)
      .then(() => setStatus('Saved. Whatever is saved at lock is your entry.'))
      .catch((e) => setStatus(`Not saved: ${e.message}`)), 500);
  }

  // The privacy page must be readable without signing in (Google links to it).
  if (pathname.startsWith('/privacy')) return children;
  if (me === undefined) return <p className="center">Loading…</p>;
  if (me === null) return (
    <div className="center">
      <h1>Gym Fantasy</h1>
      <p>Sign in with the Google account you were invited with.</p>
      <button className="primary" onClick={signIn}>Sign in with Google</button>
    </div>
  );
  if (me.notInvited) return <p className="center">{me.email} isn&apos;t in the league yet. Ask the admin to invite you.</p>;
  return <League.Provider value={{ me, data, update, status, demo }}>{children}</League.Provider>;
}
