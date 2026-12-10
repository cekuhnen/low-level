// RUGGED terrain: a height grid of connected mountain ranges with valley floors at ground
// level. Each grid cell is split into two triangles along the same diagonal the renderer
// uses, and heights are interpolated on those triangles, so what you see is exactly what
// blocks a shot or catches a rotor.
//
// Mountains are pushed back from rivers, roads and bases, so those run along valley floors
// and through passes, and the flat ground layers (fields, rivers, roads, pads) stay at y = 0.

import { clamp, rng, smoothstep } from './math';

export interface Heightfield {
  /** World x and z of grid vertex (0, 0). */
  x0: number;
  z0: number;
  /** Cell size in metres. */
  cell: number;
  /** Cells per side; there are n + 1 vertices per side. */
  n: number;
  /** Vertex heights, row by row along x: index = j * (n + 1) + i. */
  h: Float32Array;
}

/** Cell size of the grid. Big enough that the facets read as facets. */
export const RUGGED_CELL = 100;
/** Highest a ridge can climb before the clearance masks, in metres. */
const PEAK = 640;

export interface Clearance {
  /** Polylines that keep mountains back (rivers and roads), with the flat half-width each side. */
  strips: { pts: [number, number][]; flat: number; ramp: number }[];
  /** Round flat areas (bases), with the radius kept flat and the ramp beyond it. */
  spots: { x: number; z: number; flat: number; ramp: number }[];
}

// ------------------------------------------------------------------------- noise

function valueNoise(seed: number) {
  const r = rng(seed);
  const perm = new Uint16Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    perm[i] = i;
    vals[i] = r();
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const at = (ix: number, iz: number) => vals[perm[(ix & 255) + perm[iz & 255]]];
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  /** Smooth noise in 0..1 with features about one unit across. */
  return (x: number, z: number) => {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = fade(x - ix), fz = fade(z - iz);
    const a = at(ix, iz), b = at(ix + 1, iz), c = at(ix, iz + 1), d = at(ix + 1, iz + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
}

function fbm(n: (x: number, z: number) => number, x: number, z: number, oct: number): number {
  let sum = 0, amp = 1, norm = 0, f = 1;
  for (let o = 0; o < oct; o++) {
    // turn each octave a little so the grid of the noise does not show
    const c = Math.cos(o * 0.9), s = Math.sin(o * 0.9);
    sum += amp * n((x * c - z * s) * f + o * 17.3, (x * s + z * c) * f - o * 9.1);
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

/** Sharp crests: 1 on a ridge line, falling away on both sides. */
function ridged(n: (x: number, z: number) => number, x: number, z: number, oct: number): number {
  let sum = 0, amp = 1, norm = 0, f = 1, weight = 1;
  for (let o = 0; o < oct; o++) {
    const c = Math.cos(o * 1.3), s = Math.sin(o * 1.3);
    let v = 1 - Math.abs(2 * n((x * c - z * s) * f + o * 5.7, (x * s + z * c) * f + o * 3.1) - 1);
    v *= v;
    // finer ridges grow mostly on the crests of coarser ones
    v *= weight;
    weight = clamp(v * 1.6, 0, 1);
    sum += amp * v;
    norm += amp;
    amp *= 0.5;
    f *= 2.1;
  }
  return sum / norm;
}

// ------------------------------------------------------------------------- distance

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}

/** 0 where the ground must stay flat, rising to 1 where mountains may stand. */
function clearanceMask(c: Clearance, x: number, z: number): number {
  let m = 1;
  for (const s of c.spots) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < s.flat + s.ramp) m = Math.min(m, smoothstep(s.flat, s.flat + s.ramp, d));
    if (m === 0) return 0;
  }
  for (const s of c.strips) {
    const reach = s.flat + s.ramp;
    const p = s.pts;
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1];
      // quick reject on the segment's box
      if (x < Math.min(ax, bx) - reach || x > Math.max(ax, bx) + reach || z < Math.min(az, bz) - reach || z > Math.max(az, bz) + reach) continue;
      const d = segDist(x, z, ax, az, bx, bz);
      if (d < reach) m = Math.min(m, smoothstep(s.flat, reach, d));
      if (m === 0) return 0;
    }
  }
  return m;
}

