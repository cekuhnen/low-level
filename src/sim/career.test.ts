import { describe, expect, it } from 'vitest';
import { applyCareer, medalLine, type CareerRecord } from './career';

const fresh = (): CareerRecord => ({ rank: 0, score: 0, reprimands: 0, medals: {} });
const ok = { primary: true, secondary: true, training: false, aborted: false };

describe('career', () => {
  it('matches the reference video: 4,840 with both objectives is a Bronze Star and WO1', () => {
    const r = fresh();
    r.score += 4840;
    const c = applyCareer(r, { ...ok, points: 4840 });
    expect(c).toEqual({ promoted: true, medal: 'bsm', purpleHeart: false, reprimand: false });
    expect(r.rank).toBe(1);
  });

  it('reprimands a mission with no objective and does not promote', () => {
    const r = fresh();
    const c = applyCareer(r, { ...ok, primary: false, secondary: false, points: 300 });
    expect(c.reprimand).toBe(true);
    expect(r.rank).toBe(0);
    expect(r.reprimands).toBe(1);
  });

  it('training earns the National Defense Service Medal once and makes WO1', () => {
    const r = fresh();
    expect(applyCareer(r, { ...ok, training: true, points: 0 })).toEqual({ promoted: true, medal: 'nds', purpleHeart: false, reprimand: false });
    expect(applyCareer(r, { ...ok, training: true, points: 0 })).toEqual({ promoted: false, medal: null, purpleHeart: false, reprimand: false });
  });

  it('promotes one rank at most per mission, slowed by reprimands', () => {
    const r: CareerRecord = { rank: 1, score: 40000, reprimands: 0, medals: {} };
    applyCareer(r, { ...ok, points: 1000 });
    expect(r.rank).toBe(2);
    const slow: CareerRecord = { rank: 1, score: 9000, reprimands: 1, medals: {} };
    applyCareer(slow, { ...ok, points: 1000 });
    expect(slow.rank).toBe(1);
  });

  it('gives a Purple Heart for a wound, alone or with a heroism award', () => {
    const r = fresh();
    expect(applyCareer(r, { ...ok, points: 500, wounded: true }).medal).toBe('ph');
    r.score += 4840;
    const c = applyCareer(r, { ...ok, points: 4840, wounded: true });
    expect(c.medal).toBe('bsm');
    expect(c.purpleHeart).toBe(true);
    expect(r.medals.ph).toBe(2);
  });

  it('neither reprimands nor promotes a pilot who does not come back', () => {
    const failed = fresh();
    expect(applyCareer(failed, { ...ok, primary: false, secondary: false, points: 0, lost: true }).reprimand).toBe(false);
    expect(failed.reprimands).toBe(0);
    const hero = fresh();
    hero.score += 7000;
    const c = applyCareer(hero, { ...ok, points: 7000, lost: true, wounded: true });
    expect(c.promoted).toBe(false);
    expect(c.medal).toBe('ss');
    expect(hero.medals.ph).toBe(1);
  });

  it('lists ribbons highest first', () => {
    expect(medalLine({ nds: 1, ss: 1, acm: 2 })).toBe('SS ACM NDS');
  });
});
