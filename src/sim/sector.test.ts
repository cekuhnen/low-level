import { afterAll, describe, expect, it } from 'vitest';
import { createCombat } from './combat';
import { generateMission } from './mission';
import { generateWorld, HALF, setSectorScale } from './terrain';

// The bigger test sector (?sector=2): everything scales with it and stays inside it.
describe('sector scale 2', () => {
  afterAll(() => setSectorScale(1));

  it('builds a 28.8 km rugged world with twice the groups, all inside', () => {
    setSectorScale(2);
    const t0 = performance.now();
    const world = generateWorld(1986, 'rugged');
    const t1 = performance.now();
    const c = createCombat(world, 1986);
    const t2 = performance.now();
    console.log(`scale 2: world ${(t1 - t0).toFixed(0)} ms, units ${(t2 - t1).toFixed(0)} ms, grid ${world.heights!.n}^2, roads ${world.roads.length}, fields ${world.fields.length}, buildings ${world.buildings.length}, groups ${c.groups.length}`);
    expect(HALF).toBe(14400);
    expect(c.groups.length).toBe(12);
    for (const b of world.bases) expect(Math.max(Math.abs(b.x), Math.abs(b.z))).toBeLessThan(HALF);
    for (const g of c.groups) expect(Math.max(Math.abs(g.x), Math.abs(g.z))).toBeLessThan(HALF);
    const m = generateMission(5, world, c.groups, 3);
    expect(m.primary.grid).toMatch(/^\d\d-\d\d$/);
  });

  it('times the base sector for comparison', () => {
    setSectorScale(1);
    const t0 = performance.now();
    const world = generateWorld(1986, 'rugged');
    const t1 = performance.now();
    const c = createCombat(world, 1986);
    console.log(`scale 1: world ${(t1 - t0).toFixed(0)} ms, units ${(performance.now() - t1).toFixed(0)} ms, groups ${c.groups.length}`);
    expect(c.groups.length).toBe(6);
  });
});
