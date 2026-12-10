// Ground layers (fields, rivers, roads, pads, crop patches) laid over RUGGED terrain.
//
// Each flat polygon is cut into small triangles and lifted onto the ground, so it follows
// the hills. Drawn after the terrain, tested against its depth but not writing any, and
// pulled a little toward the camera in the shader so it always wins against the slope it
// lies on: the pull grows with distance, as the depth buffer's precision falls off. Layers
// then cover each other in draw order, as on CLASSIC, and vehicles and buildings drawn after
// them still test against the terrain alone.

import * as THREE from 'three';
import { terrainHeight, type World } from '../sim/terrain';

/** Longest edge after cutting, in metres: about a third of a terrain cell. */
const MAX_EDGE = 34;

/** A ground-layer material for RUGGED terrain, drawn at `order`. */
export function drapeMaterial(color: string, order: number) {
  const m = new THREE.MeshBasicMaterial({ color, depthTest: true, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        // slide along the line of sight toward the eye: same place on screen, nearer in depth
        float d = length(mvPosition.xyz);
        gl_Position = projectionMatrix * vec4(mvPosition.xyz * max(0.0, (d - 0.25 - 0.004 * d) / d), 1.0);
      }`,
    );
  };
  m.customProgramCacheKey = () => 'drape';
  return { m, order };
}

/** Cut a flat (y = 0) geometry into small triangles lying on the terrain. */
export function drapeGeometry(geo: THREE.BufferGeometry, world: World): THREE.BufferGeometry {
  const src = geo.index ? geo.toNonIndexed() : geo;
  const p = src.getAttribute('position');
  const out: number[] = [];
  const put = (x: number, z: number) => out.push(x, terrainHeight(world, x, z), z);
  const cut = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number, depth: number) => {
    const ab = Math.hypot(bx - ax, bz - az), bc = Math.hypot(cx - bx, cz - bz), ca = Math.hypot(ax - cx, az - cz);
    const longest = Math.max(ab, bc, ca);
    if (longest <= MAX_EDGE || depth > 14) {
      put(ax, az);
      put(bx, bz);
      put(cx, cz);
      return;
    }
    // halve the longest edge
    if (longest === ab) {
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      cut(ax, az, mx, mz, cx, cz, depth + 1);
      cut(mx, mz, bx, bz, cx, cz, depth + 1);
    } else if (longest === bc) {
      const mx = (bx + cx) / 2, mz = (bz + cz) / 2;
      cut(ax, az, bx, bz, mx, mz, depth + 1);
      cut(ax, az, mx, mz, cx, cz, depth + 1);
    } else {
      const mx = (cx + ax) / 2, mz = (cz + az) / 2;
      cut(ax, az, bx, bz, mx, mz, depth + 1);
      cut(mx, mz, bx, bz, cx, cz, depth + 1);
    }
  };
  for (let i = 0; i < p.count; i += 3) cut(p.getX(i), p.getZ(i), p.getX(i + 1), p.getZ(i + 1), p.getX(i + 2), p.getZ(i + 2), 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return g;
}
