// Ground units: what they are, how tough they are, and where they stand in the sector.
// Placement is seeded, so the same seed always gives the same targets.

import { HALF, onLowland, terrainHeight, type World } from './terrain';
import { rng } from './math';

/** How a target takes damage. Soft targets fall to the cannon and rockets, armour needs Hellfires. */
export type Armor = 'soft' | 'light' | 'heavy' | 'bunker';

export type UnitKind = 'tank' | 'bmp' | 'btr' | 'zsu' | 'sa9' | 'truck' | 'infantry' | 'bunker' | 'hind' | 'vulcan' | 's60';

export interface UnitType {
  name: string;
  armor: Armor;
  hp: number;
  /** Hit sphere radius and the height of its centre above the ground, metres. */
  radius: number;
  height: number;
  /** Flies (Hind). */
  air?: boolean;
}

export const UNIT_TYPES: Record<UnitKind, UnitType> = {
  tank: { name: 'T-74 TANK', armor: 'heavy', hp: 10, radius: 4.2, height: 1.4 },
  bmp: { name: 'BMP-2 APC', armor: 'light', hp: 6, radius: 3.8, height: 1.2 },
  btr: { name: 'BTR-70 APC', armor: 'light', hp: 6, radius: 4, height: 1.2 },
  zsu: { name: 'ZSU-23-4', armor: 'light', hp: 6, radius: 3.8, height: 1.4 },
  sa9: { name: 'SA-9 SAM', armor: 'light', hp: 6, radius: 3.8, height: 1.4 },
  truck: { name: 'SUPPLY TRUCK', armor: 'soft', hp: 4, radius: 3.5, height: 1.3 },
  infantry: { name: 'INFANTRY', armor: 'soft', hp: 3, radius: 5, height: 0.9 },
  bunker: { name: 'BUNKER', armor: 'bunker', hp: 10, radius: 5, height: 1.2 },
  hind: { name: 'MI-24 HIND', armor: 'light', hp: 8, radius: 9, height: 2, air: true },
  s60: { name: 'S-60 57MM', armor: 'light', hp: 5, radius: 4, height: 1.4 },
  /** Friendly air defence guarding each of our bases. */
  vulcan: { name: 'M163 VULCAN', armor: 'light', hp: 6, radius: 3.6, height: 1.3 },
};

/** Missile seeker quality: how easily flares and the IR jammer fool it. */
export type Seeker = 'poor' | 'fair' | 'good';

/**
 * What a ground unit can do against the helicopter.
 * Search finds you; tracking takes `trackTime` seconds of continuous sight (radar tracking is
 * faster, and is what chaff and the radar jammer break); then it fires when in `range`.
 */
export interface Threat {
  /** flak: single heavy shells on time fuzes that burst in the air. */
  weapon: 'gun' | 'sam' | 'flak';
  track: 'optical' | 'radar';
  seeker?: Seeker;
  range: number;
  trackTime: number;
  /** Seconds between bursts or launches. */
  reload: number;
  /** Missiles carried; guns never run dry. */
  ammo: number;
  /** A radar director sees this much farther than the crew's eyes (unless jammed). */
  reach?: number;
}

export const THREATS: Partial<Record<UnitKind, Threat>> = {
  zsu: { weapon: 'gun', track: 'radar', range: 2500, trackTime: 6, reload: 1.5, ammo: Infinity },
  s60: { weapon: 'flak', track: 'radar', range: 4000, trackTime: 7, reload: 4.5, ammo: Infinity, reach: 1.6 },
  bunker: { weapon: 'gun', track: 'optical', range: 2000, trackTime: 8, reload: 3, ammo: Infinity },
  sa9: { weapon: 'sam', track: 'optical', seeker: 'fair', range: 4200, trackTime: 9, reload: 12, ammo: 4 },
  infantry: { weapon: 'sam', track: 'optical', seeker: 'poor', range: 3500, trackTime: 12, reload: 20, ammo: 2 },
  bmp: { weapon: 'sam', track: 'optical', seeker: 'poor', range: 3500, trackTime: 14, reload: 30, ammo: 1 },
  // ours: fires only on a helicopter that failed the countersign
  vulcan: { weapon: 'gun', track: 'radar', range: 2200, trackTime: 4, reload: 2, ammo: Infinity },
};

/** Flight state of an air unit. */
export interface AirState {
  vx: number;
  vy: number;
  vz: number;
  /** wait: parked in the open; return: flying back to its spot after losing you. */
  mode: 'wait' | 'attack' | 'extend' | 'return';
  /** Where it waits; set on its first step. */
  homeX?: number;
  homeZ?: number;
  modeTime: number;
  gunCool: number;
  /** Shot down and falling. */
  falling: boolean;
}

