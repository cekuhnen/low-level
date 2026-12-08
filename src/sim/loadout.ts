// Arming: what hangs on the wings, how much it weighs, and what that gives the stores panel.
//
// Four inner wing stations take Hellfire quads, 19-rocket pods or 7-rocket pods, loaded in
// mirrored pairs (inboard pair, outboard pair). Wingtips take Sidewinders only.
// Calibration from the reference video: 20,231 lb with 1,200 rounds, 374 gallons, 30 chaff,
// 30 flares, 8 Hellfires, 38 rockets and 2 Sidewinders; two full 19-rocket pods are 1,040 lb.
// The other item weights are assumptions.

import type { Stores } from './combat';
import { FUEL_LB_PER_GAL } from './flight';

export type Pod = 'hellfire' | 'rockets19' | 'rockets7' | 'empty';

export interface Loadout {
  inner: Pod;
  outer: Pod;
  sidewinders: boolean;
  rounds: number;
  /** Gallons, both tanks. */
  fuel: number;
  chaff: number;
  flares: number;
}

export const POD_NAMES: Record<Pod, string> = { hellfire: '4 HELLFIRE', rockets19: '19 ROCKETS', rockets7: '7 ROCKETS', empty: 'EMPTY' };
export const PODS: Pod[] = ['hellfire', 'rockets19', 'rockets7', 'empty'];

/** One station's load, pounds. */
const POD_LB: Record<Pod, number> = { hellfire: 470, rockets19: 520, rockets7: 230, empty: 0 };
const SIDEWINDER_LB = 190;
const ROUND_LB = 0.75;
const CARTRIDGE_LB = 1;

export const MAX_ROUNDS = 1200;
export const MAX_FUEL = 374;
export const TANKS: [number, number] = [156, 218];
export const MAX_CARTRIDGES = 30;
/** Maximum take-off weight, Western Europe, temperate day. */
export const MAX_WEIGHT = 20890;

/** Warm air carries less: 40 lb off the maximum per degree above 50 F, so on a hot day
 * the full load no longer gets off the ground and something has to stay behind. */
export function maxWeight(tempF: number): number {
  return MAX_WEIGHT - Math.max(0, Math.round(tempF - 50)) * 40;
}

export const DEFAULT_LOADOUT: Loadout = { inner: 'hellfire', outer: 'rockets19', sidewinders: true, rounds: 1200, fuel: 374, chaff: 30, flares: 30 };

function storesWeight(l: Loadout): number {
  return 2 * (POD_LB[l.inner] + POD_LB[l.outer]) + (l.sidewinders ? 2 * SIDEWINDER_LB : 0) + l.rounds * ROUND_LB + (l.chaff + l.flares) * CARTRIDGE_LB;
}

/** Empty airframe with crew, calibrated so the video's loadout weighs 20,231 lb. */
export const EMPTY_WEIGHT = 20231 - storesWeight(DEFAULT_LOADOUT) - DEFAULT_LOADOUT.fuel * FUEL_LB_PER_GAL;

export function loadoutWeight(l: Loadout): number {
  return Math.round(EMPTY_WEIGHT + storesWeight(l) + l.fuel * FUEL_LB_PER_GAL);
}

/** Everything except fuel, for the flight model. */
export function dryWeight(l: Loadout): number {
  return EMPTY_WEIGHT + storesWeight(l);
}

/** Fuel split between the forward and aft tank, filling both in proportion. */
export function fuelTanks(l: Loadout): [number, number] {
  const k = l.fuel / MAX_FUEL;
  return [TANKS[0] * k, TANKS[1] * k];
}

export function storesFor(l: Loadout): Stores {
  const count = (p: Pod, what: 'hellfire' | 'rockets') =>
    what === 'hellfire' ? (p === 'hellfire' ? 4 : 0) : p === 'rockets19' ? 19 : p === 'rockets7' ? 7 : 0;
  return {
    sidewinder: l.sidewinders ? 2 : 0,
    rockets: 2 * (count(l.inner, 'rockets') + count(l.outer, 'rockets')),
    hellfire: 2 * (count(l.inner, 'hellfire') + count(l.outer, 'hellfire')),
    cannon: Math.floor(l.rounds / 20),
    chaff: l.chaff,
    flares: l.flares,
  };
}
