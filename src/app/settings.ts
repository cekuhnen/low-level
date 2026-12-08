// Player settings kept between sessions in local storage.

import type { FlightSettings } from '../sim/flight';

const KEY = 'lowlevel.settings';

export interface Settings extends FlightSettings {
  retro: boolean;
  sound: boolean;
  /** Full-screen view with a head-up display instead of the instrument panel. */
  hud: boolean;
  /** HUD symbols in the cockpit window (U). */
  windowHud: boolean;
  /** The 1989 sight: a plain cross, and boxes round the targets (K on the pause card). */
  classicSight: boolean;
  /** Cannon fires as long as Space is held, not in bursts of 20 (B on the pause card). */
  autoFire: boolean;
  /** Fly the mission by night (assignment screen). */
  night: boolean;
  /** Training: no damage, endless stores and fuel, crashes forgiven, nothing scored. */
  training: boolean;
}

export function loadSettings(): Settings {
  const d: Settings = { retro: false, sound: true, realisticFlight: false, realisticLanding: false, pedalMode: 'hold', hud: false, windowHud: true, classicSight: false, autoFire: false, night: false, training: false };
  try {
    return { ...d, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return d;
  }
}

export function saveSettings(s: Settings) {
  localStorage.setItem(KEY, JSON.stringify(s));
}
