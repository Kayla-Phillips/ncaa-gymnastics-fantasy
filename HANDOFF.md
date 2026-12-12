# Handoff (2026-12-12)

Read this, then PRODUCT.md (all game rules) and README.md (setup). Kayla knows HTML/CSS/JS and is learning
Next.js: point out anything that differs from plain HTML/CSS/JS as you work.

## Where things are
- Repo: github.com/Kayla-Phillips/ncaa-gymnastics-fantasy (public). Every push to main runs tests, builds, deploys.
- Live site: https://kayla-phillips.github.io/ncaa-gymnastics-fantasy/ (Next.js static export, basePath = repo name)
- Supabase project "NCAA Fantasy Gymnastics", ref `ayvkerizeuwijnhhqdwv`. The repo folder is linked (`supabase link`).
  - CLI needs `--remote` on db commands and `--yes` on anything that changes the hosted project; read-only queries:
    `supabase db query --remote --read-only "select ..."`
  - Migrations in `supabase/migrations/` are all applied (schema, live/admin/push, cron, grants, roster_synced_at).
  - Functions deployed: `sync-rtn`, `send-reminders` (deploy with `supabase functions deploy <name> --use-api --yes`).
  - pg_cron runs both every 15 min. Secrets set: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
  - Invites: kaylaphillips505@gmail.com (admin). Others get invited from the Admin page.
- GitHub Actions variables set: SUPABASE_URL, SUPABASE_ANON_KEY (legacy anon JWT), VAPID_PUBLIC_KEY.
- `.env.local` (gitignored) points local `npm run dev` at the real backend.

## Data loaded
Season 2027 weeks; all 386 meets assigned to weeks by date; week 1 = 26 meets, lock Fri Jan 8 4:00 PM PT;
1,517 gymnasts. Week 1 props: 0 featured meets, 2 over/unders with no lines (admin sets them).

## In progress: Google sign-in (Kayla is doing this)
Google Cloud project "Gym fantasy" -> Google Auth Platform. Publishing needs the Branding page:
- App name: Gym fantasy; support email: her Gmail; no logo (a logo triggers Google verification)
- Application home page: https://kayla-phillips.github.io/ncaa-gymnastics-fantasy/
- Privacy policy: https://kayla-phillips.github.io/ncaa-gymnastics-fantasy/privacy/ (public page, added this session)
- Authorized domains: `kayla-phillips.github.io` and `ayvkerizeuwijnhhqdwv.supabase.co`
Then: Audience -> Publish app. Clients -> Web app, redirect URI
`https://ayvkerizeuwijnhhqdwv.supabase.co/auth/v1/callback`. Paste client ID/secret into Supabase
Authentication -> Providers -> Google. URL Configuration: Site URL = live site; redirect URLs =
`https://kayla-phillips.github.io/ncaa-gymnastics-fantasy/**` and `http://localhost:3000/**`.

## Never tested yet (check these first once sign-in works)
1. Signing in end to end (join_league trigger creates the members row from the invite).
2. Saving a lineup through RLS; lineup copy from last week (sync step 5b).
3. Admin page against real data (lock time, lines, featured meets, score editor, CSV, invites, sync button).
4. Push: subscribe on a phone (iPhone must add to home screen first) and `send-reminders` with npm:web-push in Deno.
5. Leaderboard with real results (needs a locked week; first real one is Jan 8).

## Known gaps / ideas
- No RTN rankings endpoint found; "top 15" = best season-average team scores from synced meets. Week 1 has no
  data, so admin picks featured meets. Kayla wanted last season's final rankings used when the new season has none.
- Week-1 over/under lines should come from week 1 of the last 3 seasons (e.g. GitHub dataset
  tmorg46/ncaa_wag_scores); not built.
- Props are created once per week on the first sync of that week; featured meets aren't recomputed later.
- Sync caps RTN calls per run (12 meets, 15 rosters); the cron catches up. Early on it once fetched ~360 meets
  because of a since-fixed bug.
- Prototype canvas (design reference, purple style): https://claude.ai/artifact/SJmdrH8Y2AtBa81v7jXYJd
