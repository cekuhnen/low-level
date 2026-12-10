// Missions: orders, objectives and the password pair, generated from a seed.
// The sector's enemy groups (units.ts) supply the targets: a primary and a secondary
// objective, nearer groups being more likely for the primary.

import type { Combat } from './combat';
import { rng } from './math';
import { gridRef, type World } from './terrain';
import type { UnitGroup } from './units';

export type EnemyLine = 1 | 2 | 3;

export interface Objective {
  group: number;
  /** What it is, e.g. "ARMOR". */
  label: string;
  /** What to do, e.g. "DESTROY ENEMY ARMOR". */
  task: string;
  x: number;
  z: number;
  grid: string;
}

export interface Mission {
  seed: number;
  orderNo: string;
  region: string;
  unit: string;
  password: string;
  countersign: string;
  hHour: string;
  primary: Objective;
  secondary: Objective;
  line: EnemyLine;
  windKt: number;
  /** Direction the wind blows from, degrees. */
  windFrom: number;
  tempF: number;
}

const TASKS: Record<string, string> = {
  ARMOR: 'DESTROY ENEMY ARMOR',
  'AIR DEFENSE': 'SUPPRESS AIR DEFENSES',
  INFANTRY: 'DESTROY INFANTRY POSITION',
  SUPPLY: 'INTERDICT SUPPLY COLUMN',
  BUNKERS: 'DESTROY BUNKER LINE',
};

/** Our own password / countersign pairs. */
const WORDS: [string, string][] = [
  ['GRANITE', 'LANTERN'], ['HARBOR', 'THISTLE'], ['MIDNIGHT', 'COPPER'], ['FALCON', 'MEADOW'], ['ORCHARD', 'ANVIL'],
  ['SILVER', 'BRAMBLE'], ['TIMBER', 'COMET'], ['WINTER', 'SADDLE'], ['RIVER', 'BEACON'], ['CANVAS', 'NORTHSTAR'],
  ['HAMMER', 'WILLOW'], ['PEBBLE', 'TEMPEST'],
];

export const REGION = 'WESTERN EUROPE';
export const UNIT_NAME = '3RD ARMORED DIVISION';

function objective(g: UnitGroup): Objective {
  return { group: g.id, label: g.label, task: TASKS[g.label] ?? `DESTROY ${g.label}`, x: g.x, z: g.z, grid: gridRef(g.x, g.z) };
}

export function generateMission(seed: number, world: World, groups: UnitGroup[], line: EnemyLine): Mission {
  const rand = rng(seed * 7 + 1);
  const home = world.home;
  const byDistance = [...groups].sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z));
  const near = byDistance.slice(0, Math.min(3, byDistance.length));
  const primary = near[Math.floor(rand() * near.length)];
  // a different kind of target for the secondary when the sector has one
  const others = byDistance.filter((g) => g !== primary);
  const unlike = others.filter((g) => g.label !== primary.label);
  const rest = unlike.length > 0 ? unlike : others;
  const secondary = rest[Math.floor(rand() * Math.min(rest.length, 4))];
  const [password, countersign] = WORDS[Math.floor(rand() * WORDS.length)];
  const hour = 5 + Math.floor(rand() * 10);
  return {
    seed,
    orderNo: `86-${String(100 + Math.floor(rand() * 900))}`,
    region: REGION,
    unit: UNIT_NAME,
    password,
    countersign,
    hHour: `${String(hour).padStart(2, '0')}${rand() < 0.5 ? '00' : '30'}`,
    primary: objective(primary),
    secondary: objective(secondary),
    line,
    windKt: Math.round(rand() * 18),
    windFrom: Math.round(rand() * 35) * 10,
    tempF: 38 + Math.round(rand() * 40),
  };
}

/** An objective is achieved once three quarters of its group's ground units are destroyed (observation posts aside). */
export function objectiveDone(c: Combat, group: number): boolean {
  const units = c.units.filter((u) => u.group === group && !u.air && !u.post);
  if (units.length === 0) return false;
  return units.filter((u) => !u.alive).length / units.length >= 0.75;
}