// ------------------------------------------------------------------------- build

/**
 * Mountain ranges for a square of `size` metres centred on the origin, plus `margin` beyond
 * each edge where the ground tapers back to level so it meets the flat plain outside.
 */
export function buildRugged(seed: number, size: number, margin: number, clear: Clearance): Heightfield {
  const cell = RUGGED_CELL;
  const n = Math.ceil((size + 2 * margin) / cell);
  const x0 = -(n * cell) / 2;
  const z0 = x0;
  const h = new Float32Array((n + 1) * (n + 1));
  const big = valueNoise(seed * 7 + 1);
  const crest = valueNoise(seed * 13 + 5);
  const fine = valueNoise(seed * 19 + 11);
  const edge = n * cell / 2;
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const x = x0 + i * cell, z = z0 + j * cell;
      // where the ranges are: broad blobs a few kilometres across
      const c = fbm(big, x / 4200, z / 4200, 3);
      const range = smoothstep(0.43, 0.6, c);
      if (range <= 0) continue;
      // crests and side spurs inside a range
      const r = ridged(crest, x / 2300, z / 2300, 4);
      const d = fbm(fine, x / 450, z / 450, 2);
      let v = PEAK * range * (0.12 + 0.88 * Math.pow(r, 1.35)) * (0.82 + 0.36 * d);
      // keep rivers, roads and bases on the valley floor
      v *= clearanceMask(clear, x, z);
      // level out toward the edge of the grid
      const out = Math.max(Math.abs(x), Math.abs(z));
      v *= 1 - smoothstep(edge - margin * 0.6, edge - cell, out);
      // the lowest slivers would only be a few metres high: drop them so valley floors stay clean
      h[j * (n + 1) + i] = v < 6 ? 0 : v;
    }
  }
  return { x0, z0, cell, n, h };
}

// ------------------------------------------------------------------------- lookup

/** The triangle under (x, z): its height and the ground gradient. Zero outside the grid. */
export function sampleField(f: Heightfield, x: number, z: number): { h: number; gx: number; gz: number } {
  const u = (x - f.x0) / f.cell, w = (z - f.z0) / f.cell;
  const i = Math.floor(u), j = Math.floor(w);
  if (i < 0 || j < 0 || i >= f.n || j >= f.n) return { h: 0, gx: 0, gz: 0 };
  const fx = u - i, fz = w - j;
  const row = f.n + 1;
  const a = f.h[j * row + i], b = f.h[j * row + i + 1], c = f.h[(j + 1) * row + i], d = f.h[(j + 1) * row + i + 1];
  // split along the a-d diagonal, as the mesh is
  if (fx >= fz) return { h: a + (b - a) * fx + (d - b) * fz, gx: (b - a) / f.cell, gz: (d - b) / f.cell };
  return { h: a + (c - a) * fz + (d - c) * fx, gx: (d - c) / f.cell, gz: (c - a) / f.cell };
}

/** Height only; the hot path for line of sight. */
export function fieldHeight(f: Heightfield, x: number, z: number): number {
  const u = (x - f.x0) / f.cell, w = (z - f.z0) / f.cell;
  const i = Math.floor(u), j = Math.floor(w);
  if (i < 0 || j < 0 || i >= f.n || j >= f.n) return 0;
  const fx = u - i, fz = w - j;
  const row = f.n + 1;
  const k = j * row + i;
  const a = f.h[k], d = f.h[k + row + 1];
  if (fx >= fz) {
    const b = f.h[k + 1];
    return a + (b - a) * fx + (d - b) * fz;
  }
  const c = f.h[k + row];
  return a + (c - a) * fz + (d - c) * fx;
}
