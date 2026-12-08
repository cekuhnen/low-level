// The pilot roster: eight slots kept in the browser's local storage, versioned so later
// releases can read older saves.

import type { EnemyLine } from '../sim/mission';
import type { Style } from '../sim/scoring';

export const RANKS = ['SERGEANT', 'WO1', '2ND LT', '1ST LT', 'CAPTAIN', 'MAJOR', 'LT COLONEL', 'COLONEL'];
export const SLOTS = 8;
export const NAME_LENGTH = 14;
const KEY = 'lowlevel.roster';

export interface Pilot {
  name: string;
  rank: number;
  score: number;
  missions: number;
  kills: number;
  best: number;
  reprimands: number;
  status: 'active' | 'kia' | 'mia';
}

export interface Roster {
  version: 1;
  slots: (Pilot | null)[];
  /** Last pilot flown and the last assignment choices. */
  last: number;
  style: Style;
  line: EnemyLine;
}

/** The bits of Storage we use, so tests can pass a plain object. */
export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function emptyRoster(): Roster {
  return { version: 1, slots: Array.from({ length: SLOTS }, () => null), last: 0, style: 'regular', line: 3 };
}

export function newPilot(name: string): Pilot {
  return { name: name.toUpperCase().slice(0, NAME_LENGTH), rank: 0, score: 0, missions: 0, kills: 0, best: 0, reprimands: 0, status: 'active' };
}

export function loadRoster(store: KeyValue): Roster {
  try {
    const raw = store.getItem(KEY);
    if (!raw) return emptyRoster();
    const r = JSON.parse(raw) as Roster;
    if (r.version !== 1 || !Array.isArray(r.slots)) return emptyRoster();
    const slots = Array.from({ length: SLOTS }, (_, i) => r.slots[i] ?? null);
    return { ...emptyRoster(), ...r, slots };
  } catch {
    return emptyRoster();
  }
}

export function saveRoster(store: KeyValue, r: Roster) {
  store.setItem(KEY, JSON.stringify(r));
}

/** Book a finished mission to a pilot's record. */
export function recordMission(p: Pilot, points: number, kills: number) {
  p.missions++;
  p.score += points;
  p.kills += kills;
  p.best = Math.max(p.best, points);
}
