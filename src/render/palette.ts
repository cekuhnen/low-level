// A small fixed palette in the spirit of a 32-colour Amiga screen. The land colours change
// with the region (applyRegionPalette); everything else is fixed.

import type { RegionId } from '../sim/region';

export const PAL = {
  black: '#000000',
  white: '#ffffff',
  sky: '#3f7fe8',
  grass: '#38a838',
  fieldA: '#4cc04c',
  fieldB: '#2e8c34',
  fieldC: '#8cb840',
  hill: '#d4a060',
  river: '#2050c8',
  road: '#8c8c8c',
  concrete: '#a0a0a0',
  building: '#c8c0b0',
  roof: '#806050',
  olive: '#5c6a30',
  // countryside
  grassDark: '#309830',
  grassLight: '#44b43c',
  wheat: '#d8c048',
  ploughed: '#8a6a3c',
  rape: '#c0d030',
  furrowDark: '#5c4828',
  furrowLight: '#b8d070',
  wallWhite: '#e8e4d8',
  roofRed: '#b04030',
  // cockpit
  frame: '#2a2a34',
  frameHi: '#5a5a68',
  panel: '#5c5c68',
  panelHi: '#7c7c8a',
  panelLo: '#3c3c46',
  face: '#101014',
  yellow: '#f0d020',
  amber: '#f08020',
  red: '#e02020',
  darkRed: '#801818',
  green: '#20c040',
  darkGreen: '#0c3c18',
  crt: '#062810',
  crtLine: '#30c050',
  blue: '#2848c0',
  lightBlue: '#80b0ff',
  grey: '#a0a0a8',
  darkGrey: '#404048',
  violet: '#c050e0',
  // land extras: dry wadi beds, woods, the map's woods
  wadi: '#d8bc80',
  wadiMap: '#a07c48',
  forestFloor: '#2c7a2c',
  treeA: '#1f6428',
  treeB: '#2a7430',
  treeC: '#195a24',
  forestMap: '#1e6a24',
  /** RUGGED: colours by height above the lowland, from the valley floor up to snow. */
  band1: '#3f9c36',
  band2: '#5a8c32',
  band3: '#7c8238',
  band4: '#8a6e44',
  band5: '#7e7468',
  band6: '#9a968e',
  snow: '#e6e8ee',
  rock: '#7a6a5a',
};

type Land = Partial<Record<keyof typeof PAL, string>>;

/** Western Europe as first painted. */
const EUROPE: Land = Object.fromEntries(Object.entries(PAL)) as Land;

/** Desert: sand and dust, green only along the river, sandstone villages, a pale sky. */
const DESERT: Land = {
  sky: '#86aee0',
  grass: '#d6b47a',
  grassDark: '#c8a468',
  grassLight: '#dcc088',
  fieldA: '#5aa838',
  fieldB: '#3e8a30',
  fieldC: '#8cae44',
  wheat: '#c8b048',
  ploughed: '#9c7448',
  rape: '#78a838',
  furrowDark: '#6a5230',
  furrowLight: '#a8c060',
  hill: '#c89058',
  road: '#9a8a70',
  building: '#d8c098',
  wallWhite: '#e6d6b0',
  roof: '#c8a878',
  roofRed: '#d0b080',
  olive: '#9a8a50',
  forestFloor: '#7a8a3c',
  treeA: '#3c7a30',
  treeB: '#4a8834',
  treeC: '#2e6a28',
  forestMap: '#3c7a30',
  band1: '#d0aa70',
  band2: '#c49a62',
  band3: '#b48654',
  band4: '#a07048',
  band5: '#8c6044',
  band6: '#b09078',
  snow: '#d8c8a8',
  rock: '#8a5a3c',
};

const LANDS: Record<RegionId, Land> = { europe: EUROPE, mideast: DESERT };

/** Repaint the land for a region. Build the world view after this; the maps follow at once. */
export function applyRegionPalette(id: RegionId) {
  Object.assign(PAL, LANDS[id]);
}
