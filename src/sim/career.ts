// A pilot's career after each mission: promotion, decorations and reprimands.
// The manual gives the rules but no numbers; these are ours (PLAN.md section 9).
//
// - Heroism awards go by points in one mission, with at least one objective achieved.
// - Reprimands: sick call, or a scored mission that achieves no objective.
// - Promotion: at most one rank per mission, only after a mission with an objective, once the
//   career score (plus 3,000 per heroism award, minus 4,000 per reprimand) passes the next mark.
//   A sergeant's first mission with an objective makes WO1.
// - Training: completing one with an objective earns the National Defense Service Medal
//   (once) and makes a sergeant WO1. Training is not scored.
// - Purple Heart: for every mission in which the pilot is wounded, killed included.
// - Tours: five successful missions in a region make a tour. The first tour in a region earns
//   its campaign medal; every later tour, in any region, an Air Medal.
// - A pilot killed or taken prisoner gets no reprimand and no promotion; heroism still counts.
//
// Check from the reference video: a sergeant scoring 4,840 with both objectives gets the
// Bronze Star and promotion to WO1.

import type { RegionId } from './region';

export type Medal = 'nds' | 'acm' | 'bsm' | 'ss' | 'dsc' | 'moh' | 'ph' | 'am' | 'ecm' | 'mecm' | 'seacm' | 'cacm';

export const MEDALS: Record<Medal, { name: string; short: string }> = {
  nds: { name: 'NATIONAL DEFENSE SERVICE MEDAL', short: 'NDS' },
  acm: { name: 'ARMY COMMENDATION MEDAL', short: 'ACM' },
  bsm: { name: 'BRONZE STAR', short: 'BSV' },
  ss: { name: 'SILVER STAR', short: 'SS' },
  dsc: { name: 'DISTINGUISHED SERVICE CROSS', short: 'DSC' },
  moh: { name: 'MEDAL OF HONOR', short: 'MOH' },
  ph: { name: 'PURPLE HEART', short: 'PH' },
  am: { name: 'AIR MEDAL', short: 'AM' },
  ecm: { name: 'EUROPE CAMPAIGN MEDAL', short: 'ECM' },
  mecm: { name: 'MIDDLE EAST CAMPAIGN MEDAL', short: 'MECM' },
  seacm: { name: 'SOUTHEAST ASIA CAMPAIGN MEDAL', short: 'SEACM' },
  cacm: { name: 'CENTRAL AMERICA CAMPAIGN MEDAL', short: 'CACM' },
};

/** Successful missions in one region that make a tour. */
export const TOUR = 5;
/** The campaign medal for a first tour in each region. */
export const CAMPAIGN: Record<RegionId, Medal> = { europe: 'ecm', mideast: 'mecm', seasia: 'seacm', camerica: 'cacm' };

/** Highest first, as worn. */
export const MEDAL_ORDER: Medal[] = ['moh', 'dsc', 'ss', 'bsm', 'ph', 'am', 'acm', 'nds', 'cacm', 'seacm', 'mecm', 'ecm'];

/** Points in one mission for each heroism award, highest first. */
export const HEROISM: [Medal, number][] = [['moh', 12000], ['dsc', 9000], ['ss', 6500], ['bsm', 4000], ['acm', 2500]];

/** Career score needed for each rank (index = rank; WO1 comes with the first success). */
export const RANK_SCORE = [0, 0, 8000, 18000, 32000, 50000, 75000, 105000];

export interface CareerRecord {
  rank: number;
  score: number;
  reprimands: number;
  medals: Partial<Record<Medal, number>>;
  /** Successful missions flown in each region. */
  tours?: Partial<Record<RegionId, number>>;
}

export interface MissionResult {
  points: number;
  primary: boolean;
  secondary: boolean;
  training: boolean;
  aborted: boolean;
  /** Hurt in flight or in the crash. */
  wounded?: boolean;
  /** Killed or taken prisoner: the career ends with this mission. */
  lost?: boolean;
  /** Where it was flown, for tours. */
  region?: RegionId;
}

export interface CareerChange {
  promoted: boolean;
  /** Decorations awarded for this mission, each presented in turn: heroism, tour, wounds. */
  medals: Medal[];
  reprimand: boolean;
  /** This mission completed a tour: which one in the region (1 = first). */
  tour: number;
}

export function heroismCount(r: CareerRecord): number {
  return HEROISM.reduce((n, [m]) => n + (r.medals[m] ?? 0), 0);
}

/** Apply a finished mission to the record (its score already added). */
export function applyCareer(r: CareerRecord, m: MissionResult): CareerChange {
  const success = m.primary || m.secondary;
  const out: CareerChange = { promoted: false, medals: [], reprimand: false, tour: 0 };
  const award = (k: Medal) => {
    r.medals[k] = (r.medals[k] ?? 0) + 1;
    out.medals.push(k);
  };
  // wounds are decorated last, after heroism and tours
  let wounded = false;
  const finish = () => {
    if (wounded) award('ph');
    return out;
  };
  if (m.training) {
    if (success) {
      if (!r.medals.nds) award('nds');
      if (r.rank === 0) {
        r.rank = 1;
        out.promoted = true;
      }
    }
    return out;
  }
  wounded = !!m.wounded && !m.aborted;
  if (!success) {
    if (!m.lost) {
      r.reprimands++;
      out.reprimand = true;
    }
    return finish();
  }
  const hero = HEROISM.find(([, need]) => m.points >= need);
  if (hero) award(hero[0]);
  if (m.region) {
    const tours = (r.tours ??= {});
    const n = (tours[m.region] = (tours[m.region] ?? 0) + 1);
    if (n % TOUR === 0) {
      out.tour = n / TOUR;
      award(out.tour === 1 ? CAMPAIGN[m.region] : 'am');
    }
  }
  if (m.lost) return finish();
  const merit = r.score + 3000 * heroismCount(r) - 4000 * r.reprimands;
  const next = r.rank + 1;
  if (next < RANK_SCORE.length && (r.rank === 0 || merit >= RANK_SCORE[next])) {
    r.rank = next;
    out.promoted = true;
  }
  return finish();
}

/** Ribbon initials for the record, highest first: "DSC SS BSV NDS". */
export function medalLine(medals: Partial<Record<Medal, number>>): string {
  return MEDAL_ORDER.filter((m) => medals[m]).map((m) => MEDALS[m].short).join(' ');
}
