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
//
// Check from the reference video: a sergeant scoring 4,840 with both objectives gets the
// Bronze Star and promotion to WO1.

export type Medal = 'nds' | 'acm' | 'bsm' | 'ss' | 'dsc' | 'moh' | 'ph';

export const MEDALS: Record<Medal, { name: string; short: string }> = {
  nds: { name: 'NATIONAL DEFENSE SERVICE MEDAL', short: 'NDS' },
  acm: { name: 'ARMY COMMENDATION MEDAL', short: 'ACM' },
  bsm: { name: 'BRONZE STAR', short: 'BSV' },
  ss: { name: 'SILVER STAR', short: 'SS' },
  dsc: { name: 'DISTINGUISHED SERVICE CROSS', short: 'DSC' },
  moh: { name: 'MEDAL OF HONOR', short: 'MOH' },
  ph: { name: 'PURPLE HEART', short: 'PH' },
};

/** Highest first, as worn. */
export const MEDAL_ORDER: Medal[] = ['moh', 'dsc', 'ss', 'bsm', 'ph', 'acm', 'nds'];

/** Points in one mission for each heroism award, highest first. */
export const HEROISM: [Medal, number][] = [['moh', 12000], ['dsc', 9000], ['ss', 6500], ['bsm', 4000], ['acm', 2500]];

/** Career score needed for each rank (index = rank; WO1 comes with the first success). */
export const RANK_SCORE = [0, 0, 8000, 18000, 32000, 50000, 75000, 105000];

export interface CareerRecord {
  rank: number;
  score: number;
  reprimands: number;
  medals: Partial<Record<Medal, number>>;
}

export interface MissionResult {
  points: number;
  primary: boolean;
  secondary: boolean;
  training: boolean;
  aborted: boolean;
}

export interface CareerChange {
  promoted: boolean;
  medal: Medal | null;
  reprimand: boolean;
}

export function heroismCount(r: CareerRecord): number {
  return HEROISM.reduce((n, [m]) => n + (r.medals[m] ?? 0), 0);
}

/** Apply a finished mission to the record (its score already added). */
export function applyCareer(r: CareerRecord, m: MissionResult): CareerChange {
  const success = m.primary || m.secondary;
  const out: CareerChange = { promoted: false, medal: null, reprimand: false };
  const award = (k: Medal) => {
    r.medals[k] = (r.medals[k] ?? 0) + 1;
    out.medal = k;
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
  if (!success) {
    r.reprimands++;
    out.reprimand = true;
    return out;
  }
  const hero = HEROISM.find(([, need]) => m.points >= need);
  if (hero) award(hero[0]);
  const merit = r.score + 3000 * heroismCount(r) - 4000 * r.reprimands;
  const next = r.rank + 1;
  if (next < RANK_SCORE.length && (r.rank === 0 || merit >= RANK_SCORE[next])) {
    r.rank = next;
    out.promoted = true;
  }
  return out;
}

/** Ribbon initials for the record, highest first: "DSC SS BSV NDS". */
export function medalLine(medals: Partial<Record<Medal, number>>): string {
  return MEDAL_ORDER.filter((m) => medals[m]).map((m) => MEDALS[m].short).join(' ');
}
