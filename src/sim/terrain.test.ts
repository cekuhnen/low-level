import { describe, expect, it } from 'vitest';
import { generateWorld, gridRef, groundAt, hillHeight, makeHill, HALF } from './terrain';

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
