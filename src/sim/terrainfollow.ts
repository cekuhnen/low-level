// Flying low among the hills: a ground proximity warning, and a height hold that follows the
// terrain (L). The hold works the collective only, looking a few seconds ahead along the
// flight path so it starts climbing before a ridge, not on it; the pilot keeps the cyclic and
// pedals and sets the height with W and S. It flies in Easy and Realistic alike. It climbs at
// most 9 m/s: a slope steeper than that at your speed needs the pilot to slow down, and PULL UP
// says so.

import { collectiveForClimb } from './autopilot';
import { type FlightSettings, type Heli } from './flight';
import { clamp, FT } from './math';
import { groundAt, type World } from './terrain';

/** Ground speed under which the warning stays quiet (landing, hovering), m/s. */
const WARN_SPEED = 12;
/** Warn when the flight path comes within this of the ground (treetops and roofs count), metres. */
const WARN_CLEARANCE = 4;
/** How far ahead the warning looks, seconds. */
const WARN_AHEAD = 5;

/** A climb or sink is quick to stop, so the warning carries it on only this long, seconds. */
const SINK_AHEAD = 2;

/**
 * PULL UP: on the present flight path you would hit the ground within a few seconds. Rising
 * ground ahead is looked for 5 s out; a descent counts only for its first 2 s, so settling
 * down to a low height does not set it off.
 */
export function terrainWarning(world: World, h: Heli): boolean {
  if (h.onGround || h.crashed || Math.hypot(h.vx, h.vz) < WARN_SPEED) return false;
  for (let t = 0.5; t <= WARN_AHEAD; t += 0.5) {
    const x = h.x + h.vx * t, z = h.z + h.vz * t;
    if (h.y + h.vy * Math.min(t, SINK_AHEAD) - groundAt(world, x, z).h < WARN_CLEARANCE) return true;
  }
  return false;
}

export interface HeightHold {
  /** Height above the ground (or treetops) to hold, metres. */
  agl: number;
  /** Realistic: the lever that holds level flight, learnt as it goes. */
  trimLever: number;
}

/** Lowest and highest the hold can be set to, metres (about 30 and 500 ft). */
export const HOLD_MIN = 10;
export const HOLD_MAX = 150;
/** How far ahead it looks for rising ground, seconds. */
const LOOK_AHEAD = 6;
const MAX_CLIMB = 9;
const MAX_SINK = 5;

/** Start holding about the present height, rounded to 10 ft. */
export function startHeightHold(h: Heli): HeightHold {
  const step = 10 * FT;
  return { agl: clamp(Math.round(h.agl / step) * step, HOLD_MIN, HOLD_MAX), trimLever: h.lever };
}

/** Raise or lower the held height by `dm` metres. */
export function nudgeHeightHold(hold: HeightHold, dm: number) {
  hold.agl = clamp(hold.agl + dm, HOLD_MIN, HOLD_MAX);
}

/** The ground the hold must clear: the highest point under the next few seconds of flight path. */
export function groundAhead(world: World, h: Heli): number {
  let top = groundAt(world, h.x, h.z).h;
  for (let t = 0.5; t <= LOOK_AHEAD; t += 0.5) top = Math.max(top, groundAt(world, h.x + h.vx * t, h.z + h.vz * t).h);
  return top;
}

/** The collective for this step. */
export function heightHoldCollective(hold: HeightHold, world: World, h: Heli, s: FlightSettings, dt: number): number {
  const target = groundAhead(world, h) + hold.agl;
  const vyWant = clamp(0.8 * (target - h.y), -MAX_SINK, MAX_CLIMB);
  return collectiveForClimb(vyWant, hold, h, s, dt);
}
