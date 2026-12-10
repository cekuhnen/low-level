import { describe, expect, it } from 'vitest';
import { generateWorld } from './terrain';

describe('countryside', () => {
  const w = generateWorld(1986);

  it('is the same for the same seed', () => {
    expect(generateWorld(1986).scenery).toEqual(w.scenery);
  });

  it('has villages and farmland', () => {
    expect(w.buildings.filter((b) => b.kind === 'church').length).toBeGreaterThan(5);
    expect(w.scenery.parcels.length).toBeGreaterThan(200);
  });
});
