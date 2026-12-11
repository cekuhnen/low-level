// Combat, the player's side: TADS targeting and the four weapons against ground units.
//
// TADS: a target within 12 degrees of the crosshair, in view and not hidden behind a hill,
// raises a "TARGET" prompt; Space locks it. Tab locks the target nearest the crosshair, then
// each further Tab steps to the next target in view by range, closest first; Shift+Tab steps
// back. The TADS turret turns 120 degrees either side of the nose (30 up, 60 down), so the
// lock holds through turns until the target dies, goes out of range or behind a hill.
//
// Weapons (4 / 5 / 6 / 7 select, Space fires):
//   Sidewinder  air targets only (none on the ground side of the war).
//   Rockets     a pair, unguided, along the nose. Good against soft targets and light armour.
//               Easy flight lays them on a lock within 3 degrees of the nose. Realistic flight
//               is as in the AH-64: the pylons tilt to set the range, but nothing moves them
//               sideways, so the pilot turns the nose onto the steering cue (rocketCue).
//   Hellfire    needs a lock, follows the current lock to impact (re-aim it by locking
//               something else), arms after 250 m. Kills armour and bunkers, not soft targets.
//   Cannon      burst mode: 20 rounds per press. Auto fire: as long as the trigger is held.
//               Slaved to the lock (up to 90 degrees off the nose), otherwise fires along the
//               line of sight. Spreads with range and with angle off the nose. When the target
//               it is firing at dies or the lock drops, it ceases fire rather than swinging
//               forward and carrying on.
//
// Countermeasures: C chaff (breaks radar tracking for 10 to 20 s), F flares (IR missiles in
// flight may take them), Shift+C radar jammer and Shift+F IR jammer (also 8 and 0; on/off; they also make you easier
// to see). Enemy detection, fire and the Hinds are in enemy.ts; damage in damage.ts.
//
// Pure simulation: no three.js, no DOM. Seeded randomness, so tests are repeatable.

import type { Heli } from './flight';
import { DEG, G, rng } from './math';
import { terrainHeight, type World } from './terrain';
import { add, dot, len, norm, segmentSphere, sub, turnToward, type Vec3 } from './vec';
import { applyDamage, createDamage, SYS, type Damage } from './damage';
import { BASE_SKILL, createThreatStates, decoyMissiles, stepEnemies, type EnemyMissile, type Skill, type ThreatState } from './enemy';
import { placeUnits, THREATS, threatOf, UNIT_TYPES, type Armor, type Unit, type UnitGroup } from './units';
import type { EnemyLine } from './mission';

export type Weapon = 'sidewinder' | 'rockets' | 'hellfire' | 'cannon';

export interface Stores {
  sidewinder: number;
  rockets: number;
  hellfire: number;
  cannon: number; // rounds
  chaff: number; // cartridges
  flares: number;
}

export const FULL_STORES: Stores = { sidewinder: 2, rockets: 38, hellfire: 8, cannon: 1200, chaff: 30, flares: 30 };

export type { Vec3 };

export interface Round {
  p: Vec3;
  v: Vec3;
  life: number;
  /** Chance an enemy round that connects counts as a hit; unset means it always does. */
  harm?: number;
  /** An enemy round without a tracer: it flies and hits, but is not seen. */
  dark?: boolean;
  /** A bunker's rifle-calibre machine gun round. */
  mg?: boolean;
  /** Already cracked past the helicopter (fly-by sound played). */
  passed?: boolean;
}

/** A heavy anti-aircraft shell on its way: it bursts where and when its fuze was set. */
export interface Shell {
  p: Vec3;
  v: Vec3;
  /** Seconds to the burst. */
  fuse: number;
}

export interface Missile {
  kind: 'rocket' | 'hellfire' | 'sidewinder';
  /** Sidewinder: the air unit its seeker locked at launch. */
  target?: number;
  p: Vec3;
  v: Vec3;
  life: number;
  travelled: number;
  trail: number;
  /** Seconds since launch. */
  age?: number;
}

export type BlastKind = 'spark' | 'dust' | 'rocket' | 'hellfire' | 'kill' | 'smoke' | 'trail' | 'dud' | 'flare' | 'chaff' | 'flash' | 'flak';

export interface Blast {
  kind: BlastKind;
  p: Vec3;
  age: number;
  life: number;
}

export type CombatSound = 'cannon' | 'rocket' | 'hellfire' | 'explosion' | 'impact' | 'enemyGun' | 'mg' | 'launch' | 'hit' | 'decoy' | 'flyby';

export interface CombatEvent {
  sound: CombatSound;
  p: Vec3;
}

export interface CombatInput {
  firePressed: boolean;
  fireHeld: boolean;
  nextTarget: boolean;
  /** Shift+Tab: the previous target. */
  prevTarget?: boolean;
  select: Weapon | null;
  look: -1 | 0 | 1;
  chaff?: boolean;
  flare?: boolean;
  toggleRadarJam?: boolean;
  toggleIrJam?: boolean;
  /** The cannon fires as long as the trigger is held, not in bursts of 20. */
  autoFire?: boolean;
  /** Realistic flight: rockets get no help left or right, and the ZSU-23-4 fires long bursts. */
  realistic?: boolean;
}

