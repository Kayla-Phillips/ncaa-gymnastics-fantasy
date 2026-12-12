<!-- impeccable:product-schema 1 -->
# Product: NCAA women's gymnastics fantasy league

## Platform
Web, phone-first, also comfortable on desktop. Installable to the home screen (PWA) so push notifications work on iPhone.

## Stack
Next.js on Vercel, Supabase (Postgres, Google sign-in, Edge Functions + cron). The builder knows HTML/CSS/JS and is learning Next.js: point out anything that differs from plain HTML/CSS/JS.

## Users
A handful of friends (about 2–8) playing a private league each week of the NCAA season. One of them (the admin) runs it. They check picks and live results on their phones, often during meets.

## Product purpose
Replace a Google Form + hand-scored spreadsheet. Players set a weekly lineup and answer a few props; the site pulls real scores and does all the math.

## Positioning
A private game among friends, not a public fantasy platform. Personality over polish: banter, avatars, inside jokes. Numbers still have to be fast to scan.

## Operating context
- Season runs January to April. One game per week (RTN week).
- Results come from the Road to Nationals JSON API (unofficial, unauthenticated) at `roadtonationals.com/api/women`. RTN posts scores quickly.
- Little admin time available: everything is automatic, with overrides.

## Capabilities and constraints

### Weekly lineup
- Pick 6 gymnasts per event (VT, UB, BB, FX); the top 5 count. Event totals sum to the team score.
- Open picks: players may pick the same gymnast. Max 2 gymnasts from one school per event.
- Pick pool: every gymnast on a top-50 team (national team ranking) competing that week. Team filters and gymnasts are ordered by national ranking (team, and per event), then season average.
- 1 AA captain: her AA score is added to the total. She may also appear in event lineups. No AA that week = 0.
- +0.5 for every 10.0 scored by any gymnast in the lineup, counting or not.
- A team that competes twice in a week: each gymnast gets her better score per event.
- Fewer than 6 of your picks compete on an event: empty spots score nothing.

### Weekly props (+0.25 each)
- Winner of each featured meet. Featured = every team in the meet ranked in the top 20, so quads count (current RTN rankings; before any 2027 rankings exist, last season's final rankings). The admin removes any they don't want before lock.
- Over/under: number of 10s this week; highest team score this week.
- Lines set automatically: 10s = average of the last 3 weeks, rounded to .5; top team score = last week's top score. Week 1 uses week 1 of the last 3 seasons (historical data, e.g. `tmorg46/ncaa_wag_scores`). Admin may edit before lock.

### Weekly total and lock
- Weekly total = team score + AA captain + 10 bonuses + props.
- One lock for everything, at the start time of the week's first meet (RTN schedule).

### Season
- Placement points each week: 1st = N (number of players), 2nd = N-1, … Ties stand, next places are skipped. Missing a week = 0.
- Weekly and season leaderboards. No tiebreakers.

### Data
- Pull results from RTN a few hours after each meet and again the next morning (corrections).
- Admin page to fix any score; CSV upload as backup (`meet_id, date, team, gymnast, VT, UB, BB, FX, AA`).
- Ask RTN for permission; cache results; a handful of requests per meet.

### Accounts and reminders
- Google sign-in.
- Web push notifications: when picks open, and 2 hours before lock.

## Brand commitments
Group-chat playful for the overall feel (friend avatars, banter lines); clean stats tables for score breakdowns. Follow Impeccable's anti-patterns: no gradient text, no emoji icons, no left accent bars on cards, no eyebrow labels, no cookie-cutter icon+heading card grids.

## Evidence on hand
- Two prior seasons run on a Google Form + spreadsheet.
- RTN API endpoints verified: `/yearweeks/{year}`, `/schedule/{year}/{week}` (only returns the current week), `/meetresults/{meet_id}`, `/gymnasts2/{year}/{team_id}`, `/currentweek/{year}`, rankings `/results/{year}/{week}/0/5` (teams) and `/results/{year}/{week}/1/{1-5}` (gymnasts on VT, UB, BB, FX, AA), `/finalresults/{year}` (final team ranking after the postseason).

## Product principles
1. Zero spreadsheet: the site does every calculation.
2. Fast on a phone mid-meet.
3. Automatic first, admin override second.
4. Fun beats feature count.

## Accessibility and inclusion
Text contrast 4.5:1 (large 3:1). 44px touch targets. Colours that carry meaning also differ in lightness. Works with reduced motion.