export interface Unit {
  id: number;
  kind: UnitKind;
  x: number;
  y: number;
  z: number;
  heading: number;
  hp: number;
  alive: boolean;
  enemy: boolean;
  group: number;
  air?: AirState;
  /** Index in world.bases of the base a friendly unit guards. */
  base?: number;
}

export interface UnitGroup {
  id: number;
  x: number;
  z: number;
  /** Short description for the radio, e.g. "ARMOR". */
  label: string;
}

const THEMES: { label: string; kinds: UnitKind[] }[] = [
  { label: 'ARMOR', kinds: ['tank', 'tank', 'tank', 'bmp', 'bmp'] },
  { label: 'AIR DEFENSE', kinds: ['zsu', 's60', 'sa9', 'truck', 'btr'] },
  { label: 'INFANTRY', kinds: ['infantry', 'infantry', 'bunker', 'truck', 'truck'] },
  { label: 'ARMOR', kinds: ['tank', 'tank', 'btr', 'btr', 'zsu'] },
  { label: 'SUPPLY', kinds: ['truck', 'truck', 'truck', 'btr', 'infantry'] },
  { label: 'BUNKERS', kinds: ['bunker', 'bunker', 'infantry', 'sa9', 's60'] },
];

/** Flat enough to park on: open country under the spot and close around it. */
function flat(world: World, x: number, z: number, r: number): boolean {
  for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
    if (!onLowland(world, x + dx, z + dz)) return false;
  }
  return true;
}

export function placeUnits(world: World, seed: number): { units: Unit[]; groups: UnitGroup[] } {
  const rand = rng(seed);
  const units: Unit[] = [];
  const groups: UnitGroup[] = [];
  const home = world.home;
  let tries = 0;
  while (groups.length < THEMES.length && tries < 500) {
    tries++;
    const x = (rand() - 0.5) * (2 * HALF - 1600);
    const z = (rand() - 0.5) * (2 * HALF - 1600);
    const d = Math.hypot(x - home.x, z - home.z);
    // first groups closer to home so there is something to find quickly
    const maxD = groups.length < 2 ? 5000 : 9000;
    if (d < 2500 || d > maxD) continue;
    if (world.bases.some((b) => b.forward && Math.hypot(x - b.x, z - b.z) < 2000)) continue;
    if (!flat(world, x, z, 160)) continue;
    if (groups.some((g) => Math.hypot(g.x - x, g.z - z) < 1500)) continue;
    const theme = THEMES[groups.length];
    const group: UnitGroup = { id: groups.length, x, z, label: theme.label };
    groups.push(group);
    const facing = rand() * Math.PI * 2;
    theme.kinds.forEach((kind, i) => {
      // loose column or cluster around the group centre
      const a = facing + (i - theme.kinds.length / 2) * 0.5 + (rand() - 0.5) * 0.4;
      const r = 25 + rand() * 70;
      const ux = x + Math.sin(a) * r;
      const uz = z - Math.cos(a) * r;
      units.push({ id: units.length, kind, x: ux, y: terrainHeight(world, ux, uz), z: uz, heading: facing + (rand() - 0.5) * 0.8, hp: UNIT_TYPES[kind].hp, alive: true, enemy: true, group: group.id });
    });
  }
  // Hinds wait in the open some way off two of the far groups; if a group is too near our
  // bases for that, the next one takes its Hind
  let hinds = 0;
  for (const gi of [2, 4, 5, 3, 1, 0]) {
    const g = groups[gi];
    if (!g || hinds >= 2) continue;
    for (let k = 0; k < 20; k++) {
      const a = rand() * Math.PI * 2;
      const x = g.x + Math.sin(a) * 700, z = g.z - Math.cos(a) * 700;
      if (!flat(world, x, z, 20)) continue;
      // well clear of our bases, so they don't come for you before you are airborne
      if (world.bases.some((b) => b.friendly && Math.hypot(x - b.x, z - b.z) < (b.forward ? 3000 : 5000))) continue;
      units.push({
        id: units.length, kind: 'hind', x, y: terrainHeight(world, x, z) + 15, z, heading: a + Math.PI, hp: UNIT_TYPES.hind.hp, alive: true, enemy: true, group: g.id,
        air: { vx: 0, vy: 0, vz: 0, mode: 'wait', modeTime: 0, gunCool: 0, falling: false },
      });
      hinds++;
      break;
    }
  }
  // a Vulcan at the corner of each of our bases
  world.bases.forEach((b, i) => {
    if (!b.friendly) return;
    units.push({
      id: units.length, kind: 'vulcan', x: b.x + b.w / 2 - 12, y: terrainHeight(world, b.x + b.w / 2 - 12, b.z - b.l / 2 + 12), z: b.z - b.l / 2 + 12, heading: 0,
      hp: UNIT_TYPES.vulcan.hp, alive: true, enemy: false, group: -1, base: i,
    });
  });
  return { units, groups };
}
