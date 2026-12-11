// Small portraits for the three styles of flying: a soldier in a field cap, a pilot with
// the visor up, and one with the visor down. Our own drawings, about 26 x 30 logical pixels.

import type { Style } from '../../sim/scoring';
import type { Gfx } from '../gfx';
import type { Box } from '../widgets';
import { artImage, PORTRAIT_IMAGES } from './images';

const SKIN = '#e8a070', SKIN_LO = '#b87040', K = '#101010', HELM = '#b8b8c0', HELM_LO = '#707078';

export function drawPortrait(g: Gfx, b: Box, style: Style) {
  const painting = artImage(PORTRAIT_IMAGES[style]);
  if (painting) {
    g.ctx.drawImage(painting, b.x, b.y, b.w, b.h);
    return;
  }
  const p = (u: number, v: number): [number, number] => [b.x + u * b.w, b.y + v * b.h];
  const [cx] = p(0.5, 0);
  // shoulders and collar
  g.poly([p(0.08, 1), p(0.18, 0.8), p(0.82, 0.8), p(0.92, 1)], style === 'regular' ? '#3c7030' : '#5a6448');
  g.poly([p(0.36, 0.8), p(0.5, 0.94), p(0.64, 0.8)], style === 'regular' ? '#e8e8e0' : '#404838');
  // neck and face
  g.rect(p(0.4, 0)[0], p(0, 0.66)[1], b.w * 0.2, b.h * 0.16, SKIN_LO);
  const [fx, fy] = p(0.5, 0.48);
  g.circle(fx, fy, b.w * 0.24, SKIN);
  g.rect(p(0.36, 0)[0], p(0, 0.66)[1], b.w * 0.28, 1, SKIN_LO); // jaw shadow
  g.rect(p(0.44, 0)[0], p(0, 0.6)[1], b.w * 0.12, 1, '#a04030'); // mouth

  if (style === 'regular') {
    // field cap with camouflage
    g.poly([p(0.24, 0.36), p(0.28, 0.12), p(0.72, 0.12), p(0.76, 0.36)], '#4c8a38');
    g.rect(p(0.2, 0)[0], p(0, 0.34)[1], b.w * 0.62, b.h * 0.05, '#3a6c2c');
    for (const [u, v, c] of [[0.36, 0.2, '#7a5a30'], [0.56, 0.16, '#2a4a20'], [0.62, 0.27, '#7a5a30'], [0.42, 0.29, '#2a4a20']] as const) {
      g.rect(p(u, 0)[0], p(0, v)[1], b.w * 0.1, b.h * 0.05, c);
    }
    // sunglasses
    g.rect(p(0.28, 0)[0], p(0, 0.43)[1], b.w * 0.44, b.h * 0.08, K);
    return;
  }
  // flight helmet
  g.clip(b.x, b.y, b.w, b.h * 0.42, () => g.circle(fx, fy - b.h * 0.04, b.w * 0.32, HELM, HELM_LO, 0.8));
  g.rect(p(0.18, 0)[0], p(0, 0.38)[1], b.w * 0.08, b.h * 0.28, HELM); // ear cups
  g.rect(p(0.74, 0)[0], p(0, 0.38)[1], b.w * 0.08, b.h * 0.28, HELM);
  g.line(p(0.24, 0)[0], p(0, 0.62)[1], cx - 2, p(0, 0.62)[1], K, 0.8); // microphone boom
  g.rect(cx - 3, p(0, 0.6)[1], 2, 2, K);
  if (style === 'volunteer') {
    g.rect(p(0.24, 0)[0], p(0, 0.14)[1], b.w * 0.52, b.h * 0.07, '#303848'); // visor up
    g.rect(p(0.3, 0)[0], p(0, 0.43)[1], b.w * 0.4, b.h * 0.07, K); // sunglasses
  } else {
    g.rect(p(0.24, 0)[0], p(0, 0.34)[1], b.w * 0.52, b.h * 0.2, '#181c24'); // visor down
    g.rect(p(0.3, 0)[0], p(0, 0.37)[1], b.w * 0.16, 1, '#6070a0');
    g.poly([p(0.44, 0.08), p(0.56, 0.08), p(0.5, 0.15)], '#e02020');
  }
}
