// Public page (no sign-in) so Google's OAuth branding form has a privacy policy link.
export const metadata = { title: 'Privacy · Gym Fantasy' };

export default function Privacy() {
  return (
    <article className="stack" style={{ paddingTop: 24 }}>
      <h1>Privacy</h1>
      <p>Gym Fantasy is a private fantasy league for a small group of friends. It isn&apos;t a business and has no ads.</p>
      <h2>What we store</h2>
      <p>When you sign in with Google we receive your name and email address. We store those, your weekly lineups and prop answers, and, if you turn on reminders, a push notification address for your browser.</p>
      <h2>How it&apos;s used</h2>
      <p>Only to run the league: show standings to other league members and send lineup reminders. Nothing is sold or shared with anyone else.</p>
      <h2>Where it lives</h2>
      <p>Data is stored in Supabase. Gymnastics scores come from Road to Nationals.</p>
      <h2>Deleting your data</h2>
      <p>Ask the league admin and your account and lineups will be deleted.</p>
    </article>
  );
}
