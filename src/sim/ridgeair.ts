// Air flowing over the hills (RUGGED, Realistic flight). Wind blowing up a slope is pushed
// upward; past the crest it pours down the far side. Close to the ground on the downwind
// (lee) side of a ridge you sink unless you pull more collective, and the windward side gives
// a little free lift. The effect fades with height above the ground and is gone a few hundred
// metres up. Easy flight sets the climb rate directly, so it is not felt there.

import { clamp } from './math';
import { terrainHeight, type World } from './terrain';

/** How far up- and downwind the slope is measured, metres: broad enough to smooth out the facets. */
const REACH = 200;
/** Vertical air per m/s of wind per unit of slope: the lee side sinks harder than the windward side rises. */
const WINDWARD = 0.9;
const LEE = 1.5;
/** Height above the ground over which it fades to a third, metres. */
const FADE = 250;
/** Strongest updraft and downdraft, m/s. */
const MAX_UP = 4;
const MAX_DOWN = 5;

/** Vertical speed of the air at (x, y, z), m/s: positive rising, negative sinking. */
export function ridgeAir(world: World, windX: number, windZ: number, x: number, y: number, z: number): number {
  if (!world.heights) return 0;
  const speed = Math.hypot(windX, windZ);
  if (speed < 0.5) return 0;
  const dx = windX / speed, dz = windZ / speed;
  // rising downwind of you: the windward face; falling: the lee
  const slope = (terrainHeight(world, x + dx * REACH, z + dz * REACH) - terrainHeight(world, x - dx * REACH, z - dz * REACH)) / (2 * REACH);
  const agl = Math.max(0, y - terrainHeight(world, x, z));
  const w = speed * slope * (slope > 0 ? WINDWARD : LEE);
  return clamp(w, -MAX_DOWN, MAX_UP) * Math.exp(-agl / FADE);
}