export interface Combat {
  units: Unit[];
  groups: UnitGroup[];
  /** How good the enemy crews are (enemy line). */
  skill: Skill;
  /** The enemy line, for weapons that differ by line (threatOf). */
  line: EnemyLine;
  /** A night mission: enemy eyes reach well under half as far. */
  night: boolean;
  /** Haze or mist on the day: enemy eyes reach this fraction as far. */
  airSight: number;
  /** Times the pilot has been wounded this flight. */
  wounds: number;
  /** Our bases (indexes in world.bases) whose guns fire on us: the countersign was wrong. */
  hostileBases: number[];
  /** Our own units destroyed. */
  friendlyKills: number;
  rounds: Round[];
  missiles: Missile[];
  blasts: Blast[];
  stores: Stores;
  selected: Weapon;
  /** Locked unit id, or null. */
  lock: number | null;
  /** Unit under the crosshair that Space would lock, or null. */
  candidate: number | null;
  /** Line of sight from the cockpit to each unit, refreshed a few units per step. */
  los: boolean[];
  losNext: number;
  gunQueue: number;
  gunCooldown: number;
  /** Seconds to the next round of the burst. */
  gunTimer: number;
  /** The lock the gun was last laid on, or null: losing it means cease fire. */
  gunTarget: number | null;
  /** Don't fire a held Space again until released: it made a lock, or the target died. */
  fireBlocked: boolean;
  nextSide: number;
  kills: number;
  note: string;
  noteAt: number;
  /** Time the last locked target was destroyed (for the TADS screen). */
  destroyedAt: number;
  time: number;
  events: CombatEvent[];
  rand: () => number;
  // ---- the enemy side
  threats: ThreatState[];
  enemyRounds: Round[];
  shells: Shell[];
  enemyMissiles: EnemyMissile[];
  damage: Damage;
  radarJam: boolean;
  irJam: boolean;
  chaffUntil: number;
  /** Last time the player fired (firing gives you away). */
  firedAt: number;
  /** Last hit taken, and the latest alert for the radio ("HIT! PORT ENGINE DAMAGED"). */
  hitAt: number;
  /** Last time a machine gun round did harm: one burst does harm once at most. */
  mgHitAt: number;
  /** Last near-miss crack. */
  flybyAt: number;
  alert: string;
  alertAt: number;
  /** Last "TRIPLE A" call. */
  aaaCallAt: number;
  /** Per group: until when it is on the alert after an observation post saw you (combat time). */
  alerted: number[];
  /** Set when damage brings the craft down: the crash reason. */
  downed: string | null;
}

// ---------------------------------------------------------------- numbers

const EYE = 2.4;
export const TADS_RANGE = 6000;
const PROMPT_ANGLE = 12 * DEG;
/** How far the TADS turret turns from the nose. */
const GIMBAL_AZ = 120 * DEG;
const GIMBAL_UP = 30 * DEG;
const GIMBAL_DOWN = 60 * DEG;
/** Half-angles of what the window shows (front and side views alike). */
const VIEW_H = 39 * DEG;
const VIEW_V = 26 * DEG;

const ROUND_SPEED = 805;
const ROUND_LIFE = 2.6;
const ROUNDS_PER_BURST = 20;
const JAM_PAUSE = 0.4;
/** The M230 chain gun: 625 rounds a minute, a heavy steady chug. */
const GUN_RATE = 625 / 60;
/** Chain gun dispersion (1 sigma, radians) at 1.5 km: 3 mrad, about 4.5 m across a truck at that range. */
const GUN_SIGMA_FAR = 0.003;
const GUN_SIGMA_RANGE = 1500;
/** Share of that spread left at point blank: the closer the target, the tighter the rounds group. */
const GUN_SIGMA_NEAR = 0.3;
const ROCKET_SPEED = 600;
const ROCKET_LIFE = 3.5;
/** Hydra 70s are an area weapon, but a pair should land a few metres apart, not tens. */
const ROCKET_SPREAD = 0.004;
/** How far the pylons tilt from the airframe (AH-64: 15 degrees down to 4.9 up). */
const PYLON_UP = 4.9 * DEG;
const PYLON_DOWN = 15 * DEG;
/** Realistic: a lock this close to the nose gives the rockets its range. */
const ROCKET_RANGING_AZ = 30 * DEG;
/** Unlocked, the guns and rockets are laid on the ground under the crosshair out to this range. */
const SIGHT_RANGE = 1500;
const HELLFIRE_SPEED = 420;
const HELLFIRE_ACCEL = 160;
const HELLFIRE_TURN = 1.1; // rad/s
const HELLFIRE_ARM = 250;
const HELLFIRE_ARC = 35 * DEG;
/**
 * A Hellfire flies a lofted arc, as in the original: it leaves its rail angled out and up,
 * climbs, and curves down onto the target. It aims this far above the target per metre of
 * ground still to cover (capped), so the aim point sinks as it closes.
 */
const HELLFIRE_LOFT = 0.12;
const HELLFIRE_LOFT_MAX = 110;
/** Launch angles off the nose: outward to the rail's side, and up. */
const HELLFIRE_KICK_OUT = 9 * DEG;
const HELLFIRE_KICK_UP = 5 * DEG;
const SIDEWINDER_SPEED = 800;
const SIDEWINDER_TURN = 0.9;
const SIDEWINDER_FUSE = 9;
/** Off the rail it flies straight for this long while the motor builds speed; the fins have no bite yet. */
const SIDEWINDER_COAST = 0.35;
/** Then the turn rate comes up with its speed, reaching the full rate after this many more seconds. */
const SIDEWINDER_BITE = 1.1;
const GUN_AZIMUTH = 95 * DEG;

type Hit = 'round' | 'rocket' | 'hellfire' | 'sidewinder';
const DAMAGE: Record<Hit, Record<Armor, number>> = {
  sidewinder: { soft: 0, light: 12, heavy: 0, bunker: 0 },
  round: { soft: 1, light: 0.5, heavy: 0.12, bunker: 0.05 },
  rocket: { soft: 8, light: 5, heavy: 2.5, bunker: 1.5 },
  hellfire: { soft: 1.5, light: 12, heavy: 14, bunker: 14 },
};
const SPLASH = { rocket: 12, hellfire: 8, sidewinder: 6 };

