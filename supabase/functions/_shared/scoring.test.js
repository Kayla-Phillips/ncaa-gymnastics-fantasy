import { describe, it, expect } from 'vitest';
import { bestScores, eventTotal, countTens, weeklyScore, rank, placementPoints, pickError, overUnder, tensLine } from './scoring.js';

describe('scoring', () => {
  it('keeps the better score per event across two meets', () => {
    const best = bestScores([
      { gymnast_id: 1, vt: 9.9, ub: 9.8, aa: 39.4 },
      { gymnast_id: 1, vt: 9.85, ub: 9.95, aa: 39.5 },
    ]);
    expect(best[1]).toEqual({ vt: 9.9, ub: 9.95, aa: 39.5 });
  });

  it('counts the top 5 of 6 and ignores picks who did not compete', () => {
    const best = { 1: { vt: 9.9 }, 2: { vt: 9.8 }, 3: { vt: 9.7 }, 4: { vt: 9.6 }, 5: { vt: 9.5 }, 6: { vt: 9.0 } };
    expect(eventTotal([1, 2, 3, 4, 5, 6], best, 'vt')).toBe(48.5);
    expect(eventTotal([1, 2, 99], best, 'vt')).toBe(19.7);
  });

  it('adds AA captain, 10 bonus and props with no float drift', () => {
    const best = { 1: { vt: 10, ub: 9.925, aa: 39.775 }, 2: { vt: 9.9 } };
    const props = [{ id: 'a', answer: 'over' }, { id: 'b', answer: '7' }, { id: 'c', answer: null }];
    const s = weeklyScore({ picks: { vt: [1, 2], ub: [1] }, captain_id: 1, prop_answers: { a: 'over', b: 8, c: 'under' } }, best, props);
    expect(s.team).toBe(29.825);
    expect(s.tens).toBe(1);
    expect(s.propsCorrect).toBe(1);
    expect(s.total).toBe(70.35); // 29.825 + 39.775 + 0.5 + 0.25
  });

  it('captain who skipped AA scores 0', () => {
    expect(weeklyScore({ picks: {}, captain_id: 5 }, { 5: { vt: 9.9 } }, []).aa).toBe(0);
  });

  it('only counts 10s on events she was picked for', () => {
    expect(countTens({ vt: [1] }, { 1: { vt: 10, bb: 10 } })).toBe(1);
  });

  it('ranks with ties standing and places skipped', () => {
    const r = rank([{ n: 'a', t: 1 }, { n: 'b', t: 3 }, { n: 'c', t: 3 }, { n: 'd', t: 2 }], 't');
    expect(r.map((x) => [x.n, x.place])).toEqual([['b', 1], ['c', 1], ['d', 3], ['a', 4]]);
    expect(placementPoints(1, 5)).toBe(5);
    expect(placementPoints(4, 5)).toBe(2);
  });

  it('enforces 6 per event and 2 per school', () => {
    const schoolOf = (id) => ({ 1: 10, 2: 10, 3: 20 })[id];
    expect(pickError({ vt: [1, 2] }, 'vt', { id: 4, name: 'X', team_id: 10 }, schoolOf)).toMatch(/2 gymnasts/);
    expect(pickError({ vt: [1, 2, 3, 5, 6, 7] }, 'vt', { id: 4, name: 'X', team_id: 30 }, schoolOf)).toMatch(/full/);
    expect(pickError({ vt: [1] }, 'vt', { id: 4, name: 'X', team_id: 10 }, schoolOf)).toBeNull();
  });

  it('settles over/under with pushes and sets .5 lines', () => {
    expect(overUnder(198, 197.825)).toBe('over');
    expect(overUnder(197.825, 197.825)).toBeNull();
    expect(tensLine([5, 8, 6])).toBe(6.5);
    expect(tensLine([])).toBeNull();
  });
});
