# NCAA gymnastics fantasy

Our weekly fantasy league for NCAA women's gymnastics. Every rule is in [PRODUCT.md](PRODUCT.md).

- **Website**: Next.js, exported as static files and hosted on GitHub Pages.
- **Backend**: Supabase (Postgres database, Google sign-in, and an Edge Function that pulls scores from Road to Nationals).
- **Scoring**: `supabase/functions/_shared/scoring.js`, shared by the website and the sync function. Tests: `npm test`.

Without Supabase keys the site runs in **demo mode** on sample data, so you can try it before the backend exists.

## Run it on your computer

```bash
npm install
npm run dev        # http://localhost:3000, reloads as you edit
npm test           # scoring rules
```

## How it fits together

| Folder | What's in it | Plain HTML/JS equivalent |
|---|---|---|
| `app/` | One folder per page. `app/aa/page.js` is the `/aa/` page. `layout.js` wraps them all. | One `.html` file per page, with the header copied into each |
| `components/` | Reusable pieces: tab bar, header, the shared league data | Copy-pasted HTML snippets |
| `lib/data.js` | Every database read and write | `fetch()` calls scattered through your scripts |
| `supabase/migrations/` | Database tables and security rules (SQL) | — |
| `supabase/functions/sync-rtn/` | Server-side job: pulls RTN scores, settles props, writes results | — |

## One-time setup

### 1. Supabase
1. Create a free project at supabase.com.
2. Install the CLI: `brew install supabase/tap/supabase`, then `supabase login` and `supabase link --project-ref <your project ref>`.
3. Create the tables: `supabase db push`.
4. Deploy the sync function: `supabase functions deploy sync-rtn`.
5. Invite the league. In the SQL editor:
   ```sql
   insert into invites (email, is_admin) values
     ('you@gmail.com', true),
     ('friend@gmail.com', false);
   ```
6. Run the sync every 2 hours. In the SQL editor (turn on the `pg_cron` and `pg_net` extensions first, under Database > Extensions):
   ```sql
   select cron.schedule('sync-rtn', '0 */2 * * *', $$
     select net.http_post(
       url := 'https://<project-ref>.supabase.co/functions/v1/sync-rtn',
       headers := '{"Authorization": "Bearer <anon key>"}'::jsonb
     ) $$);
   ```

### 2. Google sign-in
1. In Google Cloud Console, create an OAuth client (type: Web application). Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
2. In Supabase: Authentication > Providers > Google, paste the client ID and secret.
3. Authentication > URL Configuration: set Site URL to `https://<your-github-username>.github.io/ncaa-gymanstics-fantasy/` and add `http://localhost:3000/` to the redirect URLs.

### 3. GitHub Pages
1. Repo Settings > Pages > Source: **GitHub Actions**.
2. Settings > Secrets and variables > Actions > **Variables**: add `SUPABASE_URL` and `SUPABASE_ANON_KEY` (Supabase: Project Settings > API). They're safe to make public; the database's security rules do the protecting.
3. Push to `main`. The site deploys to `https://<your-github-username>.github.io/ncaa-gymanstics-fantasy/`.

For local development with the real backend, copy `.env.example` to `.env.local` and fill it in.

## Not built yet
- Admin page: edit lock time, over/under lines, featured meets, fix a score, CSV upload.
- Push notifications (picks open, 2 hours before lock).
- Week 1 history import for over/under lines, and last season's final rankings for featured meets.
- Real "top 15" rankings: for now, "top 15" means the 15 best season-average team scores among synced meets.
