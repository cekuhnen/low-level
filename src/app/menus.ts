// The screens around a flight: title, pilot roster, assignment, briefing, arming, transit and
// debrief. Each takes keys in update() and draws itself on the 2D layer in render().

import { PAL } from '../render/palette';
import { NAME_LENGTH, newPilot, RANKS, recordMission, SLOTS, type Pilot } from '../save/roster';
import { createCombat } from '../sim/combat';
import { clamp } from '../sim/math';
import {
  loadoutWeight, MAX_CARTRIDGES, MAX_FUEL, MAX_ROUNDS, maxWeight, POD_NAMES, PODS, type Pod,
} from '../sim/loadout';
import { generateMission, type EnemyLine } from '../sim/mission';
import { riskFactor, riskName, scoreMission, STYLE_NAMES, type Score, type Style } from '../sim/scoring';
import { gridRef, HALF } from '../sim/terrain';
import { THREATS, UNIT_TYPES, type UnitKind } from '../sim/units';
import { Gfx, H, W } from '../ui/gfx';
import { drawBaseLabels, drawCross, drawTerrainMap, drawTroops, toScreen, troopsFrom, type MapTroop, type MapView } from '../ui/mapdraw';
import { drawObjectives, SECTOR_VIEW } from '../ui/screens';
import type { App, Screen } from './app';
import type { FlightReport } from './game';
import { saveSettings } from './settings';

const BG = '#0c1830';
const DIM = '#7080a0';

const num = (v: number) => Math.round(v).toLocaleString('en-US');
const clockTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
const LINE_NAMES: Record<EnemyLine, string> = { 1: '1ST LINE', 2: '2ND LINE', 3: '3RD LINE' };
const STYLES: Style[] = ['regular', 'volunteer', 'hazardous'];

function cycle<T>(list: readonly T[], v: T, dir: number): T {
  return list[(list.indexOf(v) + dir + list.length) % list.length];
}

/** Text drawn `k` times the big font size. */
function bigText(g: Gfx, s: string, cx: number, y: number, k: number, color: string) {
  const c = g.ctx;
  c.save();
  c.translate(cx, y);
  c.scale(k, k);
  g.text(s, 0, 0, color, 'big', 'center');
  c.restore();
}

function page(g: Gfx, title: string, help: string) {
  g.rect(0, 0, W, H, BG);
  g.rect(0, 0, W, 15, PAL.blue);
  g.rect(0, 15, W, 1, PAL.lightBlue);
  g.text(title, W / 2, 4, PAL.yellow, 'big', 'center');
  g.rect(0, H - 11, W, 1, PAL.darkGrey);
  g.text(help, W / 2, H - 7, DIM, 'small', 'center');
}

function pilotLine(p: Pilot) {
  return `${RANKS[p.rank]} ${p.name}`;
}

abstract class Menu implements Screen {
  protected clock = 0;
  constructor(protected app: App) {}

  update(dt: number) {
    this.clock += dt;
    const input = this.app.ctx.input;
    const keys = input.takeKeys();
    for (let i = 0; i < keys.length; i++) {
      const { code: k, char } = keys[i];
      // keys typed after one that changed the screen go to the new screen
      if (this.app.current !== this) {
        input.requeue(keys.slice(i));
        break;
      }
      const ctx = this.app.ctx;
      ctx.sound.start();
      if (this.global(k)) continue;
      const typing = this.typing;
      this.key(k);
      // the key that opens name entry types nothing into it
      if (typing && char) this.typed([char]);
    }
  }

  render() {
    const d = this.app.ctx.display;
    d.clear3D();
    const g = d.begin2D();
    this.draw(g);
    // V is easy to hit by accident, so say when the sound is off
    if (!this.app.ctx.settings.sound) g.text('SOUND OFF - V', W - 4, 5, PAL.red, 'small', 'right');
  }

  /** Pixel look and sound work on every menu, except while typing a name. */
  private global(k: string): boolean {
    const { settings, display, sound } = this.app.ctx;
    if (this.typing) return false;
    if (k === 'KeyO') {
      settings.retro = !settings.retro;
      display.setRetro(settings.retro);
    } else if (k === 'KeyV') {
      settings.sound = !settings.sound;
      sound.setEnabled(settings.sound);
    } else return false;
    saveSettings(settings);
    return true;
  }

  protected get typing() {
    return false;
  }

  protected get blink() {
    return Math.floor(this.clock * 2.5) % 2 === 0;
  }

  protected typed(_chars: string[]) {}
  protected abstract key(code: string): void;
  protected abstract draw(g: Gfx): void;
}

// ------------------------------------------------------------------------------ title

export class TitleScreen extends Menu {
  protected key() {
    this.app.rosterScreen();
  }

