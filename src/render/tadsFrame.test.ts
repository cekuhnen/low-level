import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Unit, UnitKind } from '../sim/units';
import { CombatView } from './combatView';
import { frameModel, TADS_FILL_H, TADS_FILL_W } from './tadsFrame';

/** Fraction of the screen's half width and half height the model's box covers once framed. */
function framed(kind: UnitKind, heading: number, from: [number, number, number], aspect = 1.4) {
  const view = new CombatView(new THREE.Scene());
  view.setUnits([{ kind, x: 0, y: 0, z: 0, heading } as Unit]);
  const obj = view.unitObject(0)!;
  const cam = new THREE.PerspectiveCamera(10, aspect, 1, 10000);
  cam.position.set(...from);
  const tan = frameModel(cam, obj, aspect);
  cam.fov = (2 * Math.atan(tan) * 180) / Math.PI;
  cam.updateProjectionMatrix();
  let w = 0, h = 0;
  // corners of the model's own box, projected through the framed camera
  const local = obj.userData.localBox as THREE.Box3;
  for (let k = 0; k < 8; k++) {
    const p = new THREE.Vector3(k & 1 ? local.max.x : local.min.x, k & 2 ? local.max.y : local.min.y, k & 4 ? local.max.z : local.min.z);
    p.applyMatrix4(obj.matrixWorld).project(cam);
    w = Math.max(w, Math.abs(p.x));
    h = Math.max(h, Math.abs(p.y));
  }
  return { w, h };
}

describe('target camera framing', () => {
  for (const kind of ['btr', 'tank', 'truck', 'infantry', 'bunker'] as UnitKind[]) {
    for (const heading of [0, Math.PI / 4, Math.PI / 2]) {
      it(`${kind} at heading ${heading.toFixed(2)} fills the screen without spilling over`, () => {
        const { w, h } = framed(kind, heading, [0, 120, 2000]);
        // one of the two limits is met, neither is passed
        expect(Math.max(w / TADS_FILL_W, h / TADS_FILL_H)).toBeCloseTo(1, 2);
        expect(w).toBeLessThanOrEqual(TADS_FILL_W + 1e-6);
        expect(h).toBeLessThanOrEqual(TADS_FILL_H + 1e-6);
      });
    }
  }

  it('a vehicle seen side on spans most of the width', () => {
    const { w } = framed('btr', Math.PI / 2, [0, 60, 2000]);
    expect(w).toBeGreaterThan(0.85);
  });
});
