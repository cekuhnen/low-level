import { describe, expect, it } from 'vitest';
import { createFlyingHeli, noControls, stepHeli, type Env, type FlightSettings } from './flight';
import { ridgeAir } from './ridgeair';
import { generateWorld, terrainHeight } from './terrain';

const DT = 1 / 60;
const world = generateWorld(1986, 'rugged');
const WIND = 9; // m/s toward +x, about 18 kt

/** The strongest lee and windward spots for a wind toward +x, 20 m up. */
function spots() {
  let lee = { x: 0, z: 0, w: 0 }, up = { x: 0, z: 0, w: 0 };
  for (let x = -6000; x <= 6000; x += 100) {
    for (let z = -6000; z <= 6000; z += 100) {
      const w = ridgeAir(world, WIND, 0, x, terrainHeight(world, x, z) + 20, z);
      if (w < lee.w) lee = { x, z, w };
      if (w > up.w) up = { x, z, w };
    }
  }
  return { lee, up };
}

describe('air over the ridges', () => {
  const { lee, up } = spots();

  it('sinks in the lee and rises on the windward slopes, fading with height', () => {
    expect(lee.w).toBeLessThan(-2);
    expect(up.w).toBeGreaterThan(1.5);
    const g = terrainHeight(world, lee.x, lee.z);
    expect(Math.abs(ridgeAir(world, WIND, 0, lee.x, g + 600, lee.z))).toBeLessThan(Math.abs(lee.w) * 0.2);
  });

  it('is still air on CLASSIC and without wind', () => {
    expect(ridgeAir(generateWorld(1986), WIND, 0, lee.x, 30, lee.z)).toBe(0);
    expect(ridgeAir(world, 0, 0, lee.x, terrainHeight(world, lee.x, lee.z) + 20, lee.z)).toBe(0);
  });

  /** Vertical speed after a few seconds hovering low over the lee spot on a fixed lever. */
  function sink(realistic: boolean, wind: number): number {
    const env: Env = { world, windX: wind, windZ: 0, tempF: 59, turbulence: false };
    const s: FlightSettings = { realisticFlight: realistic, realisticLanding: false, pedalMode: 'hold' };
    const h = createFlyingHeli(lee.x, lee.z, Math.PI / 2, terrainHeight(world, lee.x, lee.z) + 30, 0);
    // drift with the wind, as a hovering craft soon does
    h.vx = wind;
    h.lever = 0.62;
    h.coll = 0.62;
    for (let t = 0; t < 3; t += DT) {
      stepHeli(h, noControls(), env, s, DT);
      h.x = lee.x;
      h.z = lee.z;
    }
    return h.vy;
  }

  it('pushes a Realistic helicopter down in the lee; Easy flight does not feel it', () => {
    expect(sink(true, WIND)).toBeLessThan(sink(true, 0) - 1);
    expect(sink(false, WIND)).toBeCloseTo(sink(false, 0), 1);
  });
});
