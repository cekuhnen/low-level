// Screen setup: a 4:3 box with black borders holding two stacked canvases,
// the three.js view underneath and the 2D layer on top. Everything is laid
// out on a 320 x 200 logical grid (Amiga pixels are 1.2x taller than wide).
//
// Sharp mode renders both layers at the display's full resolution.
// Retro mode renders both at 320 x 200 and scales them up with hard pixels.

import * as THREE from 'three';
import { Gfx, W, H } from '../ui/gfx';

/** A rectangle in logical 320 x 200 screen coordinates. */
export interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const FULL_SCREEN: Area = { x: 0, y: 0, w: W, h: H };

export class Display {
  readonly renderer: THREE.WebGLRenderer;
  readonly overlay: HTMLCanvasElement;
  readonly gfx: Gfx;
  private cssW = 640;
  private cssH = 480;
  private bufW = 640;
  private bufH = 480;

  constructor(private root: HTMLElement, private retro: boolean) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(1);
    this.renderer.autoClear = false;
    this.overlay = document.createElement('canvas');
    root.append(this.renderer.domElement, this.overlay);
    const ctx = this.overlay.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    this.gfx = new Gfx(ctx);
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  get isRetro() {
    return this.retro;
  }

  setRetro(on: boolean) {
    this.retro = on;
    this.resize();
  }

  resize() {
    const ww = window.innerWidth;
    const wh = window.innerHeight;
    this.cssW = Math.floor(Math.min(ww, (wh * 4) / 3));
    this.cssH = Math.floor((this.cssW * 3) / 4);
    Object.assign(this.root.style, {
      width: `${this.cssW}px`,
      height: `${this.cssH}px`,
      left: `${Math.floor((ww - this.cssW) / 2)}px`,
      top: `${Math.floor((wh - this.cssH) / 2)}px`,
    });
    this.root.classList.toggle('retro', this.retro);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.bufW = this.retro ? W : Math.round(this.cssW * dpr);
    this.bufH = this.retro ? H : Math.round(this.cssH * dpr);
    this.renderer.setSize(this.bufW, this.bufH, false);
    this.overlay.width = this.bufW;
    this.overlay.height = this.bufH;
  }

  /** Buffer pixels per logical pixel, vertically: 1 in retro mode, about 6 when sharp. */
  pixelSize(): number {
    return this.bufH / H;
  }

  /** Aspect ratio of a logical screen area as seen on screen. */
  aspect(area: Area): number {
    return ((area.w / W) * this.cssW) / ((area.h / H) * this.cssH);
  }

  /** Draw the 3D scene into a logical screen area (the windscreen, or the whole screen). */
  render3D(scene: THREE.Scene, camera: THREE.Camera, area: Area) {
    const r = this.renderer;
    const sx = this.bufW / W;
    const sy = this.bufH / H;
    const x = Math.floor(area.x * sx);
    const w = Math.ceil(area.w * sx);
    const h = Math.ceil(area.h * sy);
    const y = this.bufH - Math.floor(area.y * sy) - h;
    r.setScissorTest(false);
    r.setClearColor(0x000000);
    r.clear();
    r.setViewport(x, y, w, h);
    r.setScissor(x, y, w, h);
    r.setScissorTest(true);
    r.clear();
    r.render(scene, camera);
  }

  /** Draw a second view into part of the screen (the target camera), over what is there. */
  renderInset(scene: THREE.Scene, camera: THREE.Camera, area: Area) {
    const r = this.renderer;
    const sx = this.bufW / W;
    const sy = this.bufH / H;
    const x = Math.floor(area.x * sx);
    const w = Math.ceil(area.w * sx);
    const h = Math.ceil(area.h * sy);
    const y = this.bufH - Math.floor(area.y * sy) - h;
    r.setViewport(x, y, w, h);
    r.setScissor(x, y, w, h);
    r.setScissorTest(true);
    r.clear();
    r.render(scene, camera);
  }

  /**
   * Draw the scene again, as laid out for `view`, but only inside `clip` (the window HUD's
   * infrared picture over the plain night view). The picture lines up with what is under it.
   */
  renderClipped(scene: THREE.Scene, camera: THREE.Camera, view: Area, clip: Area) {
    const r = this.renderer;
    const sx = this.bufW / W;
    const sy = this.bufH / H;
    const vh = Math.ceil(view.h * sy);
    r.setViewport(Math.floor(view.x * sx), this.bufH - Math.floor(view.y * sy) - vh, Math.ceil(view.w * sx), vh);
    const ch = Math.ceil(clip.h * sy);
    r.setScissor(Math.floor(clip.x * sx), this.bufH - Math.floor(clip.y * sy) - ch, Math.ceil(clip.w * sx), ch);
    r.setScissorTest(true);
    r.clear();
    r.render(scene, camera);
  }

  clear3D() {
    const r = this.renderer;
    r.setScissorTest(false);
    r.setClearColor(0x000000);
    r.clear();
  }

  /** Prepare the 2D layer for drawing in logical coordinates. */
  begin2D(): Gfx {
    const ctx = this.gfx.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.bufW, this.bufH);
    ctx.setTransform(this.bufW / W, 0, 0, this.bufH / H, 0, 0);
    return this.gfx;
  }

  /** Convert a mouse position to logical coordinates. */
  toLogical(clientX: number, clientY: number): [number, number] {
    const rect = this.overlay.getBoundingClientRect();
    return [((clientX - rect.left) / rect.width) * W, ((clientY - rect.top) / rect.height) * H];
  }
}
