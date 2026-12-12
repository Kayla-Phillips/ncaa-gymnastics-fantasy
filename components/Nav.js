'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

// Next.js: <Link> instead of <a>. It swaps the page in place without a full reload,
// so the layout (and the data loaded in it) stays put. It also adds basePath for you.
const TABS = [
  ['/', 'Lineup', 'M4 6h16M4 12h16M4 18h10'],
  ['/aa/', 'AA', 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z'],
  ['/props/', 'Props', 'M9 11l3 3 8-8M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9'],
  ['/leaderboard/', 'Leaderboard', 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3'],
];

export default function Nav() {
  const path = usePathname();
  return (
    <nav className="tabs">
      {TABS.map(([href, label, icon]) => (
        <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
          {label}
        </Link>
      ))}
    </nav>
  );
}
