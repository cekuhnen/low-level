// Missions: orders, objectives and the password pair, generated from a seed.
// The sector's enemy groups (units.ts) supply the targets: a primary and a secondary
// objective, nearer groups being more likely for the primary.

import type { Combat } from './combat';
import { rng } from './math';
import { REGION } from './region';
import { gridRef, type World } from './terrain';
import type { UnitGroup } from './units';
import { placeTeam, type TeamPlan } from './team';

export type EnemyLine = 1 | 2 | 3;

/** Reality setting: always day, the orders decide, or always night. */
export type TimeOfDay = 'day' | 'orders' | 'night';
/** Reality setting: always clear skies, or weather that changes from mission to mission. */
export type WeatherSetting = 'clear' | 'real';
/** The weather on the day. */
export type Sky = 'clear' | 'haze' | 'mist' | 'gusty';

export const SKIES: Record<Sky, { name: string; visibility: number; sight: number; turbulence: boolean }> = {
  clear: { name: 'clear', visibility: 17000, sight: 1, turbulence: false },
  haze: { name: 'hazy', visibility: 9000, sight: 0.9, turbulence: false },
  mist: { name: 'mist', visibility: 4500, sight: 0.7, turbulence: false },
  gusty: { name: 'gusty', visibility: 14000, sight: 1, turbulence: true },
};

export interface MissionOptions {
  time?: TimeOfDay;
  weather?: WeatherSetting;
}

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
  /** Flown in the dark: the sight switches to infrared, enemy eyes reach less far. */
  night: boolean;
  sky: Sky;
  /** Haze limit, metres: past it everything fades into the sky. */
  visibility: number;
  /** A ground team with a laser designator overlooking the primary, or null (team.ts). */
  team: TeamPlan | null;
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


function objective(g: UnitGroup): Objective {
  return { group: g.id, label: g.label, task: TASKS[g.label] ?? `DESTROY ${g.label}`, x: g.x, z: g.z, grid: gridRef(g.x, g.z) };
}

export function generateMission(seed: number, world: World, groups: UnitGroup[], line: EnemyLine, opts: MissionOptions = {}): Mission {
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
  let hour = 5 + Math.floor(rand() * 10);
  // time of day and weather have their own stream, so the targets stay the same whatever the settings
  const skyRand = rng(seed * 13 + 3);
  const time = opts.time ?? 'day';
  const night = time === 'night' || (time === 'orders' && skyRand() < 0.3);
  if (night) hour = (21 + Math.floor(skyRand() * 7)) % 24;
  let kind: Sky = 'clear';
  if (opts.weather === 'real') {
    const r = skyRand();
    // the region's odds: Europe 40% clear, the desert mostly clear, the jungle mostly misty
    const [c, h, m] = REGION.skies;
    kind = r < c ? 'clear' : r < c + h ? 'haze' : r < c + h + m ? 'mist' : 'gusty';
  }
  // drawn in the same order as before the weather existed, so old seeds give the same orders
  const orderNo = `86-${String(100 + Math.floor(rand() * 900))}`;
  const minutes = rand() < 0.5 ? '00' : '30';
  const baseWind = Math.round(rand() * 18);
  const windFrom = Math.round(rand() * 35) * 10;
  // the same draw spread over the region's range: Europe 38 to 78 F, Middle East 70 to 108 F
  const [lo, hi] = REGION.temp;
  const tempF = lo + Math.round(rand() * (hi - lo));
  return {
    seed,
    orderNo,
    region: REGION.name,
    unit: REGION.unit,
    password,
    countersign,
    hHour: `${String(hour).padStart(2, '0')}${minutes}`,
    primary: objective(primary),
    secondary: objective(secondary),
    line,
    windKt: kind === 'gusty' ? baseWind + 12 : opts.weather === 'clear' ? Math.min(baseWind, 10) : baseWind,
    windFrom,
    tempF: night ? tempF - 8 : tempF,
    night,
    sky: kind,
    visibility: SKIES[kind].visibility,
    team: placeTeam(world, seed, primary, groups),
  };
}

/** An objective is achieved once three quarters of its group's ground units are destroyed (observation posts aside). */
export function objectiveDone(c: Combat, group: number): boolean {
  const units = c.units.filter((u) => u.group === group && !u.air && !u.post);
  if (units.length === 0) return false;
  return units.filter((u) => !u.alive).length / units.length >= 0.75;
}
