// The application: owns the display, keyboard, sound, settings and pilot roster, runs the
// frame loop and moves between screens. A mission runs
//   title -> roster -> assignment -> briefing -> checklist -> arming -> transit -> flight
//   -> debrief -> [medal ceremony] -> service record -> what next
// and "what next" leads back to a new mission, the assignment pages or the roster.

import { Display } from './display';
import { Input } from './input';
import { Sound } from '../audio/sound';
import { WorldView } from '../render/world';
import { loadRoster, saveRoster, type Roster } from '../save/roster';
import { DEFAULT_LOADOUT, type Loadout } from '../sim/loadout';
import type { Mission } from '../sim/mission';
import { riskFactor } from '../sim/scoring';
import { generateWorld, setSectorScale, type World } from '../sim/terrain';
import { Game, type FlightReport } from './game';
import { DebriefScreen, SummaryScreen } from './careerScreens';
import { ArmingScreen, BriefingScreen, ChecklistScreen, RosterScreen, TitleScreen, TransitScreen } from './menus';
import { createCombat } from '../sim/combat';
import { generateMission } from '../sim/mission';
import { loadSettings, type Settings } from './settings';

/** One sector for now; missions vary the enemy, not the ground. */
const WORLD_SEED = 1986;

export interface Screen {
  update(dt: number): void;
  render(): void;
}

/** Shared services handed to every screen. */
export interface AppContext {
  display: Display;
  input: Input;
  sound: Sound;
  settings: Settings;
  world: World;
  view: WorldView;
}

export class App {
  readonly ctx: AppContext;
  readonly roster: Roster;
  private screen: Screen;
  private last = 0;
  /** The mission being prepared or flown. */
  mission: Mission | null = null;
  loadout: Loadout = { ...DEFAULT_LOADOUT };
  risk = 1;

  constructor(root: HTMLElement) {
    const settings = loadSettings();
    const display = new Display(root, settings.retro);
    const input = new Input(window, display.overlay, (x, y) => display.toLogical(x, y));
    const sound = new Sound();
    sound.setEnabled(settings.sound);
    // ?sector=1 builds the old 14.4 km map, for comparison
    if (new URLSearchParams(location.search).get('sector') === '1') setSectorScale(1);
    const world = generateWorld(WORLD_SEED, settings.terrain);
    this.ctx = { display, input, sound, settings, world, view: new WorldView(world) };
    this.roster = loadRoster(localStorage);
    this.screen = new TitleScreen(this);
  }

  /** Rebuild the sector and its 3D view after the terrain setting changes. */
  rebuildWorld() {
    const ctx = this.ctx;
    ctx.view.dispose();
    ctx.world = generateWorld(WORLD_SEED, ctx.settings.terrain);
    ctx.view = new WorldView(ctx.world);
  }

  saveRoster() {
    saveRoster(localStorage, this.roster);
  }

  get pilot() {
    return this.roster.slots[this.roster.last];
  }

  /** The flight in progress, for the browser console. */
  get game(): Game | null {
    return this.screen instanceof Game ? this.screen : null;
  }

  get current(): Screen {
    return this.screen;
  }

  go(s: Screen) {
    this.ctx.display.overlay.style.cursor = '';
    this.screen = s;
  }

  title() {
    this.go(new TitleScreen(this));
  }
  rosterScreen() {
    this.go(new RosterScreen(this));
  }
  summary() {
    this.go(new SummaryScreen(this));
  }
  briefing() {
    this.go(new BriefingScreen(this));
  }
  /** Orders for a fresh mission, then the briefing. */
  newMission() {
    const seed = Math.floor(Math.random() * 1e6);
    const groups = createCombat(this.ctx.world, seed).groups;
    this.mission = generateMission(seed, this.ctx.world, groups, this.roster.line, { time: this.ctx.settings.timeOfDay, weather: this.ctx.settings.weather });
    this.briefing();
  }
  checklist() {
    this.go(new ChecklistScreen(this));
  }
  arming() {
    this.go(new ArmingScreen(this));
  }
  transit() {
    this.go(new TransitScreen(this));
  }

  fly() {
    const m = this.mission;
    if (!m) return this.summary();
    const s = this.ctx.settings;
    this.risk = riskFactor({ style: this.roster.style, realisticFlight: s.realisticFlight, realisticLanding: s.realisticLanding, line: this.roster.line, night: m.night });
    this.go(new Game(this.ctx, m, this.loadout, (r) => this.debrief(r)));
  }

  debrief(r: FlightReport) {
    this.ctx.sound.update(null);
    this.ctx.sound.warning(false);
    this.go(new DebriefScreen(this, r));
  }

  start() {
    const frame = (t: number) => {
      const dt = this.last ? Math.min(0.1, (t - this.last) / 1000) : 0;
      this.last = t;
      this.screen.update(dt);
      this.screen.render();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}
