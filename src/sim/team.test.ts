import { describe, expect, it } from 'vitest';
import { createCombat, eyePos, lineOfSight, stepCombat, type Combat, type CombatInput } from './combat';
import { createThreatStates } from './enemy';
import { createFlyingHeli, type Heli } from './flight';
import { generateMission } from './mission';
import { createTeam, placeTeam, teamSpot, TEAM_MOVE, TEAM_WINDOW } from './team';
import { generateWorld, makeHill, terrainHeight, type World } from './terrain';
import { placeUnits, UNIT_TYPES, type Unit, type UnitKind } from './units';

const DT = 1 / 60;

function flatWorld(): World {
  return { ...generateWorld(1986), hills: [], grid: new Map() };
}

/** A hill 1.5 km north of the helicopter, between it and targets 2.5 km out. */
function hillWorld(): World {
  const world = flatWorld();
  const hill = makeHill(0, -1500, 40, 200, 6, 0, 1, 0);
  world.hills.push(hill);
  for (let ix = -2; ix <= 2; ix++) for (let iz = -4; iz <= 0; iz++) world.grid.set(ix * 10007 + iz, [hill]);
  return world;
}

function idle(): CombatInput {
  return { firePressed: false, fireHeld: false, nextTarget: false, select: null, look: 0 };
}

/** Units as given, a helicopter hovering low at (0, 0) facing north, and a team at (tx, tz). */
function setup(world: World, kinds: [UnitKind, number, number][], team: [number, number], altitude = 8): { c: Combat; h: Heli } {
  const c = createCombat(world, 7);
  c.units = kinds.map(([kind, x, z], id): Unit => ({ id, kind, x, y: 0, z, heading: 0, hp: UNIT_TYPES[kind].hp, alive: true, enemy: true, group: 0 }));
  c.los = c.units.map(() => true);
  c.threats = createThreatStates(c.units);
  c.team = createTeam(world, { callsign: 'SABRE 2', x: team[0], z: team[1], grid: '' });
  c.selected = 'hellfire';
  // no enemy ever spots the team unless a test says so
  c.rand = () => 0.99;
  const h = createFlyingHeli(0, 0, 0, altitude);
  return { c, h };
}

function run(c: Combat, h: Heli, world: World, seconds: number, input: Partial<CombatInput> = {}) {
  for (let t = 0; t < seconds; t += DT) stepCombat(c, h, world, { ...idle(), ...input }, DT);
}

function step(c: Combat, h: Heli, world: World, input: Partial<CombatInput>) {
  stepCombat(c, h, world, { ...idle(), ...input }, DT);
}

describe('ground team placement', () => {
  const world = generateWorld(1986);
  const { groups } = placeUnits(world, 1986);

  it('most missions have one, overlooking the primary from 1.5 to 2.8 km, clear of other groups', () => {
    let teams = 0, scouts = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const m = generateMission(seed, world, groups, 3);
      if (!m.team) continue;
      if (m.team.kind === 'scout') {
        // the others with armour at the primary mostly get a scout, waiting at home
        scouts++;
        expect([m.team.x, m.team.z]).toEqual([world.home.x, world.home.z]);
        continue;
      }
      teams++;
      const p = groups[m.primary.group];
      const d = Math.hypot(m.team.x - p.x, m.team.z - p.z);
      expect(d).toBeGreaterThanOrEqual(1500);
      expect(d).toBeLessThanOrEqual(2800);
      for (const g of groups) if (g.id !== p.id) expect(Math.hypot(m.team.x - g.x, m.team.z - g.z)).toBeGreaterThan(2000);
      const t = createTeam(world, m.team);
      expect(lineOfSight(world, t.p, [p.x, terrainHeight(world, p.x, p.z) + 1.5, p.z])).toBe(true);
    }
    expect(teams).toBeGreaterThan(10);
    expect(teams).toBeLessThan(35);
    expect(scouts).toBeGreaterThan(2);
  });

  it('only where the primary has armour to lase', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const m = generateMission(seed, world, groups, 3);
      if (m.team) expect(['ARMOR', 'AIR DEFENSE', 'BUNKERS']).toContain(m.primary.label);
    }
  });

  it('is the same for the same seed', () => {
    expect(placeTeam(world, 77, groups[0], groups)).toEqual(placeTeam(world, 77, groups[0], groups));
  });
});