  protected draw(g: Gfx) {
    const scale = (2 * HALF) / W / 1.8;
    const v: MapView = { x: 0, y: 0, w: W, h: H, cx: Math.sin(this.clock * 0.04) * 3000, cz: Math.cos(this.clock * 0.03) * 2000, scale };
    drawTerrainMap(g, this.app.ctx.world, v, PAL.grass);
    g.ctx.globalAlpha = 0.6;
    g.rect(0, 0, W, H, '#000818');
    g.ctx.globalAlpha = 1;
    bigText(g, 'LOW LEVEL', W / 2 + 2, 52, 4, PAL.black);
    bigText(g, 'LOW LEVEL', W / 2, 50, 4, PAL.yellow);
    g.text('AH-64A ATTACK HELICOPTER', W / 2, 90, PAL.white, 'big', 'center');
    g.text('WESTERN EUROPE', W / 2, 102, PAL.lightBlue, 'big', 'center');
    if (this.blink) g.text('PRESS ANY KEY', W / 2, 150, PAL.white, 'big', 'center');
    g.text('O PIXEL LOOK  -  V SOUND  -  P IN FLIGHT FOR CONTROLS', W / 2, 186, DIM, 'small', 'center');
  }
}

// ------------------------------------------------------------------------------ roster

export class RosterScreen extends Menu {
  private sel: number;
  private mode: 'list' | 'name' | 'confirm' = 'list';
  private name = '';

  constructor(app: App) {
    super(app);
    this.sel = app.roster.last;
  }

  protected get typing() {
    return this.mode === 'name';
  }

  private get slots() {
    return this.app.roster.slots;
  }

