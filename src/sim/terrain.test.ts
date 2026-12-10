import { describe, expect, it } from 'vitest';
import { generateWorld, gridRef, groundAt, hillHeight, makeHill, terrainHeight, HALF } from './terrain';

describe('pyramid hills', () => {
  it('peak at the centre, zero on the base edge and outside', () => {
    const hill = makeHill(100, 200, 80, 300, 4, 0.3, 1.7, 1.1);
    expect(hillHeight(hill, 100, 200).h).toBeCloseTo(80, 5);
    for (const [x, z] of hill.verts) expect(hillHeight(hill, x, z).h).toBeCloseTo(0, 5);
    expect(hillHeight(hill, 100 + 2000, 200).h).toBe(0);
  });

  it('heights fall linearly toward each side', () => {
    const hill = makeHill(0, 0, 100, 300, 3, 0, 1, 0);
    const s = hill.sides[0];
    const mid = hillHeight(hill, (s.nx * s.d) / 2, (s.nz * s.d) / 2).h;
    expect(mid).toBeCloseTo(50, 5);
  });
});

describe('generated world', () => {
  it('is the same for the same seed', () => {
    const a = generateWorld(7);
    const b = generateWorld(7);
    expect(a.hills.map((h) => h.cx)).toEqual(b.hills.map((h) => h.cx));
  });

  it('reports terrain height and slope on a hill', () => {
    const w = generateWorld(1986);
    const hill = w.hills[0];
    const g = groundAt(w, hill.cx, hill.cz);
    expect(g.h).toBeGreaterThanOrEqual(hill.h - 1e-6);
    expect(g.slope).toBeGreaterThan(0);
  });

  it('uses right-then-up grid references', () => {
    expect(gridRef(-HALF + 1, HALF - 1)).toBe('01-01');
    expect(gridRef(-HALF + 1, -HALF + 1)).toBe('01-12');
    expect(gridRef(HALF - 1, -HALF + 1)).toBe('12-12');
  });
});

describe('rugged terrain', () => {
  const classic = generateWorld(1986);
  const rugged = generateWorld(1986, 'rugged');

  it('leaves CLASSIC as it was: pyramid hills, no height grid', () => {
    expect(classic.heights ?? null).toBeNull();
    expect(classic.hills.length).toBeGreaterThan(50);
  });

  it('is the same for the same seed and keeps the rivers, roads and bases of CLASSIC', () => {
    const again = generateWorld(1986, 'rugged');
    expect(Array.from(again.heights!.h)).toEqual(Array.from(rugged.heights!.h));
    expect(rugged.hills.length).toBe(0);
    expect(rugged.rivers).toEqual(classic.rivers);
    expect(rugged.roads).toEqual(classic.roads);
    expect(rugged.bases).toEqual(classic.bases);
  });

  it('has real mountains: ranges over a good part of the sector, peaks of several hundred metres', () => {
    const f = rugged.heights!;
    let up = 0, tot = 0, max = 0;
    for (let x = -HALF; x < HALF; x += 200) {
      for (let z = -HALF; z < HALF; z += 200) {
        const h = terrainHeight(rugged, x, z);
        tot++;
        if (h > 0) up++;
        max = Math.max(max, h);
      }
    }
    expect(up / tot).toBeGreaterThan(0.25);
    expect(up / tot).toBeLessThan(0.7);
    expect(max).toBeGreaterThan(400);
    expect(f.cell).toBe(100);
  });

  it('keeps bases, rivers and roads on level ground', () => {
    for (const b of rugged.bases) expect(groundAt(rugged, b.x, b.z).h).toBe(0);
    for (const s of [...rugged.rivers, ...rugged.roads]) {
      for (const [x, z] of s.pts) expect(terrainHeight(rugged, x, z)).toBe(0);
    }
  });

  it('matches the mesh: exact at grid vertices, linear on each triangle, slope reported', () => {
    const f = rugged.heights!;
    const row = f.n + 1;
    // find a raised cell
    let k = 0;
    while (f.h[k] < 100) k++;
    const i = k % row, j = Math.floor(k / row);
    const x = f.x0 + i * f.cell, z = f.z0 + j * f.cell;
    expect(terrainHeight(rugged, x + 1e-6, z + 1e-6)).toBeCloseTo(f.h[k], 3);
    // half way along the shared diagonal
    const mid = terrainHeight(rugged, x + f.cell / 2, z + f.cell / 2);
    expect(mid).toBeCloseTo((f.h[k] + f.h[k + row + 1]) / 2, 3);
    expect(groundAt(rugged, x + 30, z + 10).slope).toBeGreaterThan(0);
  });

  it('puts fields only on level ground', () => {
    for (const fl of rugged.fields) expect(terrainHeight(rugged, fl.cx, fl.cz)).toBe(0);
  });
});
