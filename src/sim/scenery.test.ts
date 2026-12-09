import { describe, expect, it } from 'vitest';
import { baseAt, generateWorld, terrainHeight } from './terrain';

describe('countryside', () => {
  const w = generateWorld(1986);

  it('is the same for the same seed', () => {
    expect(generateWorld(1986).scenery).toEqual(w.scenery);
  });

  it('has villages, farmland, trees and power lines', () => {
    expect(w.buildings.filter((b) => b.kind === 'church').length).toBeGreaterThan(5);
    expect(w.scenery.parcels.length).toBeGreaterThan(200);
    expect(w.scenery.trees.length).toBeGreaterThan(3000);
    expect(w.scenery.lines.length).toBeGreaterThan(0);
  });

  it('keeps the bases clear and stands things on the ground', () => {
    for (const t of w.scenery.trees) {
      expect(baseAt(w, t.x, t.z)).toBeUndefined();
      expect(t.y).toBe(terrainHeight(w, t.x, t.z));
    }
    for (const p of w.scenery.lines.flat()) expect(baseAt(w, p.x, p.z)).toBeUndefined();
  });
});
