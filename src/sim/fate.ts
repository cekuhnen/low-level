// What happens to the pilot: wounds, death, capture. The manual names the outcomes but gives
// no numbers; these are ours (PLAN.md section 14, phase 4).
//
// - A hit near the cockpit (nose optics, forward avionics, chain gun) can wound the pilot:
//   a gun hit 30%, a missile 50%.
// - A crash kills by impact speed: under 10 m/s 5%, under 25 m/s 20%, faster 45%. Shot down
//   in the air: 30%. Most who live through a crash are hurt (60%).
// - Down near the enemy (a live ground unit within 3 km) the pilot may be taken: after a crash
//   60%, after setting down away from a base 35%. Captured pilots are missing in action.
// - Training is never fatal.

import type { Ending } from './scoring';
import type { Unit } from './units';

export type PilotStatus = 'active' | 'kia' | 'mia';

/** Systems beside the cockpit: a hit there can reach the pilot. */
export const COCKPIT_SYSTEMS = [1, 2, 3];
export const WOUND_CHANCE = { gun: 0.3, mg: 0.3, missile: 0.5 } as const;
export const CAPTURE_RANGE = 3000;

export interface FateInput {
  ending: Ending;
  /** Brought down by enemy fire in the air rather than hitting the ground. */
  shotDown: boolean;
  /** Speed at impact, m/s (crash only). */
  impact: number;
  /** Wounds taken in flight. */
  wounds: number;
  /** A live enemy ground unit within capture range of where the helicopter came down. */
  enemyNear: boolean;
  training: boolean;
  rand: () => number;
}

export interface Fate {
  wounded: boolean;
  status: PilotStatus;
}

export function deathChance(shotDown: boolean, impact: number): number {
  if (shotDown) return 0.3;
  return impact < 10 ? 0.05 : impact < 25 ? 0.2 : 0.45;
}

export function decideFate(f: FateInput): Fate {
  if (f.training) return { wounded: false, status: 'active' };
  let wounded = f.wounds > 0;
  if (f.ending === 'crash') {
    if (f.rand() < deathChance(f.shotDown, f.impact)) return { wounded: true, status: 'kia' };
    if (f.rand() < 0.6) wounded = true;
  }
  if ((f.ending === 'crash' || f.ending === 'field') && f.enemyNear) {
    if (f.rand() < (f.ending === 'crash' ? 0.6 : 0.35)) return { wounded, status: 'mia' };
  }
  return { wounded, status: 'active' };
}

/** Is a live enemy ground unit close enough to take the pilot? */
export function enemyNear(units: Unit[], x: number, z: number): boolean {
  return units.some((u) => u.enemy && u.alive && !u.air && Math.hypot(u.x - x, u.z - z) < CAPTURE_RANGE);
}
