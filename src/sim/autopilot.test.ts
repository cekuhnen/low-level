import { describe, expect, it } from 'vitest';
import { hoverControls, startHover } from './autopilot';
import { createFlyingHeli, noControls, stepHeli, type Env, type FlightSettings } from './flight';
import { KT } from './math';
import { generateWorld, type World } from './terrain';

const DT = 1 / 60;

function fly(realistic: boolean, windKt: number, startKt: number, seconds: number) {
  const world: World = { ...generateWorld(1986), hills: [], grid: new Map() };
  const env: Env = { world, windX: windKt * KT, windZ: 0, tempF: 59, turbulence: false };
  const s: FlightSettings = { realisticFlight: realistic, realisticLanding: false, pedalMode: 'hold' };
  const h = createFlyingHeli(0, 0, 0, 60, startKt);
  h.lever = 0.8;
  h.coll = 0.8;
  // settle into level flight at speed first
  for (let t = 0; t < 2; t += DT) stepHeli(h, noControls(), env, s, DT);
  h.vx = 0;
  h.vz = -startKt * KT;
  h.vy = 0;
  h.pitch = realistic ? -8 * (Math.PI / 180) : 0;
  const y0 = h.y;
  const hold = startHover(h);
  let maxPitch = 0, minY = Infinity, maxY = -Infinity, settledAt = -1, crashed = false;
  for (let t = 0; t < seconds; t += DT) {
    const c = { ...noControls(), ...hoverControls(hold, h, s, DT) };
    const ev = stepHeli(h, c, env, s, DT);
    if (ev.crash) crashed = true;
    maxPitch = Math.max(maxPitch, h.pitch);
    if (t > 1) { minY = Math.min(minY, h.y); maxY = Math.max(maxY, h.y); }
    if (settledAt < 0 && hold.settled) settledAt = t;
  }
  return { h, y0, maxPitch, minY, maxY, settledAt, crashed, speed: Math.hypot(h.vx, h.vz) };
}

describe('hover hold', () => {
  for (const realistic of [false, true]) {
    for (const wind of [0, 15]) {
      it(`${realistic ? 'realistic' : 'easy'}, ${wind} kt wind: noses up, stops, and holds height`, () => {
        const r = fly(realistic, wind, 100, 60);
        expect(r.crashed).toBe(false);
        expect(r.maxPitch).toBeGreaterThan(10 * (Math.PI / 180));
        expect(r.settledAt).toBeGreaterThan(0);
        expect(r.settledAt).toBeLessThan(45);
        expect(r.speed).toBeLessThan(1);
        expect(r.h.y).toBeGreaterThan(r.y0 - 8);
        expect(r.h.y).toBeLessThan(r.y0 + 8);
        expect(r.minY).toBeGreaterThan(r.y0 - 25);
      });
    }
  }
});
