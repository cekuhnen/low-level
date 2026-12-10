import { describe, expect, it } from 'vitest';
import { decideFate, deathChance, enemyNear, type FateInput } from './fate';
import type { Unit } from './units';

const always = (v: number) => () => v;
const base: FateInput = { ending: 'base', shotDown: false, impact: 0, wounds: 0, enemyNear: false, training: false, rand: always(0) };

describe('pilot fate', () => {
  it('brings a pilot home from a clean landing unhurt', () => {
    expect(decideFate(base)).toEqual({ wounded: false, status: 'active' });
  });

  it('counts a wound taken in flight', () => {
    expect(decideFate({ ...base, wounds: 1 })).toEqual({ wounded: true, status: 'active' });
  });

  it('kills more often the harder the impact', () => {
    expect(deathChance(false, 5)).toBeLessThan(deathChance(false, 15));
    expect(deathChance(false, 15)).toBeLessThan(deathChance(false, 40));
    expect(decideFate({ ...base, ending: 'crash', impact: 40, rand: always(0.4) }).status).toBe('kia');
    expect(decideFate({ ...base, ending: 'crash', impact: 5, rand: always(0.4) }).status).toBe('active');
  });

  it('takes a downed pilot prisoner near the enemy, not far from it', () => {
    const near = decideFate({ ...base, ending: 'crash', impact: 5, enemyNear: true, rand: always(0.5) });
    expect(near).toEqual({ wounded: true, status: 'mia' });
    expect(decideFate({ ...base, ending: 'crash', impact: 5, rand: always(0.5) }).status).toBe('active');
    expect(decideFate({ ...base, ending: 'base', enemyNear: true, rand: always(0) }).status).toBe('active');
  });

  it('never harms a training pilot', () => {
    expect(decideFate({ ...base, training: true, ending: 'crash', impact: 60, wounds: 2, enemyNear: true })).toEqual({ wounded: false, status: 'active' });
  });

  it('sees only live enemy ground units within 3 km', () => {
    const u = (x: number, more: Partial<Unit> = {}) => ({ x, z: 0, alive: true, enemy: true, ...more }) as Unit;
    expect(enemyNear([u(2500)], 0, 0)).toBe(true);
    expect(enemyNear([u(3500)], 0, 0)).toBe(false);
    expect(enemyNear([u(100, { alive: false })], 0, 0)).toBe(false);
    expect(enemyNear([u(100, { enemy: false })], 0, 0)).toBe(false);
  });
});
