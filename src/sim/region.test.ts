import { afterAll, describe, expect, it } from 'vitest';
import { createCombat } from './combat';
import { generateMission } from './mission';
import { REGION, REGIONS, setRegion } from './region';
import { nearStrip } from './scenery';
import { generateWorld, IRRIGATED } from './terrain';

describe('Middle East', () => {
  afterAll(() => setRegion('europe'));
  setRegion('mideast');
  const world = generateWorld(1991, 'rugged');
  const wet = world.rivers.filter((r) => !r.dry);

  it('has one river with water and dry wadis', () => {
    expect(wet.length).toBe(1);
    expect(world.rivers.filter((r) => r.dry).length).toBeGreaterThan(0);
  });

  it('grows fields, crops and palms only along the river', () => {
    expect(world.fields.length).toBeGreaterThan(0);
    for (const f of world.fields) expect(nearStrip(wet, f.cx, f.cz, IRRIGATED)).toBe(true);
    const f = world.heights!;
    let palms = 0;
    for (let j = 0; j < f.n; j++) {
      for (let i = 0; i < f.n; i++) {
        if (!f.forest![j * f.n + i]) continue;
        palms++;
        expect(nearStrip(wet, f.x0 + (i + 0.5) * f.cell, f.z0 + (j + 0.5) * f.cell, 500)).toBe(true);
      }
    }
    expect(palms).toBeGreaterThan(100);
  });

  it('fields its own enemy: armour first, one Hind per six groups', () => {
    const c = createCombat(world, 1991);
    expect(c.groups.length).toBe(REGION.themes.length * 2);
    expect(c.groups.filter((g) => g.label === 'ARMOR').length).toBeGreaterThanOrEqual(6);
    expect(c.units.filter((u) => u.kind === 'hind').length).toBeLessThanOrEqual(2);
  });

  it('writes Middle East orders on hot days', () => {
    const c = createCombat(world, 3);
    for (let s = 1; s < 40; s++) {
      const m = generateMission(s, world, c.groups, 3);
      expect(m.region).toBe('MIDDLE EAST');
      expect(m.unit).toBe(REGIONS.mideast.unit);
      expect(m.tempF).toBeGreaterThanOrEqual(70);
      expect(m.tempF).toBeLessThanOrEqual(108);
    }
  });
});

describe('Western Europe', () => {
  it('keeps every river wet and its fields anywhere', () => {
    setRegion('europe');
    const world = generateWorld(1986, 'rugged');
    expect(world.rivers.every((r) => !r.dry)).toBe(true);
    expect(world.fields.length).toBeGreaterThan(30);
  });
});
