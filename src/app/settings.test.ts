import { describe, expect, it } from 'vitest';
import { loadSettings } from './settings';

const store = (saved: object | null) => ({ getItem: () => (saved ? JSON.stringify(saved) : null) });

describe('terrain setting', () => {
  it('starts new players on RUGGED', () => {
    expect(loadSettings(store(null)).terrain).toBe('rugged');
  });

  it('moves settings saved before the change to RUGGED, keeping everything else', () => {
    const s = loadSettings(store({ terrain: 'classic', realisticFlight: true }));
    expect(s.terrain).toBe('rugged');
    expect(s.realisticFlight).toBe(true);
  });

  it('keeps CLASSIC for a player who picked it', () => {
    expect(loadSettings(store({ terrain: 'classic', terrainChosen: true })).terrain).toBe('classic');
  });
});

describe('time of day and weather', () => {
  it('lets the orders decide for new players, with real weather', () => {
    const s = loadSettings(store(null));
    expect(s.timeOfDay).toBe('orders');
    expect(s.weather).toBe('real');
  });

  it('keeps a saved night choice as night only', () => {
    const s = loadSettings(store({ night: true }));
    expect(s.timeOfDay).toBe('night');
    expect('night' in s).toBe(false);
  });

  it('moves a saved day choice to the orders', () => {
    expect(loadSettings(store({ night: false })).timeOfDay).toBe('orders');
  });
});