const BLAST_LIFE: Record<BlastKind, number> = { spark: 0.15, dust: 0.5, rocket: 0.8, hellfire: 1.2, kill: 2.5, smoke: 1.6, trail: 3.5, dud: 0.4, flare: 2.2, chaff: 6, flash: 0.2, flak: 4 };

export const WEAPON_NAMES: Record<Weapon, string> = { sidewinder: 'SIDEWINDER', rockets: 'ROCKETS', hellfire: 'HELLFIRE', cannon: 'CANNON' };

// ---------------------------------------------------------------- vectors

/** Body (or view) vector to world, same rotation as the cockpit camera: Ry(-hdg) Rx(pitch) Rz(-roll). */
function toWorld(h: Heli, v: Vec3): Vec3 {
  let [x, y, z] = v;
  const r = -h.roll, p = h.pitch, a = -h.heading;
  [x, y] = [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
  [y, z] = [y * Math.cos(p) - z * Math.sin(p), y * Math.sin(p) + z * Math.cos(p)];
  [x, z] = [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
  return [x, y, z];
}

export interface Axes {
  fwd: Vec3;
  right: Vec3;
  up: Vec3;
}

/** World axes of the current view: ahead, or turned 90 degrees to either side. */
export function viewAxes(h: Heli, look: -1 | 0 | 1): Axes {
  const a = look * (Math.PI / 2);
  return {
    fwd: toWorld(h, [Math.sin(a), 0, -Math.cos(a)]),
    right: toWorld(h, [Math.cos(a), 0, Math.sin(a)]),
    up: toWorld(h, [0, 1, 0]),
  };
}

export function eyePos(h: Heli): Vec3 {
  return add([h.x, h.y, h.z], toWorld(h, [0, EYE, 0]));
}

export function unitCentre(u: Unit): Vec3 {
  return [u.x, u.y + UNIT_TYPES[u.kind].height, u.z];
}

/** Horizontal and vertical angle of a direction off the view's axis; z < 0 means behind. */
function viewAngles(ax: Axes, d: Vec3): { h: number; v: number; z: number } {
  const z = dot(d, ax.fwd);
  return { h: Math.atan2(dot(d, ax.right), z), v: Math.atan2(dot(d, ax.up), z), z };
}

function inView(ax: Axes, d: Vec3): boolean {
  const a = viewAngles(ax, d);
  return a.z > 0 && Math.abs(a.h) < VIEW_H && Math.abs(a.v) < VIEW_V;
}

/** Azimuth (positive right) and elevation of a direction off the nose, radians. */
export function noseAngles(h: Heli, d: Vec3): { az: number; el: number } {
  const ax = viewAxes(h, 0);
  const f = dot(d, ax.fwd), r = dot(d, ax.right), u = dot(d, ax.up);
  return { az: Math.atan2(r, f), el: Math.atan2(u, Math.hypot(f, r)) };
}

/** Within the TADS turret's reach. */
function inGimbal(h: Heli, d: Vec3): boolean {
  const a = noseAngles(h, d);
  return Math.abs(a.az) <= GIMBAL_AZ && a.el <= GIMBAL_UP && a.el >= -GIMBAL_DOWN;
}

/** True when no hill stands between the two points. */
export function lineOfSight(world: World, a: Vec3, b: Vec3): boolean {
  const d = len(sub(b, a));
  const n = Math.ceil(d / 40);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    const z = a[2] + (b[2] - a[2]) * t;
    if (terrainHeight(world, x, z) > y + 0.5) return false;
  }
  return true;
}

// ---------------------------------------------------------------- setup

export function createCombat(world: World, seed: number): Combat {
  const { units, groups } = placeUnits(world, seed);
  return {
    units,
    groups,
    skill: BASE_SKILL,
    line: 3,
    night: false,
    airSight: 1,
    wounds: 0,
    hostileBases: [],
    friendlyKills: 0,
    rounds: [],
    missiles: [],
    blasts: [],
    stores: { ...FULL_STORES },
    selected: 'cannon',
    lock: null,
    candidate: null,
    los: units.map(() => false),
    losNext: 0,
    gunQueue: 0,
    gunCooldown: 0,
    gunTimer: 0,
    gunTarget: null,
    fireBlocked: false,
    nextSide: 1,
    kills: 0,
    note: '',
    noteAt: -99,
    destroyedAt: -99,
    time: 0,
    events: [],
    rand: rng(seed ^ 0x5eed),
    threats: createThreatStates(units),
    enemyRounds: [],
    shells: [],
    enemyMissiles: [],
    damage: createDamage(),
    radarJam: false,
    irJam: false,
    chaffUntil: -99,
    firedAt: -99,
    hitAt: -99,
    mgHitAt: -99,
    flybyAt: -99,
    alert: '',
    alertAt: -99,
    aaaCallAt: -99,
    alerted: groups.map(() => -99),
    downed: null,
  };
}

function note(c: Combat, s: string) {
  c.note = s;
  c.noteAt = c.time;
}

function blast(c: Combat, kind: BlastKind, p: Vec3) {
  c.blasts.push({ kind, p, age: 0, life: BLAST_LIFE[kind] });
}

/** Roughly normal random number, mean 0, deviation about 1. */
function gauss(rand: () => number): number {
  return (rand() + rand() + rand() + rand() - 2) * 1.73;
}

/**
 * Launch direction from p so a projectile leaving at `speed` (plus the carrier's velocity v)
 * and falling at `fall` m/s² passes through the point `at`.
 */
function aimFrom(p: Vec3, at: Vec3, v: Vec3, speed: number, fall: number): Vec3 {
  let t = len(sub(at, p)) / speed;
  let dir: Vec3 = norm(sub(at, p));
  for (let i = 0; i < 3; i++) {
    const need = sub(add(at, [0, 0.5 * fall * t * t, 0], 1), add(p, v, t));
    dir = norm(need);
    t = len(need) / speed;
  }
  return dir;
}

/**
 * The point under the crosshair the weapons are laid on: the locked target if it is ahead,
 * else where the line of sight meets the ground, else 1 km out.
 */
function sightPoint(c: Combat, h: Heli, world: World): Vec3 {
  const nose = viewAxes(h, 0);
  const eye = eyePos(h);
  const t = c.lock !== null ? c.units[c.lock] : null;
  if (t && t.alive) {
    const tc = unitCentre(t);
    const a = viewAngles(nose, sub(tc, eye));
    if (a.z > 0 && Math.abs(a.h) < 3 * DEG && Math.abs(a.v) < 3 * DEG) return tc;
  }
  for (let r = 50; r <= SIGHT_RANGE; r += 25) {
    const q = add(eye, nose.fwd, r);
    if (q[1] <= terrainHeight(world, q[0], q[2])) return q;
  }
  return add(eye, nose.fwd, SIGHT_RANGE);
}

/**
 * Realistic rockets: the pylons only tilt. A lock gives the range and height, but the aim
 * point stays in the airframe's own pitch plane and sideways drift is left uncorrected.
 */
function pylonSolution(c: Combat, h: Heli, world: World): { at: Vec3; v: Vec3 } {
  const nose = viewAxes(h, 0);
  const eye = eyePos(h);
  const v: Vec3 = [h.vx, h.vy, h.vz];
  const noDrift = add(v, nose.right, -dot(v, nose.right));
  const t = c.lock !== null ? c.units[c.lock] : null;
  if (t && t.alive) {
    const d = sub(unitCentre(t), eye);
    const a = noseAngles(h, d);
    if (Math.abs(a.az) < ROCKET_RANGING_AZ && a.el <= PYLON_UP && a.el >= -PYLON_DOWN) {
      return { at: add(unitCentre(t), nose.right, -dot(d, nose.right)), v: noDrift };
    }
  }
  // no range from a lock: the ground under the crosshair, as in easy flight
  return { at: sightPoint({ ...c, lock: null }, h, world), v: noDrift };
}

/** The rocket steering cue for the lock (realistic flight). */
export interface RocketCue {
  /** Turn the nose this far to put the rockets on the target, radians, positive right. */
  steer: number;
  /** The pylons cannot tilt far enough: pitch the nose up (1) or down (-1); 0 in reach. */
  pitch: -1 | 0 | 1;
  /** Fire now and the rockets are on. */
  onTarget: boolean;
}

export function rocketCue(c: Combat, h: Heli): RocketCue | null {
  const u = c.lock !== null ? c.units[c.lock] : null;
  if (!u || !u.alive) return null;
  const nose = viewAxes(h, 0);
  const d = sub(unitCentre(u), eyePos(h));
  const ahead = dot(d, nose.fwd);
  const v: Vec3 = [h.vx, h.vy, h.vz];
  const flight = len(d) / (ROCKET_SPEED + dot(v, nose.fwd));
  // where the target sits sideways, less where drift will carry the rockets
  const miss = dot(d, nose.right) - dot(v, nose.right) * flight;
  // behind the nose: hold the cue hard over to the side to turn
  const steer = ahead > 0 ? Math.atan2(miss, ahead) : miss < 0 ? -Math.PI / 2 : Math.PI / 2;
  const el = noseAngles(h, d).el;
  const pitch = el > PYLON_UP ? 1 : el < -PYLON_DOWN ? -1 : 0;
  return { steer, pitch, onTarget: ahead > 0 && pitch === 0 && Math.abs(miss) < UNIT_TYPES[u.kind].radius + 2 };
}

function scatter(rand: () => number, dir: Vec3, ax: Axes, sigma: number): Vec3 {
  return norm(add(add(dir, ax.right, gauss(rand) * sigma), ax.up, gauss(rand) * sigma));
}

// ---------------------------------------------------------------- step

/** Enemy units visible to TADS in the current view, nearest the crosshair first. */
export function visibleTargets(c: Combat, h: Heli, look: -1 | 0 | 1): number[] {
  const ax = viewAxes(h, look);
  const eye = eyePos(h);
  const list: { id: number; a: number }[] = [];
  for (const u of c.units) {
    if (!u.alive || !u.enemy || !c.los[u.id]) continue;
    const d = sub(unitCentre(u), eye);
    if (len(d) > TADS_RANGE || !inView(ax, d)) continue;
    const a = viewAngles(ax, d);
    list.push({ id: u.id, a: Math.hypot(a.h, a.v) });
  }
  return list.sort((a, b) => a.a - b.a).map((e) => e.id);
}

/** Target ids ordered by range, closest first. */
function byRange(c: Combat, h: Heli, ids: number[]): number[] {
  return [...ids].sort((a, b) => rangeTo(h, c.units[a]) - rangeTo(h, c.units[b]));
}

export function stepCombat(c: Combat, h: Heli, world: World, input: CombatInput, dt: number) {
  c.time += dt;
  c.events = [];
  const eye = eyePos(h);
  const ax = viewAxes(h, input.look);

  // line of sight, a few units per step
  for (let k = 0; k < 3 && c.units.length; k++) {
    const u = c.units[c.losNext];
    c.los[u.id] = u.alive && lineOfSight(world, eye, unitCentre(u));
    c.losNext = (c.losNext + 1) % c.units.length;
  }

  const optics = c.damage.systems[SYS.optics];
  // damaged nose optics lose the lock now and then; destroyed ones lose it for good
  if (c.lock !== null && (optics === 2 || (optics === 1 && c.rand() < 0.4 * dt))) {
    c.lock = null;
    note(c, optics === 2 ? 'TADS FAILED' : 'TADS ERRATIC');
  }
  // the lock holds while the target is alive, in view and in sight
  if (c.lock !== null) {
    const u = c.units[c.lock];
    const d = sub(unitCentre(u), eye);
    const ok = u.alive && len(d) < TADS_RANGE * 1.1 && inGimbal(h, d) && lineOfSight(world, eye, unitCentre(u));
    if (!ok) {
      c.lock = null;
      if (u.alive) note(c, 'LOCK LOST');
    }
  }

  // the TARGET prompt: the unlocked unit closest to the crosshair
  c.candidate = null;
  if (c.lock === null && optics < 2) {
    let best = PROMPT_ANGLE;
    for (const u of c.units) {
      if (!u.alive || !u.enemy || !c.los[u.id]) continue;
      const d = sub(unitCentre(u), eye);
      if (len(d) > TADS_RANGE) continue;
      const a = viewAngles(ax, d);
      if (a.z <= 0) continue;
      const off = Math.hypot(a.h, a.v);
      if (off < best) {
        best = off;
        c.candidate = u.id;
      }
    }
  }

  if (input.select) c.selected = input.select;

  const cycle = input.nextTarget || input.prevTarget;
  if (cycle && optics === 2) note(c, 'TADS FAILED');
  else if (cycle) {
    const list = visibleTargets(c, h, input.look);
    if (list.length === 0) note(c, 'NO TARGETS IN VIEW');
    else if (c.lock === null || !list.includes(c.lock)) {
      // first press: what you are pointing at (Shift+Tab: the farthest)
      c.lock = input.prevTarget ? byRange(c, h, list)[list.length - 1] : list[0];
    } else {
      const order = byRange(c, h, list);
      const i = order.indexOf(c.lock);
      c.lock = order[(i + (input.prevTarget ? -1 : 1) + order.length) % order.length];
    }
  }

  if (!input.fireHeld) c.fireBlocked = false;
  // the target the gun was firing at is gone: stop, don't swing forward and carry on
  if (c.gunTarget !== null && c.lock === null) {
    ceaseFire(c);
    if (input.fireHeld) c.fireBlocked = true;
  }
  // auto fire stops the moment the trigger is released
  if (input.autoFire && ((!input.fireHeld && !input.firePressed) || c.selected !== 'cannon')) ceaseFire(c);
  if (input.firePressed) {
    if (c.lock === null && c.candidate !== null) {
      c.lock = c.candidate;
      c.candidate = null;
      c.fireBlocked = true;
    } else fire(c, h, world, input.look, input.realistic);
  } else if (input.autoFire && input.fireHeld && !c.fireBlocked && c.selected === 'cannon' && c.gunCooldown <= 0 && c.stores.cannon > 0) {
    fire(c, h, world, input.look, input.realistic);
  }

  // gun: the rounds go out at the chain gun's rate
  c.gunCooldown -= dt;
  if (c.gunQueue > 0) {
    c.gunTimer -= dt;
    while (c.gunQueue > 0 && c.gunTimer <= 0) {
      c.gunQueue--;
      c.stores.cannon--;
      c.gunTimer += 1 / GUN_RATE;
      c.gunTarget = c.lock;
      c.firedAt = c.time;
      spawnRound(c, h, world, input.look);
    }
  } else c.gunTimer = 0;

  countermeasures(c, h, input);
  stepRounds(c, world, dt);
  stepMissiles(c, world, dt);
  stepEnemies(c, h, world, dt, input.realistic);
  wingStations(c);
  const reason = applyDamage(c.damage, h, c.time, dt);
  if (reason && !c.downed) c.downed = reason;
  for (const b of c.blasts) b.age += dt;
  c.blasts = c.blasts.filter((b) => b.age < b.life);
}

/** Drop whatever is left of the burst. */
function ceaseFire(c: Combat) {
  c.gunQueue = 0;
  c.gunTarget = null;
  c.gunCooldown = Math.min(c.gunCooldown, 1 / GUN_RATE);
}

function fire(c: Combat, h: Heli, world: World, look: -1 | 0 | 1, realisticRockets = false) {
  const s = c.stores;
  const eye = eyePos(h);
  const nose = viewAxes(h, 0);
  switch (c.selected) {
    case 'sidewinder': {
      if (s.sidewinder <= 0) {
        note(c, 'NO SIDEWINDERS');
        return;
      }
      const t = c.lock !== null ? c.units[c.lock] : null;
      if (!t || !UNIT_TYPES[t.kind].air) {
        note(c, c.units.some((u) => u.alive && u.air) ? 'LOCK AN AIR TARGET' : 'NO AIR TARGETS');
        return;
      }
      s.sidewinder--;
      c.firedAt = c.time;
      const p = add(add(eye, nose.right, c.nextSide * 3), nose.up, -1.5);
      c.nextSide = -c.nextSide;
      c.missiles.push({ kind: 'sidewinder', target: t.id, p, v: add([h.vx, h.vy, h.vz], nose.fwd, 120), life: 25, travelled: 0, trail: 0 });
      c.events.push({ sound: 'hellfire', p: eye });
      return;
    }
    case 'cannon':
      if (c.gunCooldown > 0) return;
      if (s.cannon <= 0) {
        note(c, 'GUN EMPTY');
        return;
      }
      if (c.damage.systems[SYS.gun] === 2) {
        note(c, 'GUN INOPERATIVE');
        return;
      }
      if (c.damage.systems[SYS.gun] === 1 && c.rand() < 0.4) {
        c.gunCooldown = JAM_PAUSE;
        note(c, 'GUN JAMMED');
        return;
      }
      c.firedAt = c.time;
      // auto fire is fed 20 rounds at a time, so one runs straight into the next
      c.gunQueue = Math.min(ROUNDS_PER_BURST, s.cannon);
      c.gunCooldown = c.gunQueue / GUN_RATE;
      return;
    case 'rockets': {
      if (look !== 0) {
        note(c, 'LOOK AHEAD TO FIRE');
        return;
      }
      if (s.rockets <= 0) {
        note(c, 'NO ROCKETS');
        return;
      }
      c.firedAt = c.time;
      for (const side of [-1, 1]) {
        if (s.rockets <= 0) break;
        s.rockets--;
        // a damaged wing station throws its rockets wide
        const wing = c.damage.systems[side < 0 ? SYS.portWing : SYS.stbdWing];
        const p = add(add(eye, nose.right, side * 1.8), nose.up, -2);
        // the pods are harmonised on the aim point, drop allowed for
        const aim = realisticRockets ? pylonSolution(c, h, world) : { at: sightPoint(c, h, world), v: [h.vx, h.vy, h.vz] as Vec3 };
        const dir = scatter(c.rand, aimFrom(p, aim.at, aim.v, ROCKET_SPEED, G * 0.3), nose, wing ? 0.025 : ROCKET_SPREAD);
        c.missiles.push({ kind: 'rocket', p, v: add([h.vx, h.vy, h.vz], dir, ROCKET_SPEED), life: ROCKET_LIFE, travelled: 0, trail: 0 });
      }
      c.events.push({ sound: 'rocket', p: eye });
      return;
    }
    case 'hellfire': {
      if (look !== 0) {
        note(c, 'LOOK AHEAD TO FIRE');
        return;
      }
      if (s.hellfire <= 0) {
        note(c, 'NO HELLFIRES');
        return;
      }
      if (c.lock === null) {
        note(c, 'HELLFIRE NEEDS A LOCK');
        return;
      }
      const a = viewAngles(nose, sub(unitCentre(c.units[c.lock]), eye));
      if (Math.abs(a.h) > HELLFIRE_ARC) {
        note(c, 'TARGET OUT OF ARC');
        return;
      }
      s.hellfire--;
      c.firedAt = c.time;
      c.nextSide = -c.nextSide;
      const p = add(add(eye, nose.right, c.nextSide * 2.2), nose.up, -2);
      const out = add(add(nose.fwd, nose.right, c.nextSide * Math.tan(HELLFIRE_KICK_OUT)), nose.up, Math.tan(HELLFIRE_KICK_UP));
      c.missiles.push({ kind: 'hellfire', p, v: add([h.vx, h.vy, h.vz], norm(out), 60), life: 22, travelled: 0, trail: 0 });
      c.events.push({ sound: 'hellfire', p: eye });
      return;
    }
  }
}

/** Angular spread of the burst at a given range; off-axis turret angles add to it (0..1 of the traverse). */
export function gunSigma(range: number, offAxis = 0): number {
  const r = Math.min(1.5, Math.max(0, range / GUN_SIGMA_RANGE));
  return GUN_SIGMA_FAR * (GUN_SIGMA_NEAR + (1 - GUN_SIGMA_NEAR) * r) * (1 + 1.5 * offAxis);
}

function spawnRound(c: Combat, h: Heli, world: World, look: -1 | 0 | 1) {
  const nose = viewAxes(h, 0);
  const eye = eyePos(h);
  const origin = add(add(eye, nose.fwd, 3), nose.up, -2.5);
  let dir = viewAxes(h, look).fwd;
  let sigma = gunSigma(1000);
  // slaved to the lock while the target is within the turret's reach
  const target = c.lock !== null ? c.units[c.lock] : null;
  if (target && target.alive) {
    const tc = unitCentre(target);
    const d = sub(tc, origin);
    const a = viewAngles(nose, d);
    if (Math.abs(a.h) <= GUN_AZIMUTH) {
      dir = aimFrom(origin, tc, [h.vx, h.vy, h.vz], ROUND_SPEED, G);
      sigma = gunSigma(len(d), Math.abs(a.h) / GUN_AZIMUTH);
    }
  } else if (look === 0) {
    // unlocked, the gun is laid on the crosshair at the sight range
    const at = sightPoint(c, h, world);
    dir = aimFrom(origin, at, [h.vx, h.vy, h.vz], ROUND_SPEED, G);
    sigma = gunSigma(len(sub(at, origin)));
  } else {
    const a = viewAngles(nose, dir);
    sigma = gunSigma(1000, Math.abs(a.h) / GUN_AZIMUTH);
  }
  dir = scatter(c.rand, dir, nose, sigma);
  c.rounds.push({ p: origin, v: add([h.vx, h.vy, h.vz], dir, ROUND_SPEED), life: ROUND_LIFE });
  c.events.push({ sound: 'cannon', p: eye });
}

/** First live unit the segment runs into: the unit and the hit point. */
function hitUnit(c: Combat, p0: Vec3, p1: Vec3): { u: Unit; p: Vec3 } | null {
  let best: { u: Unit; p: Vec3; t: number } | null = null;
  const minX = Math.min(p0[0], p1[0]) - 10, maxX = Math.max(p0[0], p1[0]) + 10;
  const minZ = Math.min(p0[2], p1[2]) - 10, maxZ = Math.max(p0[2], p1[2]) + 10;
  for (const u of c.units) {
    if (!u.alive || u.x < minX || u.x > maxX || u.z < minZ || u.z > maxZ) continue;
    const t = segmentSphere(p0, p1, unitCentre(u), UNIT_TYPES[u.kind].radius);
    if (t >= 0 && (!best || t < best.t)) best = { u, t, p: add(p0, sub(p1, p0), t) };
  }
  return best;
}

function stepRounds(c: Combat, world: World, dt: number) {
  const keep: Round[] = [];
  for (const r of c.rounds) {
    r.v[1] -= G * dt;
    const p1 = add(r.p, r.v, dt);
    r.life -= dt;
    const hit = hitUnit(c, r.p, p1);
    if (hit) {
      blast(c, 'spark', hit.p);
      damage(c, hit.u, 'round', 1);
      continue;
    }
    const ground = terrainHeight(world, p1[0], p1[2]);
    if (p1[1] <= ground) {
      if (c.rand() < 0.4) blast(c, 'dust', [p1[0], ground, p1[2]]);
      continue;
    }
    r.p = p1;
    if (r.life > 0) keep.push(r);
  }
  c.rounds = keep;
}

function stepMissiles(c: Combat, world: World, dt: number) {
  const keep: Missile[] = [];
  for (const m of c.missiles) {
    if (m.kind === 'rocket') m.v[1] -= G * 0.3 * dt;
    else if (m.kind === 'hellfire') guideHellfire(c, m, dt);
    else guideSidewinder(c, m, dt);
    m.age = (m.age ?? 0) + dt;
    const p1 = add(m.p, m.v, dt);
    m.travelled += len(m.v) * dt;
    m.life -= dt;
    m.trail -= dt;
    if (m.trail <= 0) {
      blast(c, 'smoke', [...m.p] as Vec3);
      m.trail = 0.02;
    }
    let hit = hitUnit(c, m.p, p1);
    // proximity fuse on the Sidewinder
    if (!hit && m.kind === 'sidewinder' && m.target !== undefined) {
      const t = c.units[m.target];
      if (t.alive && len(sub(unitCentre(t), p1)) < SIDEWINDER_FUSE) hit = { u: t, p: p1 };
    }
    const ground = terrainHeight(world, p1[0], p1[2]);
    if (hit || p1[1] <= ground) {
      const at: Vec3 = hit ? hit.p : [p1[0], ground, p1[2]];
      explode(c, m, at, hit?.u ?? null);
      continue;
    }
    m.p = p1;
    if (m.life > 0) keep.push(m);
  }
  c.missiles = keep;
}

/** Fire and forget: the seeker stays on the air unit it saw at launch. */
function guideSidewinder(c: Combat, m: Missile, dt: number) {
  const speed = Math.min(SIDEWINDER_SPEED, len(m.v) + 300 * dt);
  let dir = norm(m.v);
  const t = m.target !== undefined ? c.units[m.target] : null;
  if (t && t.alive) {
    const tc = unitCentre(t);
    const tgo = len(sub(tc, m.p)) / speed;
    const a = t.air;
    const lead: Vec3 = a ? add(tc, [a.vx, a.vy, a.vz], tgo) : tc;
    // steering authority follows airspeed: none off the rail, full once it has got up to speed
    const bite = Math.min(1, Math.max(0, ((m.age ?? 0) - SIDEWINDER_COAST) / SIDEWINDER_BITE));
    dir = turnToward(dir, norm(sub(lead, m.p)), SIDEWINDER_TURN * bite * dt);
  }
  m.v = [dir[0] * speed, dir[1] * speed, dir[2] * speed];
}

function guideHellfire(c: Combat, m: Missile, dt: number) {
  const speed = Math.min(HELLFIRE_SPEED, len(m.v) + HELLFIRE_ACCEL * dt);
  let dir = norm(m.v);
  // follows whatever is locked now, so a new lock re-aims a missile in flight
  const target = c.lock !== null ? c.units[c.lock] : null;
  if (target && target.alive) {
    const tc = unitCentre(target);
    const ground = Math.hypot(tc[0] - m.p[0], tc[2] - m.p[2]);
    const loft = Math.min(HELLFIRE_LOFT_MAX, ground * HELLFIRE_LOFT * Math.min(1, Math.max(0, (ground - 150) / 300)));
    // the seeker steers gently while the motor boosts, so the kick off the rail shows as a curve
    const ease = Math.min(1, 0.2 + (m.age ?? 0) / 1.5);
    dir = turnToward(dir, norm(sub([tc[0], tc[1] + loft, tc[2]], m.p)), HELLFIRE_TURN * ease * dt);
  }
  m.v = [dir[0] * speed, dir[1] * speed, dir[2] * speed];
}

function explode(c: Combat, m: Missile, at: Vec3, direct: Unit | null) {
  if (m.kind === 'hellfire' && m.travelled < HELLFIRE_ARM) {
    blast(c, 'dud', at);
    note(c, 'HELLFIRE DID NOT ARM');
    return;
  }
  blast(c, m.kind === 'sidewinder' ? 'rocket' : m.kind, at);
  c.events.push({ sound: 'impact', p: at });
  const R = SPLASH[m.kind];
  for (const u of c.units) {
    if (!u.alive) continue;
    const r = UNIT_TYPES[u.kind].radius;
    const d = u === direct ? 0 : Math.max(0, len(sub(unitCentre(u), at)) - r);
    if (d > R) continue;
    damage(c, u, m.kind, 1 - d / R);
  }
}

function damage(c: Combat, u: Unit, kind: Hit, f: number) {
  u.hp -= DAMAGE[kind][UNIT_TYPES[u.kind].armor] * f;
  if (u.hp > 0 || !u.alive) return;
  u.alive = false;
  if (u.enemy) c.kills++;
  else c.friendlyKills++;
  c.los[u.id] = false;
  if (u.air) u.air.falling = true;
  blast(c, 'kill', unitCentre(u));
  c.events.push({ sound: 'explosion', p: unitCentre(u) });
  if (c.lock === u.id) {
    c.lock = null;
    c.destroyedAt = c.time;
    note(c, 'TARGET DESTROYED');
  }
}

/**
 * How well the selected weapon can hit a target at this range (metres) and angle off the
 * nose (radians, either side): 0 out of reach, 1 poor, 2 fair, 3 good. The TADS box gets
 * brighter with it, as in the original. Ranges as in PLAN.md section 5.
 */
export function weaponAccuracy(weapon: Weapon, range: number, offNose: number, air: boolean): 0 | 1 | 2 | 3 {
  const off = Math.abs(offNose);
  const band = (good: number, max: number): 0 | 1 | 2 | 3 => (range <= good ? 3 : range <= (good + max) / 2 ? 2 : range <= max ? 1 : 0);
  switch (weapon) {
    case 'cannon': {
      if (off > GUN_AZIMUTH) return 0;
      const a = off / GUN_AZIMUTH;
      return band(700 - 350 * a, 1500 - 700 * a);
    }
    case 'rockets':
      // they fly where the nose points
      return off > 10 * DEG ? 0 : band(600, 1800);
    case 'hellfire':
      if (off > HELLFIRE_ARC || range < HELLFIRE_ARM) return 0;
      return band(5000, 7000);
    case 'sidewinder':
      if (!air) return 0;
      return range < 300 ? 1 : band(8000, 18000);
  }
}

/** Range in metres from the cockpit to a unit. */
export function rangeTo(h: Heli, u: Unit): number {
  return len(sub(unitCentre(u), eyePos(h)));
}

/** Chaff, flares and the jammers. */
function countermeasures(c: Combat, h: Heli, input: CombatInput) {
  const s = c.stores;
  const launcher = (sys: number) => {
    const st = c.damage.systems[sys];
    return st === 0 || (st === 1 && c.rand() < 0.5);
  };
  const at: Vec3 = [h.x, h.y + 1, h.z];
  if (input.chaff) {
    if (s.chaff < 3) note(c, 'NO CHAFF');
    else {
      s.chaff -= 3;
      if (!launcher(SYS.chaff)) note(c, 'CHAFF FAILED');
      else {
        c.chaffUntil = c.time + 10 + c.rand() * 10;
        // radar trackers lose you and must start again
        c.units.forEach((u, i) => {
          if (threatOf(u.kind, c.line)?.track === 'radar') c.threats[i].track = 0;
        });
        for (let k = 0; k < 3; k++) c.blasts.push({ kind: 'chaff', p: add(at, [(c.rand() - 0.5) * 12, -2 - k * 2, (c.rand() - 0.5) * 12]), age: 0, life: BLAST_LIFE.chaff });
        c.events.push({ sound: 'decoy', p: at });
        note(c, 'CHAFF');
      }
    }
  }
  if (input.flare) {
    if (s.flares < 3) note(c, 'NO FLARES');
    else {
      s.flares -= 3;
      if (!launcher(SYS.flare)) note(c, 'FLARES FAILED');
      else {
        decoyMissiles(c);
        for (let k = 0; k < 3; k++) c.blasts.push({ kind: 'flare', p: add(at, [(c.rand() - 0.5) * 8, -1 - k * 3, (c.rand() - 0.5) * 8]), age: 0, life: BLAST_LIFE.flare });
        c.events.push({ sound: 'decoy', p: at });
        note(c, 'FLARES');
      }
    }
  }
  if (input.toggleRadarJam) {
    c.radarJam = !c.radarJam;
    note(c, c.radarJam ? 'RADAR JAMMER ON' : 'RADAR JAMMER OFF');
  }
  if (input.toggleIrJam) {
    c.irJam = !c.irJam;
    note(c, c.irJam ? 'IR JAMMER ON' : 'IR JAMMER OFF');
  }
}

/** A destroyed wing loses the stores hung on it: half the rockets and Hellfires. */
function wingStations(c: Combat) {
  const d = c.damage;
  ([[SYS.portWing, 0], [SYS.stbdWing, 1]] as const).forEach(([sys, i]) => {
    if (d.systems[sys] === 2 && !d.wingLost[i]) {
      d.wingLost[i] = true;
      c.stores.rockets = Math.floor(c.stores.rockets / 2);
      c.stores.hellfire = Math.floor(c.stores.hellfire / 2);
      note(c, i === 0 ? 'PORT WING STORES LOST' : 'STBD WING STORES LOST');
    }
  });
}

/** What the threat scope shows: bearing relative to the nose (radians) and distance. */
export interface Blip {
  bearing: number;
  dist: number;
  kind: 'tracking' | 'firing' | 'hind' | 'missile';
}

export function threatPicture(c: Combat, h: Heli): Blip[] {
  const out: Blip[] = [];
  const rel = (x: number, z: number) => {
    const b = Math.atan2(x - h.x, -(z - h.z)) - h.heading;
    return { bearing: Math.atan2(Math.sin(b), Math.cos(b)), dist: Math.hypot(x - h.x, z - h.z) };
  };
  c.units.forEach((u, i) => {
    // an observation post only watches: nothing for the warning receiver to pick up
    if (!u.alive || u.post) return;
    const t = c.threats[i];
    if (u.air) {
      // the radar warning receiver picks up a Hind once it is up and about, or close
      const b = rel(u.x, u.z);
      if (u.air.mode !== 'wait' || b.dist < 3000) out.push({ ...b, kind: 'hind' });
      return;
    }
    const need = (THREATS[u.kind]?.trackTime ?? Infinity) * c.skill.track;
    if (t.track > 0.5 && t.seen) out.push({ ...rel(u.x, u.z), kind: t.track >= need ? 'firing' : 'tracking' });
  });
  for (const m of c.enemyMissiles) if (!m.decoyed) out.push({ ...rel(m.p[0], m.p[2]), kind: 'missile' });
  return out;
}
