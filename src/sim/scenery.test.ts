import { describe, expect, it } from 'vitest';
import { baseAt, generateWorld } from './terrain';

describe('countryside', () => {
  const w = generateWorld(1986);

  it('is the same for the same seed', () => {
    expect(generateWorld(1986).scenery).toEqual(w.scenery);
  });

  it('has villages, farmland and power lines', () => {
    expect(w.buildings.filter((b) => b.kind === 'church').length).toBeGreaterThan(5);
    expect(w.scenery.parcels.length).toBeGreaterThan(200);
    expect(w.scenery.lines.length).toBeGreaterThan(0);
  });

  it('keeps the power lines clear of the bases', () => {
    for (const p of w.scenery.lines.flat()) expect(baseAt(w, p.x, p.z)).toBeUndefined();
  });
});
