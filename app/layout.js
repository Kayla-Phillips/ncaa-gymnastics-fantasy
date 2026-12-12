// Next.js: layout.js wraps every page (like a shared header/footer you'd otherwise copy into
// each HTML file). Each folder under app/ with a page.js becomes a URL: app/aa/page.js -> /aa/.
import { DM_Sans, Sora } from 'next/font/google';
import { LeagueProvider } from '@/components/League';
import Nav from '@/components/Nav';
import './globals.css';

// next/font downloads the fonts at build time and serves them from our own site.
const body = DM_Sans({ subsets: ['latin'], variable: '--font-body' });
const display = Sora({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-display' });

// The manifest lets phones "install" the site to the home screen, which iPhones require for push.
const base = process.env.NEXT_PUBLIC_BASE_PATH || '';
export const metadata = {
  title: 'Gym fantasy',
  description: 'Our NCAA women’s gymnastics fantasy league',
  manifest: `${base}/manifest.webmanifest`,
  appleWebApp: { capable: true, title: 'Gym fantasy', statusBarStyle: 'default' },
};
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#6D28D9' };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable}`}>
      <body>
        <LeagueProvider>
          <div className="app">
            <main>{children}</main>
            <Nav />
          </div>
        </LeagueProvider>
      </body>
    </html>
  );
}
