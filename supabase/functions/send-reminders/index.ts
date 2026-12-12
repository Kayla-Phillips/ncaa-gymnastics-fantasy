// Supabase Edge Function: sends push reminders. Cron calls it every 15 minutes.
// - "Picks are open" once per week, as soon as the week has a lock time.
// - "2 hours to lock" once per week, in the 2 hours before lock.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const PT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });

Deno.serve(async () => {
  const db = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
  const must = ({ data, error }) => { if (error) throw error; return data; };
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com', Deno.env.get('VAPID_PUBLIC_KEY'), Deno.env.get('VAPID_PRIVATE_KEY'));

  const now = Date.now();
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  const week = must(await db.from('weeks').select('*').gte('ends_on', today).not('lock_at', 'is', null).order('starts_on').limit(1).maybeSingle());
  if (!week) return Response.json({ ok: true, sent: 0 });
  const lock = Date.parse(week.lock_at);
  if (now >= lock) return Response.json({ ok: true, sent: 0 });

  let message = null, mark = null;
  if (!week.open_notified_at) {
    message = { title: `Week ${week.rtn_week} picks are open`, body: `Your lineup carried over from last week. Lineups lock ${PT.format(lock)}.` };
    mark = 'open_notified_at';
  } else if (!week.reminder_notified_at && lock - now <= 2 * 3600e3) {
    message = { title: 'Lineups lock in 2 hours', body: `Last chance to change your week ${week.rtn_week} picks. Locks ${PT.format(lock)}.` };
    mark = 'reminder_notified_at';
  }
  if (!message) return Response.json({ ok: true, sent: 0 });

  // Mark first, so a slow send can't make the next run send it twice.
  must(await db.from('weeks').update({ [mark]: new Date().toISOString() }).eq('id', week.id));
  const subs = must(await db.from('push_subscriptions').select('*'));
  let sent = 0;
  for (const s of subs) {
    try { await webpush.sendNotification(s.subscription, JSON.stringify({ ...message, url: './' })); sent++; }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint); } // phone unsubscribed
  }
  return Response.json({ ok: true, sent, of: subs.length });
});
