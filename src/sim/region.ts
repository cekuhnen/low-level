// Regions: where the war is fought. Each has its own country (colours and what grows there),
// enemy, climate and unit. The current region is a module setting, like the sector size:
// set it before generating the world, the units and the mission.
//
// Middle East (ours, after the manual's outline): desert with dry wadis, one river with a green
// irrigated belt along it, flat-roofed villages, armour and modern air defence, some Hinds,
// hot days that cut what the helicopter can lift.

import type { UnitKind } from './units';

export type RegionId = 'europe' | 'mideast';

export interface Theme {
  label: string;
  kinds: UnitKind[];
}

export interface RegionInfo {
  id: RegionId;
  /** As on the orders, e.g. "WESTERN EUROPE". */
  name: string;
  /** "the Middle East", for sentences. */
  place: string;
  unit: string;
  /** Temperature range by day, degrees F (night is 8 F cooler). */
  temp: [number, number];
  /** Desert rules: dry wadis, fields and woods only along the river. */
  desert: boolean;
  /** Enemy groups, cycled through to fill the sector. */
  themes: Theme[];
  /** Hinds per six groups. */
  hinds: number;
}

export const REGIONS: Record<RegionId, RegionInfo> = {
  europe: {
    id: 'europe', name: 'WESTERN EUROPE', place: 'Western Europe', unit: '3RD ARMORED DIVISION',
    temp: [38, 78], desert: false, hinds: 2,
    themes: [
      { label: 'ARMOR', kinds: ['tank', 'tank', 'tank', 'bmp', 'bmp'] },
      { label: 'AIR DEFENSE', kinds: ['zsu', 's60', 'sa9', 'truck', 'btr'] },
      { label: 'INFANTRY', kinds: ['infantry', 'infantry', 'bunker', 'truck', 'truck'] },
      { label: 'ARMOR', kinds: ['tank', 'tank', 'btr', 'btr', 'zsu'] },
      { label: 'SUPPLY', kinds: ['truck', 'truck', 'truck', 'btr', 'infantry'] },
      { label: 'BUNKERS', kinds: ['bunker', 'bunker', 'infantry', 'sa9', 's60'] },
    ],
  },
  mideast: {
    id: 'mideast', name: 'MIDDLE EAST', place: 'the Middle East', unit: '101ST AIRBORNE DIVISION',
    temp: [70, 108], desert: true, hinds: 1,
    // armour in the open, with its air defence riding along
    themes: [
      { label: 'ARMOR', kinds: ['tank', 'tank', 'tank', 'bmp', 'zsu'] },
      { label: 'AIR DEFENSE', kinds: ['zsu', 'sa9', 'sa9', 'truck', 'btr'] },
      { label: 'ARMOR', kinds: ['tank', 'tank', 'bmp', 'bmp', 'sa9'] },
      { label: 'SUPPLY', kinds: ['truck', 'truck', 'truck', 'zsu', 'btr'] },
      { label: 'ARMOR', kinds: ['tank', 'tank', 'tank', 'btr', 's60'] },
      { label: 'INFANTRY', kinds: ['infantry', 'bunker', 'bmp', 'truck', 'zsu'] },
    ],
  },
};

export let REGION: RegionInfo = REGIONS.europe;

export function setRegion(id: RegionId) {
  REGION = REGIONS[id];
}