describe('ground team', () => {
  it('G: finds the target in 6 to 10 s, lases 25 s, then moves for 40 s', () => {
    const world = flatWorld();
    const { c, h } = setup(world, [['tank', 0, -2500]], [700, -800]);
    step(c, h, world, { callTeam: true });
    expect(c.team!.state).toBe('acquiring');
    expect(c.alert).toMatch(/^SABRE 2: WILCO/);
    run(c, h, world, 5.9);
    expect(teamSpot(c)).toBeNull();
    run(c, h, world, 4.2);
    expect(teamSpot(c)?.id).toBe(0);
    run(c, h, world, TEAM_WINDOW);
    expect(c.team!.state).toBe('moving');
    step(c, h, world, { callTeam: true });
    expect(c.alert).toMatch(/MOVING. READY IN/);
    run(c, h, world, TEAM_MOVE);
    expect(c.team!.state).toBe('ready');
  });

  it('lases the lock if they can see it, and G again turns the laser off', () => {
    const world = flatWorld();
    const { c, h } = setup(world, [['tank', 0, -2500], ['tank', 300, -2400]], [700, -800]);
    c.lock = 1;
    step(c, h, world, { callTeam: true });
    expect(c.team!.target).toBe(1);
    step(c, h, world, { callTeam: true });
    expect(c.team!.state).toBe('ready');
    expect(c.alert).toBe('SABRE 2: LASER OFF');
  });

  it('realistic: a Hellfire fired from behind a hill rides their laser and hits', () => {
    const world = hillWorld();
    const { c, h } = setup(world, [['tank', 0, -2500]], [700, -800]);
    expect(lineOfSight(world, eyePos(h), [0, 1.4, -2500])).toBe(false);
    step(c, h, world, { callTeam: true, realistic: true });
    run(c, h, world, 10.5, { realistic: true });
    expect(c.team!.state).toBe('lasing');
    step(c, h, world, { firePressed: true, fireHeld: true, realistic: true });
    expect(c.missiles[0].code).toBe('team');
    expect(c.note).toBe('HELLFIRE ON TEAM LASER');
    run(c, h, world, 12, { realistic: true });
    expect(c.units[0].alive).toBe(false);
  });

  it('fired over a ridge just ahead at a target far below, it climbs over first', () => {
    const world = flatWorld();
    const ridge = makeHill(0, -540, 195, 150, 6, 0, 1, 0);
    world.hills.push(ridge);
    for (let ix = -2; ix <= 2; ix++) for (let iz = -2; iz <= 0; iz++) world.grid.set(ix * 10007 + iz, [ridge]);
    const { c, h } = setup(world, [['tank', 0, -2100]], [700, -800], 200);
    expect(lineOfSight(world, eyePos(h), [0, 1.4, -2100])).toBe(false);
    step(c, h, world, { callTeam: true, realistic: true });
    run(c, h, world, 10.5, { realistic: true });
    step(c, h, world, { firePressed: true, fireHeld: true, realistic: true });
    run(c, h, world, 12, { realistic: true });
    expect(c.units[0].alive).toBe(false);
  });

  it('will not fire into a hillside close in front', () => {
    const world = flatWorld();
    const wall = makeHill(0, -200, 80, 100, 6, 0, 1, 0);
    world.hills.push(wall);
    for (let ix = -1; ix <= 1; ix++) for (let iz = -1; iz <= 0; iz++) world.grid.set(ix * 10007 + iz, [wall]);
    const { c, h } = setup(world, [['tank', 0, -2500]], [700, -800], 10);
    step(c, h, world, { callTeam: true });
    run(c, h, world, 10.5);
    step(c, h, world, { firePressed: true, fireHeld: true });
    expect(c.stores.hellfire).toBe(8);
    expect(c.note).toBe('HELLFIRE MASKED. CLIMB');
  });

  it('with the team on a target, Space fires on their laser even with a TARGET prompt up', () => {
    const world = flatWorld();
    const { c, h } = setup(world, [['tank', 0, -2500]], [700, -800], 40);
    step(c, h, world, { callTeam: true, realistic: true });
    run(c, h, world, 10.5, { realistic: true });
    h.pitch = Math.atan2(-38, 2500);
    step(c, h, world, { realistic: true });
    expect(c.candidate).toBe(0);
    step(c, h, world, { firePressed: true, fireHeld: true, realistic: true });
    expect(c.lock).toBeNull();
    expect(c.missiles[0]?.code).toBe('team');
  });

  it('realistic: from too far round the side of their line, the seeker misses their spot; easy, it hits', () => {
    for (const realistic of [true, false]) {
      const world = hillWorld();
      // the team is east of the target, the helicopter south behind the hill: 90 degrees apart
      const { c, h } = setup(world, [['tank', 0, -2500]], [2400, -2500]);
      step(c, h, world, { callTeam: true, realistic });
      run(c, h, world, 10.5, { realistic });
      step(c, h, world, { firePressed: true, fireHeld: true, realistic });
      if (realistic) expect(c.note).toBe('POOR ANGLE FOR TEAM LASER');
      run(c, h, world, 12, { realistic });
      expect(c.units[0].alive, realistic ? 'realistic' : 'easy').toBe(realistic);
    }
  });

  it('realistic: they move the laser to the next target, and held Space puts a Hellfire on each', () => {
    const world = hillWorld();
    const { c, h } = setup(world, [['tank', 0, -2500], ['tank', 250, -2600]], [700, -800]);
    step(c, h, world, { callTeam: true, realistic: true });
    run(c, h, world, 10.5, { realistic: true });
    const first = c.team!.target;
    step(c, h, world, { firePressed: true, fireHeld: true, realistic: true });
    let moved = false;
    for (let t = 0; t < 22; t += DT) {
      step(c, h, world, { fireHeld: true, realistic: true });
      if (first !== null && !c.units[first].alive && c.team!.target !== null && c.team!.target !== first) moved = true;
    }
    expect(moved).toBe(true);
    expect(c.units.map((u) => u.alive)).toEqual([false, false]);
    expect(c.stores.hellfire).toBeLessThanOrEqual(6);
  });

  it('spotted while lasing: pinned down, lost if nobody helps, freed if the attackers die', () => {
    for (const help of [false, true]) {
      const world = flatWorld();
      // a ZSU 2 km from the team can see it; the tank is what they lase
      const { c, h } = setup(world, [['tank', 0, -2500], ['zsu', 700, -2800]], [700, -800]);
      c.rand = () => 0;
      step(c, h, world, { callTeam: true });
      run(c, h, world, 7);
      expect(c.team!.state).toBe('pinned');
      expect(c.alert).toMatch(/UNDER FIRE FROM/);
      if (help) {
        // the tank they were lasing sees them too
        for (const id of c.team!.attackers) c.units[id].alive = false;
        run(c, h, world, 1);
        expect(c.team!.state).toBe('moving');
        expect(c.friendlyKills).toBe(0);
      } else {
        run(c, h, world, 30);
        expect(c.team!.state).toBe('pinned'); // two firing on them: they last about 40 s
        run(c, h, world, 15);
        expect(c.team!.state).toBe('lost');
        expect(c.friendlyKills).toBe(1);
        expect(c.alert).toBe('CONTACT LOST WITH SABRE 2');
      }
    }
  });

  it('goes quiet while a Hind is close', () => {
    const world = flatWorld();
    const { c, h } = setup(world, [['tank', 0, -2500]], [700, -800]);
    step(c, h, world, { callTeam: true });
    run(c, h, world, 10.5);
    expect(teamSpot(c)).not.toBeNull();
    c.units.push({ id: 1, kind: 'hind', x: 900, y: 40, z: -900, heading: 0, hp: 8, alive: true, enemy: true, group: 0, air: { vx: 0, vy: 0, vz: 0, mode: 'wait', modeTime: 0, gunCool: 0, falling: false } });
    c.los.push(false);
    c.threats = createThreatStates(c.units);
    run(c, h, world, 0.1);
    expect(teamSpot(c)).toBeNull();
    expect(c.alert).toBe('SABRE 2: HIND OVERHEAD. GOING QUIET');
  });

  it('G with no team says so', () => {
    const world = flatWorld();
    const { c, h } = setup(world, [], [0, 0]);
    c.team = null;
    step(c, h, world, { callTeam: true });
    expect(c.note).toBe('NO GROUND TEAM');
  });
});
