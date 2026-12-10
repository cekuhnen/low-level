// Pictures for the choice lists: what next after a mission, and what to do on the ground.
// Each is drawn on a blue tile about 24 x 20 logical pixels. Our own drawings.

import type { Gfx } from '../gfx';
import type { Box } from '../widgets';
import { drawDutyPatch } from './badges';
import { drawPortrait } from './portraits';

export type Icon = 'fly' | 'style' | 'transfer' | 'leave' | 'inspect' | 'takeoff' | 'rearm' | 'repair' | 'walk';

const TILE = '#1830a0', K = '#101010', GR = '#a8a8b0', WH = '#f0f0f0';

export function drawIcon(g: Gfx, b: Box, icon: Icon, dim = false) {
  const p = (u: number, v: number): [number, number] => [b.x + u * b.w, b.y + v * b.h];
  const sky = icon === 'fly' || icon === 'style' || icon === 'leave';
  g.rect(b.x, b.y, b.w, b.h, sky ? '#40a0f0' : TILE);
  g.clip(b.x, b.y, b.w, b.h, () => {
    switch (icon) {
      case 'fly': // helicopter head on
        g.rect(p(0.1, 0)[0], p(0, 0.2)[1], b.w * 0.8, 1, K);
        g.rect(p(0.48, 0)[0], p(0, 0.2)[1], 1.2, b.h * 0.15, K);
        g.circle(...p(0.5, 0.52), b.w * 0.16, K);
        g.rect(p(0.18, 0)[0], p(0, 0.5)[1], b.w * 0.64, 2, K);
        g.circle(...p(0.3, 0.6), b.w * 0.05, '#e02020');
        g.circle(...p(0.7, 0.6), b.w * 0.05, '#e02020');
        g.rect(p(0.3, 0)[0], p(0, 0.82)[1], b.w * 0.4, 1, K);
        g.rect(b.x, p(0, 0.94)[1], b.w, b.h * 0.06, '#e02020');
        break;
      case 'style':
        drawPortrait(g, { x: p(0.2, 0)[0], y: b.y + 1, w: b.w * 0.6, h: b.h + 2 }, 'volunteer');
        break;
      case 'transfer': // a fan of unit patches
        g.rect(b.x, b.y, b.w, b.h, '#707078');
        drawDutyPatch(g, { x: p(0.02, 0)[0], y: p(0, 0.15)[1], w: b.w * 0.4, h: b.h * 0.8 }, 'mideast');
        drawDutyPatch(g, { x: p(0.3, 0)[0], y: p(0, 0.1)[1], w: b.w * 0.4, h: b.h * 0.8 }, 'seasia');
        drawDutyPatch(g, { x: p(0.58, 0)[0], y: p(0, 0.15)[1], w: b.w * 0.4, h: b.h * 0.8 }, 'camerica');
        break;
      case 'leave': // beach with a palm
        g.rect(b.x, p(0, 0.55)[1], b.w, b.h * 0.2, '#2060d0');
        g.rect(b.x, p(0, 0.75)[1], b.w, b.h * 0.25, '#f0d080');
        g.rect(p(0.2, 0)[0], p(0, 0.15)[1], b.w * 0.3, 2, WH);
        g.polyline([p(0.25, 0.85), p(0.3, 0.5), p(0.36, 0.25)], '#805020', 1.4);
        for (const [u, v] of [[0.14, 0.3], [0.56, 0.3], [0.2, 0.15], [0.5, 0.16]]) g.line(...p(0.36, 0.25), ...p(u, v), '#20a030', 1.4);
        g.poly([p(0.6, 0.75), p(1, 0.6), p(1, 0.75)], '#30a040');
        break;
      case 'inspect': // torch
        g.rect(p(0.05, 0)[0], p(0, 0.44)[1], b.w * 0.55, b.h * 0.14, K);
        g.rect(p(0.2, 0)[0], p(0, 0.47)[1], b.w * 0.08, 1, GR);
        g.poly([p(0.6, 0.38), p(0.68, 0.38), p(0.68, 0.64), p(0.6, 0.64)], GR);
        g.poly([p(0.68, 0.4), p(1, 0.12), p(1, 0.9), p(0.68, 0.62)], '#f8d040');
        break;
      case 'takeoff': // helicopter from behind
        g.rect(b.x, p(0, 0.5)[1], b.w, 1, K);
        g.rect(p(0.47, 0)[0], p(0, 0.12)[1], 2, b.h * 0.78, K);
        g.circle(...p(0.5, 0.56), b.w * 0.14, K);
        g.rect(p(0.3, 0)[0], p(0, 0.86)[1], b.w * 0.4, 1, K);
        g.rect(p(0.2, 0)[0], p(0, 0.66)[1], b.w * 0.6, 1, K);
        break;
      case 'rearm': // fuel nozzle and hose
        g.polyline([p(0, 0.9), p(0.3, 0.7), p(0.5, 0.6)], K, 2);
        g.poly([p(0.45, 0.5), p(0.7, 0.3), p(0.78, 0.42), p(0.55, 0.66)], GR);
        g.poly([p(0.7, 0.3), p(0.98, 0.1), p(1, 0.18), p(0.76, 0.38)], '#d0d0d8');
        g.rect(p(0.5, 0)[0], p(0, 0.62)[1], b.w * 0.12, b.h * 0.18, K);
        break;
      case 'repair': // spanner
        g.line(...p(0.18, 0.8), ...p(0.78, 0.25), GR, 3);
        g.circle(...p(0.82, 0.22), b.w * 0.12, GR);
        g.circle(...p(0.88, 0.14), b.w * 0.06, TILE);
        g.circle(...p(0.15, 0.82), b.w * 0.1, GR);
        g.circle(...p(0.1, 0.9), b.w * 0.05, TILE);
        break;
      case 'walk': // a pilot walking away
        g.circle(...p(0.5, 0.18), b.w * 0.07, '#e8a070');
        g.rect(p(0.44, 0)[0], p(0, 0.27)[1], b.w * 0.13, b.h * 0.36, K);
        g.line(...p(0.47, 0.62), ...p(0.38, 0.95), K, 1.6);
        g.line(...p(0.54, 0.62), ...p(0.64, 0.95), K, 1.6);
        g.line(...p(0.45, 0.32), ...p(0.36, 0.55), K, 1.2);
        g.line(...p(0.56, 0.32), ...p(0.66, 0.52), K, 1.2);
        break;
    }
  });
  if (dim) {
    g.ctx.globalAlpha = 0.55;
    g.rect(b.x, b.y, b.w, b.h, '#ffffff');
    g.ctx.globalAlpha = 1;
  }
}
