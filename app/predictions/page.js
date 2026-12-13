'use client';
// Props: featured meet winners and over/unders, +0.25 each.
import Header, { pt } from '@/components/Header';
import { useLeague } from '@/components/League';
import { PROP_POINTS } from '@/supabase/functions/_shared/scoring.js';

export default function PredictionsPage() {
  const { data, update } = useLeague();
  if (!data) return <Header />;
  const { lineup, props, meets, teams, week } = data;
  const answers = lineup.prop_answers ?? {};
  const answer = (id, value) => update({ prop_answers: { ...answers, [id]: value } });
  const winners = props.filter((p) => p.kind === 'meet_winner');
  const ous = props.filter((p) => p.kind === 'over_under');

  // One button in a pair. Selected = aria-pressed, which the CSS colors.
  const Choice = ({ id, value, children }) => (
    <button aria-pressed={String(answers[id]) === String(value)} disabled={week.locked} onClick={() => answer(id, value)}>{children}</button>
  );

  return (
    <>
      <Header />
      <div className="row baseline"><h2>Featured meets</h2><span className="muted small">+{PROP_POINTS} each</span></div>
      {!winners.length && <p className="muted">No featured meets this week. Featured means every team in the meet is in the top 20.</p>}
      {winners.map((p) => {
        const m = meets.find((x) => x.id === p.meet_id);
        return (
          <div key={p.id} className="card stack tight">
            <span className="muted small">{pt(m?.starts_at)}</span>
            <div className="pair">
              {(m?.team_ids ?? []).map((t) => <Choice key={t} id={p.id} value={String(t)}>{teams[t]}</Choice>)}
            </div>
          </div>
        );
      })}

      <div className="row baseline"><h2>Over or under</h2><span className="muted small">+{PROP_POINTS} each</span></div>
      {ous.map((p) => (
        <div key={p.id} className="card stack tight">
          <div className="row"><span>{p.label}</span><b className="num">{p.line ?? '—'}</b></div>
          {p.line == null ? <span className="muted small">The admin hasn&apos;t set this line yet.</span> : (
            <div className="pair">
              <Choice id={p.id} value="over">Over</Choice>
              <Choice id={p.id} value="under">Under</Choice>
            </div>
          )}
        </div>
      ))}
      <p className="muted small">{Object.keys(answers).length} of {props.length} answered. Change answers any time before lock.</p>
    </>
  );
}