  protected typed(chars: string[]) {
    if (this.mode !== 'name') return;
    for (const ch of chars) {
      const c = ch.toUpperCase();
      if (/^[A-Z0-9 .'-]$/.test(c) && this.name.length < NAME_LENGTH && !(c === ' ' && this.name === '')) this.name += c;
    }
  }

  protected key(code: string) {
    const roster = this.app.roster;
    if (this.mode === 'name') {
      if (code === 'Backspace' || code === 'Delete') this.name = this.name.slice(0, -1);
      else if (code === 'Escape') this.mode = 'list';
      else if (code === 'Enter' && this.name.trim()) {
        const p = this.slots[this.sel];
        if (p) p.name = this.name.trim();
        else this.slots[this.sel] = newPilot(this.name.trim());
        this.app.saveRoster();
        this.mode = 'list';
      }
      return;
    }
    if (this.mode === 'confirm') {
      if (code === 'KeyY') {
        this.slots[this.sel] = null;
        this.app.saveRoster();
      }
      if (code === 'KeyY' || code === 'KeyN' || code === 'Escape') this.mode = 'list';
      return;
    }
    const p = this.slots[this.sel];
    if (code === 'ArrowUp') this.sel = (this.sel + SLOTS - 1) % SLOTS;
    else if (code === 'ArrowDown') this.sel = (this.sel + 1) % SLOTS;
    else if (code === 'Escape') this.app.title();
    else if (code === 'Enter' || code === 'Space') {
      if (!p) {
        this.mode = 'name';
        this.name = '';
      } else if (p.status === 'active') {
        roster.last = this.sel;
        this.app.saveRoster();
        this.app.summary();
      }
    } else if (code === 'KeyR' && p) {
      this.mode = 'name';
      this.name = p.name;
    } else if ((code === 'Backspace' || code === 'Delete') && p) this.mode = 'confirm';
  }

  protected draw(g: Gfx) {
    page(g, 'PILOT ROSTER', 'UP/DOWN SELECT - ENTER FLY OR NEW PILOT - R RENAME - DELETE REMOVE - ESC BACK');
    const cols = { n: 14, name: 28, rank: 132, missions: 226, score: 304 };
    g.text('NAME', cols.name, 24, DIM, 'small');
    g.text('RANK', cols.rank, 24, DIM, 'small');
    g.text('MISSIONS', cols.missions, 24, DIM, 'small', 'right');
    g.text('SCORE', cols.score, 24, DIM, 'small', 'right');
    this.slots.forEach((p, i) => {
      const y = 34 + i * 18;
      const sel = i === this.sel;
      if (sel) g.rect(8, y - 4, W - 16, 15, '#203868');
      g.text(String(i + 1), cols.n, y, sel ? PAL.yellow : DIM);
      if (sel && this.mode === 'name') {
        g.text(this.name, cols.name, y, PAL.white);
        if (this.blink) g.rect(cols.name + this.name.length * 6, y + 6, 5, 1, PAL.white);
        g.text('TYPE A NAME, ENTER', cols.rank + 40, y + 1, PAL.lightBlue, 'small');
        return;
      }
      if (!p) {
        g.text('- EMPTY -', cols.name, y, PAL.darkGrey);
        return;
      }
      const c = p.status === 'active' ? (sel ? PAL.white : PAL.grey) : PAL.red;
      g.text(p.name, cols.name, y, c);
      g.text(p.status === 'active' ? RANKS[p.rank] : p.status.toUpperCase(), cols.rank, y, c);
      g.text(String(p.missions), cols.missions, y, c, 'big', 'right');
      g.text(num(p.score), cols.score, y, c, 'big', 'right');
    });
    if (this.mode === 'confirm') {
      const p = this.slots[this.sel];
      g.bevel(60, 80, 200, 40, '#f0f0f0', PAL.white, PAL.grey);
      g.text(`REMOVE ${p?.name ?? ''}?`, W / 2, 90, PAL.darkRed, 'big', 'center');
      g.text('Y YES  -  N NO', W / 2, 104, PAL.blue, 'big', 'center');
    }
  }
}

// ------------------------------------------------------------------------------ assignment

export class SummaryScreen extends Menu {
  private row = 0;
  private static ROWS = 7;

  protected key(code: string) {
    const app = this.app;
    const s = app.ctx.settings;
    const dir = code === 'ArrowLeft' ? -1 : code === 'ArrowRight' ? 1 : 0;
    if (code === 'ArrowUp') this.row = (this.row + SummaryScreen.ROWS - 1) % SummaryScreen.ROWS;
    else if (code === 'ArrowDown') this.row = (this.row + 1) % SummaryScreen.ROWS;
    else if (code === 'Escape') app.rosterScreen();
    else if (code === 'Enter' || code === 'Space') {
      const seed = Math.floor(Math.random() * 1e6);
      const groups = createCombat(app.ctx.world, seed).groups;
      app.mission = generateMission(seed, app.ctx.world, groups, app.roster.line);
      app.briefing();
    } else if (dir) {
      if (this.row === 0) app.roster.style = cycle(STYLES, app.roster.style, dir);
      if (this.row === 1) s.realisticFlight = !s.realisticFlight;
      if (this.row === 2) s.realisticLanding = !s.realisticLanding;
      if (this.row === 3) {
        s.terrain = s.terrain === 'classic' ? 'rugged' : 'classic';
        s.terrainChosen = true;
        app.rebuildWorld();
      }
      if (this.row === 4) app.roster.line = cycle([3, 2, 1] as EnemyLine[], app.roster.line, dir);
      if (this.row === 5) s.night = !s.night;
      if (this.row === 6) s.training = !s.training;
      saveSettings(s);
      app.saveRoster();
    }
  }

  protected draw(g: Gfx) {
    const app = this.app;
    const p = app.pilot;
    const s = app.ctx.settings;
    page(g, 'ASSIGNMENT', 'UP/DOWN CHOOSE - LEFT/RIGHT CHANGE - ENTER ORDERS - ESC ROSTER');
    if (p) {
      g.text(pilotLine(p), W / 2, 26, PAL.white, 'big', 'center');
      const rep = p.reprimands > 0 ? `   REPRIMANDS ${p.reprimands}` : '';
      g.text(`MISSIONS ${p.missions}   SCORE ${num(p.score)}   KILLS ${p.kills}${rep}`, W / 2, 37, DIM, 'small', 'center');
    }
    g.text('DUTY', 40, 58, DIM);
    g.text('WESTERN EUROPE', 130, 58, PAL.grey);
    const rows: [string, string, string][] = [
      ['STYLE', STYLE_NAMES[app.roster.style], 'HOW FAR YOU PUT YOUR NECK OUT'],
      ['FLIGHT', s.realisticFlight ? 'REALISTIC' : 'EASY', s.realisticFlight ? 'TORQUE, WIND, TRIM, ROCKET AIM, LONG AAA' : 'THE CRAFT HOLDS ITSELF STEADY'],
      ['LANDING', s.realisticLanding ? 'REALISTIC' : 'EASY', s.realisticLanding ? 'LAND GENTLY OR BREAK THE GEAR' : 'FIRM LANDINGS ARE FORGIVEN'],
      ['TERRAIN', s.terrain === 'rugged' ? 'RUGGED' : 'CLASSIC', s.terrain === 'rugged' ? 'RIDGES AND VALLEYS TO HIDE IN' : 'OPEN COUNTRY WITH PYRAMID HILLS'],
      ['ENEMY', `${LINE_NAMES[app.roster.line]} UNITS`, app.roster.line === 1 ? 'ELITE CREWS, QUICK TO TRACK YOU' : app.roster.line === 2 ? 'TRAINED CREWS' : 'RESERVISTS, SLOW TO REACT'],
      ['TIME', s.night ? 'NIGHT' : 'DAY', s.night ? 'DARK OUTSIDE; TADS SEES IN INFRARED' : 'GOOD VISIBILITY, FOR THEM TOO'],
      ['TRAINING', s.training ? 'ON' : 'OFF', s.training ? 'NO DAMAGE, NO CRASHES, ENDLESS STORES' : 'A REAL MISSION, SCORED'],
    ];
    rows.forEach(([label, value, note], i) => {
      const y = 67 + i * 15;
      const sel = i === this.row;
      if (sel) g.rect(30, y - 2, 260, 15, '#203868');
      g.text(label, 40, y, sel ? PAL.yellow : DIM);
      g.text(sel ? `< ${value} >` : value, 130, y, PAL.white);
      g.text(note, 130, y + 9, DIM, 'small');
    });
    const risk = riskFactor({ style: app.roster.style, realisticFlight: s.realisticFlight, realisticLanding: s.realisticLanding, line: app.roster.line, night: s.night });
    if (s.training) g.text('TRAINING FLIGHT - NOT SCORED', W / 2, 174, PAL.amber, 'big', 'center');
    else g.text(`RISK: ${riskName(risk)}   SCORE X${risk.toFixed(2)}`, W / 2, 174, PAL.amber, 'big', 'center');
  }
}

// ------------------------------------------------------------------------------ briefing

export class BriefingScreen extends Menu {
  private map = false;
  private troops: MapTroop[] | null = null;

  protected key(code: string) {
    if (code === 'KeyM') this.map = !this.map;
    else if (code === 'Escape') this.map ? (this.map = false) : this.app.summary();
    else if (code === 'Enter' || code === 'Space') this.app.arming();
    else if (code === 'KeyI') this.app.go(new IntelScreen(this.app));
    else if (code === 'KeyS') this.app.go(new SickCallScreen(this.app, () => this.app.briefing()));
  }

  protected draw(g: Gfx) {
    const m = this.app.mission;
    if (!m) return;
    if (this.map) return this.drawMap(g);
    page(g, 'MISSION ORDERS', 'M MAP - I INTEL - S SICK CALL - ENTER ARMING - ESC ASSIGNMENT');
    const x = 14;
    g.text(`ORDERS NO. ${m.orderNo}`, x, 24, PAL.white);
    g.text(`H-HOUR ${m.hHour}`, W - x, 24, PAL.white, 'big', 'right');
    g.text(`FROM: ${m.unit}`, x, 35, DIM);
    g.text(`AREA: ${m.region}`, x, 45, DIM);
    g.text('PRIMARY OBJECTIVE', x, 60, PAL.yellow);
    g.text(`${m.primary.task}, GRID ${m.primary.grid}`, x, 70, PAL.white);
    g.text('SECONDARY OBJECTIVE', x, 85, PAL.yellow);
    g.text(`${m.secondary.task}, GRID ${m.secondary.grid}`, x, 95, PAL.white);
    g.text('PASSWORD', x, 112, DIM);
    g.text(m.password, x + 60, 112, PAL.lightBlue);
    g.text('COUNTERSIGN', 170, 112, DIM);
    g.text(m.countersign, 242, 112, PAL.lightBlue);
    g.text(`WEATHER: WIND ${m.windKt} KT FROM ${String(m.windFrom).padStart(3, '0')}, ${m.tempF} F`, x, 128, PAL.white);
    g.text(`ENEMY: ${LINE_NAMES[m.line]} UNITS`, x, 139, PAL.white);
    g.text(`TAKE OFF FROM HOME BASE, GRID ${gridRef(this.app.ctx.world.home.x, this.app.ctx.world.home.z)}`, x, 150, PAL.white);
    g.text(`MAX TAKEOFF WEIGHT ${num(maxWeight(m.tempF))} LB`, x, 161, PAL.white);
    g.text('CHALLENGED AT A FORWARD BASE, ANSWER WITH THE COUNTERSIGN', W / 2, 176, DIM, 'small', 'center');
  }

  private drawMap(g: Gfx) {
    const m = this.app.mission!;
    const world = this.app.ctx.world;
    const v = SECTOR_VIEW;
    g.rect(0, 0, W, H, PAL.blue);
    drawTerrainMap(g, world, v, PAL.grass);
    g.frame(v.x - 1, v.y - 1, v.w + 2, v.h + 2, PAL.white);
    drawBaseLabels(g, world, v);
    // intelligence knows where the enemy is at the start
    this.troops ??= troopsFrom(createCombat(world, m.seed).units);
    drawTroops(g, v, this.troops, this.clock);
    drawObjectives(g, v, [
      { ...m.primary, name: 'PRI', done: false },
      { ...m.secondary, name: 'SEC', done: false },
    ], this.clock);
    const [hx, hy] = toScreen(v, world.home.x, world.home.z);
    if (this.blink) drawCross(g, hx, hy, 5, PAL.yellow);
    g.text('SECTOR', 302, 8, PAL.white, 'small', 'center');
    g.text('MAP', 302, 15, PAL.white, 'small', 'center');
    g.text('PRI', 302, 34, PAL.violet, 'small', 'center');
    g.text(m.primary.grid, 302, 41, PAL.violet, 'small', 'center');
    g.text('SEC', 302, 54, PAL.violet, 'small', 'center');
    g.text(m.secondary.grid, 302, 61, PAL.violet, 'small', 'center');
    g.text('HOME', 302, 76, PAL.yellow, 'small', 'center');
    g.text(gridRef(world.home.x, world.home.z), 302, 83, PAL.yellow, 'small', 'center');
    g.text('FORWARD', 302, 100, PAL.white, 'small', 'center');
    g.text('BASES', 302, 107, PAL.white, 'small', 'center');
    g.text('REARM', 302, 114, PAL.white, 'small', 'center');
    g.text('M BACK', 302, 150, PAL.white, 'small', 'center');
    g.text('ORDERS', 18, 8, PAL.amber, 'small', 'center');
  }
}

// ------------------------------------------------------------------------------ intel

const ROLE: Record<UnitKind, string> = {
  tank: 'MAIN BATTLE TANK', bmp: 'APC WITH SAM TEAM', btr: 'WHEELED APC', zsu: 'AIR DEFENSE GUN', s60: 'HEAVY AA GUN', sa9: 'MISSILE LAUNCHER',
  truck: 'SUPPLY TRUCK', infantry: 'INFANTRY, SAM TEAMS', bunker: 'MG BUNKER', hind: 'ATTACK HELICOPTER', vulcan: 'OUR AIR DEFENSE',
};

/** What the enemy has in the sector, as intelligence sees it: types sure, numbers rough. */
export class IntelScreen extends Menu {
  protected key(code: string) {
    if (code === 'Escape' || code === 'Enter' || code === 'Space' || code === 'KeyI') this.app.briefing();
    else if (code === 'KeyS') this.app.go(new SickCallScreen(this.app, () => this.app.briefing()));
  }

  protected draw(g: Gfx) {
    const m = this.app.mission;
    if (!m) return;
    page(g, 'INTELLIGENCE', 'ENTER BACK TO ORDERS - S SICK CALL');
    const units = createCombat(this.app.ctx.world, m.seed).units.filter((u) => u.enemy);
    const counts = new Map<UnitKind, number>();
    for (const u of units) counts.set(u.kind, (counts.get(u.kind) ?? 0) + 1);
    // the dangerous ones first
    const order: UnitKind[] = ['hind', 'sa9', 's60', 'zsu', 'infantry', 'bmp', 'bunker', 'tank', 'btr', 'truck'];
    const rough = (n: number) => (n === 1 ? 'ONE' : n <= 3 ? 'A FEW' : n <= 6 ? 'SEVERAL' : 'MANY');
    g.text(`EXPECTED IN THE SECTOR - ${LINE_NAMES[m.line]} UNITS`, W / 2, 21, PAL.lightBlue, 'small', 'center');
    let y = 31;
    for (const k of order) {
      const n = counts.get(k);
      if (!n) continue;
      const t = THREATS[k];
      const threat = k === 'hind' ? 'GUNS, HUNTS HELICOPTERS'
        : t ? `${t.weapon === 'gun' ? 'GUN' : t.weapon === 'flak' ? 'AIRBURST' : 'IR MISSILE'} ${(t.range / 1000).toFixed(1)} KM, ${t.track === 'radar' ? 'RADAR' : 'OPTICAL'}`
        : 'NO THREAT TO AIRCRAFT';
      const danger = k === 'hind' || t?.track === 'radar' || t?.weapon === 'sam';
      g.text(UNIT_TYPES[k].name, 16, y, danger ? PAL.amber : PAL.white);
      g.text(rough(n), 304, y, DIM, 'big', 'right');
      g.text(`${ROLE[k]} - ${threat}`, 16, y + 8, DIM, 'small');
      y += 14;
    }
    const tip = m.line === 1 ? 'ELITE CREWS TRACK YOU FAST. STAY LOW AND KEEP MOVING'
      : m.line === 2 ? 'TRAINED CREWS. HUG THE GROUND NEAR AIR DEFENSES'
      : 'RESERVISTS ARE SLOW, BUT A SAM IS STILL A SAM';
    g.text(tip, W / 2, 178, PAL.lightBlue, 'small', 'center');
  }
}

// ------------------------------------------------------------------------------ sick call

/** Back out of the mission. It goes on the pilot's record as a reprimand. */
export class SickCallScreen extends Menu {
  constructor(app: App, private back: () => void) {
    super(app);
  }

  protected key(code: string) {
    if (code === 'KeyY') {
      const p = this.app.pilot;
      if (p) {
        p.reprimands++;
        this.app.saveRoster();
      }
      this.app.mission = null;
      this.app.summary();
    } else if (code === 'KeyN' || code === 'Escape') this.back();
  }

  protected draw(g: Gfx) {
    page(g, 'SICK CALL', 'Y REPORT SICK - N BACK TO THE MISSION');
    const p = this.app.pilot;
    g.text(p ? pilotLine(p) : '', W / 2, 50, PAL.white, 'big', 'center');
    g.text('REPORT SICK AND SIT THIS MISSION OUT?', W / 2, 80, PAL.white, 'big', 'center');
    g.text('THE FLIGHT SURGEON WILL GROUND YOU, BUT YOUR', W / 2, 100, DIM, 'big', 'center');
    g.text('RECORD GETS A REPRIMAND. REPRIMANDS SLOW PROMOTION.', W / 2, 111, DIM, 'big', 'center');
    if (p && p.reprimands > 0) g.text(`REPRIMANDS SO FAR: ${p.reprimands}`, W / 2, 132, PAL.amber, 'big', 'center');
    if (this.blink) g.text('Y / N', W / 2, 160, PAL.yellow, 'big', 'center');
  }
}

// ------------------------------------------------------------------------------ arming

type ArmRow = 'outer' | 'inner' | 'tips' | 'rounds' | 'fuel' | 'chaff' | 'flares';
const ARM_ROWS: ArmRow[] = ['outer', 'inner', 'tips', 'rounds', 'fuel', 'chaff', 'flares'];

export class ArmingScreen extends Menu {
  private row = 0;
  private warnAt = -9;

  private get limit() {
    return maxWeight(this.app.mission?.tempF ?? 59);
  }

  protected key(code: string) {
    const l = this.app.loadout;
    const dir = code === 'ArrowLeft' ? -1 : code === 'ArrowRight' ? 1 : 0;
    if (code === 'ArrowUp') this.row = (this.row + ARM_ROWS.length - 1) % ARM_ROWS.length;
    else if (code === 'ArrowDown') this.row = (this.row + 1) % ARM_ROWS.length;
    else if (code === 'Escape') this.app.briefing();
    else if (code === 'KeyS') this.app.go(new SickCallScreen(this.app, () => this.app.arming()));
    else if (code === 'Enter' || code === 'Space') {
      if (loadoutWeight(l) > this.limit) this.warnAt = this.clock;
      else this.app.transit();
    } else if (dir) {
      const r = ARM_ROWS[this.row];
      if (r === 'outer' || r === 'inner') l[r] = cycle(PODS, l[r], dir);
      if (r === 'tips') l.sidewinders = !l.sidewinders;
      if (r === 'rounds') l.rounds = clamp(l.rounds + dir * 100, 0, MAX_ROUNDS);
      if (r === 'fuel') l.fuel = clamp(l.fuel + dir * 20, 100, MAX_FUEL);
      if (r === 'chaff' || r === 'flares') l[r] = clamp(l[r] + dir * 5, 0, MAX_CARTRIDGES);
    }
  }

  private value(r: ArmRow): string {
    const l = this.app.loadout;
    switch (r) {
      case 'outer':
      case 'inner':
        return `2 X ${POD_NAMES[l[r]]}`;
      case 'tips':
        return l.sidewinders ? '2 X AIM-9 SIDEWINDER' : 'EMPTY';
      case 'rounds':
        return `${num(l.rounds)} ROUNDS 30MM`;
      case 'fuel':
        return `${l.fuel} GALLONS`;
      default:
        return `${l[r]} CARTRIDGES`;
    }
  }

  protected draw(g: Gfx) {
    page(g, 'ARMING - AH-64A', 'ARROWS CHOOSE AND CHANGE - ENTER ACCEPT - S SICK CALL - ESC ORDERS');
    this.drawCraft(g);
    const labels: Record<ArmRow, string> = {
      outer: 'OUTBOARD', inner: 'INBOARD', tips: 'WINGTIPS', rounds: 'CANNON', fuel: 'FUEL', chaff: 'CHAFF', flares: 'FLARES',
    };
    ARM_ROWS.forEach((r, i) => {
      const y = 88 + i * 11;
      const sel = i === this.row;
      if (sel) g.rect(20, y - 2, 280, 11, '#203868');
      g.text(labels[r], 30, y, sel ? PAL.yellow : DIM);
      g.text(sel ? `< ${this.value(r)} >` : this.value(r), 110, y, PAL.white);
    });
    const gross = loadoutWeight(this.app.loadout);
    const over = gross > this.limit;
    g.text(`GROSS ${num(gross)} LB`, 30, 168, over ? PAL.red : PAL.white);
    g.text(`MAX ${num(this.limit)} LB`, 290, 168, PAL.white, 'big', 'right');
    // bar from 17,000 lb to 5% over the limit
    const lo = 17000, hi = this.limit * 1.05;
    const bx = 30, bw = 260;
    const fx = (w: number) => bx + (clamp(w, lo, hi) - lo) / (hi - lo) * bw;
    g.rect(bx, 178, bw, 5, PAL.darkGrey);
    g.rect(bx, 178, fx(gross) - bx, 5, over ? PAL.red : PAL.green);
    g.rect(Math.round(fx(this.limit)), 176, 1, 9, PAL.white);
    if (over && (this.clock - this.warnAt < 2 ? this.blink : true)) g.text('OVERWEIGHT', W / 2, 168, PAL.red, 'big', 'center');
  }

  /** Front view of the stub wings with what hangs on each station. */
  private drawCraft(g: Gfx) {
    const l = this.app.loadout;
    const cx = W / 2, wy = 44;
    g.rect(cx - 72, wy - 1, 144, 3, PAL.panelHi);
    g.circle(cx, wy - 6, 11, PAL.panel, PAL.panelHi);
    g.circle(cx, wy - 10, 5, '#304060', PAL.grey); // canopy
    g.rect(cx - 1, wy - 26, 2, 9, PAL.grey); // rotor mast
    g.rect(cx - 60, wy - 26, 120, 1, PAL.grey);
    g.rect(cx - 6, wy + 4, 12, 3, PAL.darkGrey); // gun turret
    g.rect(cx - 1, wy + 7, 2, 6, PAL.darkGrey);
    const hl = (this.row === 0 ? 'outer' : this.row === 1 ? 'inner' : this.row === 2 ? 'tips' : null) as 'outer' | 'inner' | 'tips' | null;
    for (const side of [-1, 1]) {
      this.pod(g, cx + side * 50, wy + 2, l.outer, hl === 'outer');
      this.pod(g, cx + side * 28, wy + 2, l.inner, hl === 'inner');
      const tx = cx + side * 72;
      if (l.sidewinders) {
        g.circle(tx, wy + 7, 3, PAL.grey);
        g.line(tx - 5, wy + 7, tx + 5, wy + 7, PAL.grey);
        g.line(tx, wy + 3, tx, wy + 11, PAL.grey);
      }
      if (hl === 'tips') g.frame(tx - 7, wy + 1, 15, 13, PAL.yellow);
    }
  }

  private pod(g: Gfx, x: number, y: number, p: Pod, hl: boolean) {
    g.rect(x - 1, y, 2, 3, PAL.darkGrey); // pylon
    if (p === 'hellfire') {
      for (const dx of [-3, 3]) for (const dy of [7, 14]) g.circle(x + dx, y + dy, 2.6, '#c0c0b0', PAL.darkGrey);
      g.rect(x - 7, y + 3, 14, 1, PAL.darkGrey);
    } else if (p === 'rockets19' || p === 'rockets7') {
      const r = p === 'rockets19' ? 7 : 5;
      g.circle(x, y + 3 + r, r, '#506048', PAL.grey);
      for (let i = 0; i < (p === 'rockets19' ? 6 : 4); i++) {
        const [px, py] = g.polar(x, y + 3 + r, r * 0.55, i * (360 / (p === 'rockets19' ? 6 : 4)));
        g.circle(px, py, 0.8, PAL.black);
      }
      g.circle(x, y + 3 + r, 0.8, PAL.black);
    }
    if (hl) g.frame(x - 9, y - 1, 19, 22, PAL.yellow);
  }
}

// ------------------------------------------------------------------------------ transit

export class TransitScreen extends Menu {
  protected key(code: string) {
    if (code === 'Escape') this.app.arming();
    else if (code === 'Enter' || code === 'Space') this.app.fly();
  }

  protected draw(g: Gfx) {
    const m = this.app.mission;
    if (!m) return;
    page(g, 'TRANSIT', 'SPACE MAN THE AIRCRAFT - ESC ARMING');
    const lines: [string, string][] = [
      ['YOUR AH-64A IS ARMED AND FUELED', PAL.white],
      ['AT HOME BASE. START BOTH ENGINES,', PAL.white],
      ['ENGAGE THE ROTOR AND TAKE OFF.', PAL.white],
      ['', PAL.white],
      [`PRIMARY:   ${m.primary.label} AT ${m.primary.grid}`, PAL.yellow],
      [`SECONDARY: ${m.secondary.label} AT ${m.secondary.grid}`, PAL.yellow],
      [`PASSWORD ${m.password}  COUNTERSIGN ${m.countersign}`, PAL.lightBlue],
      ['', PAL.white],
      ['THE INS IS SET ON THE PRIMARY.', DIM],
      ['P PAUSES AND LISTS THE CONTROLS.', DIM],
    ];
    lines.forEach(([s, c], i) => g.text(s, W / 2, 40 + i * 12, c, 'big', 'center'));
    if (this.blink) g.text('PRESS SPACE', W / 2, 172, PAL.white, 'big', 'center');
  }
}

// ------------------------------------------------------------------------------ debrief

export class DebriefScreen extends Menu {
  private score: Score;
  private before: number;

  constructor(app: App, private r: FlightReport) {
    super(app);
    this.score = scoreMission({ ...r, risk: app.risk });
    const p = app.pilot;
    this.before = p?.score ?? 0;
    if (p && !r.training) {
      recordMission(p, this.score.total, r.kills.length);
      app.saveRoster();
    }
  }

  protected key(code: string) {
    if (code === 'Enter' || code === 'Space' || code === 'Escape') this.app.summary();
  }

  private killText(): string {
    if (this.r.kills.length === 0) return 'NO ENEMY UNITS DESTROYED';
    const counts = new Map<UnitKind, number>();
    for (const k of this.r.kills) counts.set(k, (counts.get(k) ?? 0) + 1);
    return 'DESTROYED: ' + [...counts].map(([k, n]) => `${n} ${UNIT_TYPES[k].name}`).join(', ');
  }

  protected draw(g: Gfx) {
    const app = this.app;
    const m = app.mission;
    const p = app.pilot;
    const r = this.r;
    const s = this.score;
    page(g, 'DEBRIEFING', 'ENTER CONTINUE');
    if (p) g.text(pilotLine(p), W / 2, 22, PAL.white, 'big', 'center');
    g.text(`ORDERS ${m?.orderNo ?? ''}   FLIGHT TIME ${clockTime(r.elapsed)}`, W / 2, 32, DIM, 'small', 'center');
    const bad = r.ending === 'crash';
    // the kill line is shown in full below
    r.lines.filter((l) => !l.includes('ENEMY UNIT')).slice(0, 3).forEach((l, i) => g.text(l, 16, 42 + i * 10, bad ? PAL.red : PAL.white));
    const obj = (label: string, done: boolean, y: number) => {
      g.text(label, 16, y, DIM);
      g.text(done ? 'ACHIEVED' : 'NOT ACHIEVED', 130, y, done ? PAL.green : PAL.red);
    };
    obj('PRIMARY', r.primary, 76);
    obj('SECONDARY', r.secondary, 86);
    const words = this.killText().split(' ');
    let line = '';
    let y = 98;
    for (const w of words) {
      if ((line + ' ' + w).length > 74) {
        g.text(line, 16, y, PAL.grey, 'small');
    if (r.friendlyKills > 0) g.text(`FRIENDLY UNITS DESTROYED: ${r.friendlyKills}`, 16, y + 8, PAL.red, 'small');
        y += 7;
        line = w;
      } else line = line ? `${line} ${w}` : w;
    }
    g.text(line, 16, y, PAL.grey, 'small');
    g.rect(16, 120, W - 32, 1, PAL.darkGrey);
    if (r.ending === 'abort') {
      g.text('MISSION ABORTED - NO CREDIT', W / 2, 132, PAL.red, 'big', 'center');
    } else {
      g.text(`OBJECTIVES ${num(s.objectives)}   TARGETS ${num(s.targets)}`, W / 2, 126, PAL.white, 'small', 'center');
      const surv = r.ending === 'base' ? 'LANDED AT BASE' : r.ending === 'field' ? 'LANDED IN THE FIELD' : 'CRASHED';
      g.text(`RISK X${app.risk.toFixed(2)}   TIME X${s.timeFactor.toFixed(2)}   ${surv} X${s.survival.toFixed(1)}`, W / 2, 134, PAL.white, 'small', 'center');
      g.text(`MISSION RATED ${s.rating}`, W / 2, 146, s.rating === 'POOR' ? PAL.red : PAL.green, 'big', 'center');
    }
    if (r.training) {
      g.text('TRAINING FLIGHT - NOT SCORED', W / 2, 160, PAL.amber, 'big', 'center');
      return;
    }
    g.text(`MISSION SCORE ${num(s.total)}`, W / 2, 160, PAL.yellow, 'big', 'center');
    g.text(`CAREER ${num(this.before)} + ${num(s.total)} = ${num(this.before + s.total)}`, W / 2, 174, PAL.white, 'big', 'center');
  }
}
