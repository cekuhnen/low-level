import { describe, expect, it } from 'vitest';
import { createCombat } from '../sim/combat';
import { generateWorld } from '../sim/terrain';
import { troopsFrom } from './mapdraw';

describe('map troop symbols', () => {
  it('one gold mark per enemy group with its kinds of troops, white marks for ours, no helicopters', () => {
    const world = generateWorld(1986);
    const c = createCombat(world, 3);
    const troops = troopsFrom(c.units);
    const enemy = troops.filter((t) => !t.friendly);
    expect(enemy.length).toBe(c.groups.length);
    expect(enemy.every((t) => t.symbols.length > 0)).toBe(true);
    expect(troops.filter((t) => t.friendly).length).toBe(world.bases.length);
    // a wiped-out group drops off the map
    for (const u of c.units) if (u.group === 0) u.alive = false;
    expect(troopsFrom(c.units).filter((t) => !t.friendly).length).toBe(c.groups.length - 1);
  });
});
