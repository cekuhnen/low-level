// three.js side of the countryside. There are thousands of small objects, so
// everything is merged or instanced: a handful of draw calls in all.

import * as THREE from 'three';
import { PAL } from './palette';
import { PYLON_HEIGHT, type Patch, type Pylon, type Tree } from '../sim/scenery';
import type { Building, World } from '../sim/terrain';

const UP = new THREE.Vector3(0, 1, 0);

function geometry(pos: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

const lambert = (color: string) => new THREE.MeshLambertMaterial({ color, flatShading: true, side: THREE.DoubleSide });

/** Flat patches, one mesh per colour, drawn without depth like the rest of the ground. */
function addPatches(scene: THREE.Scene, patches: Patch[], colours: readonly string[], order: number) {
  colours.forEach((colour, i) => {
    const pos: number[] = [];
    for (const p of patches) {
      if (p.colour !== i) continue;
      const [a, b, c, d] = p.corners;
      for (const [x, z] of [a, b, c, a, c, d]) pos.push(x, 0, z);
    }
    if (!pos.length) return;
    const mesh = new THREE.Mesh(geometry(pos), new THREE.MeshBasicMaterial({ color: colour, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    scene.add(mesh);
  });
}

interface Placement {
  x: number;
  y: number;
  z: number;
  /** Turn about the vertical, radians. */
  turn: number;
  sx: number;
  sy: number;
  sz: number;
}

function instances(scene: THREE.Scene, geo: THREE.BufferGeometry, colour: string, list: Placement[]) {
  if (!list.length) return;
  const mesh = new THREE.InstancedMesh(geo, lambert(colour), list.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  list.forEach((t, i) => {
    m.compose(p.set(t.x, t.y, t.z), q.setFromAxisAngle(UP, t.turn), s.set(t.sx, t.sy, t.sz));
    mesh.setMatrixAt(i, m);
  });
  // spread over the whole sector, so culling the lot as one would never help
  mesh.frustumCulled = false;
  scene.add(mesh);
}

function addTrees(scene: THREE.Scene, trees: Tree[]) {
  // unit trees: 1 m tall, standing on y = 0
  const cone = new THREE.ConeGeometry(0.28, 0.9, 5);
  cone.translate(0, 0.55, 0);
  const crown = new THREE.OctahedronGeometry(0.36);
  crown.scale(1, 1.05, 1);
  crown.translate(0, 0.62, 0);
  const trunk = new THREE.BoxGeometry(0.08, 0.34, 0.08);
  trunk.translate(0, 0.16, 0);

  const place = (t: Tree, i: number): Placement => ({ x: t.x, y: t.y - 0.4, z: t.z, turn: i * 2.4, sx: t.h, sy: t.h, sz: t.h });
  const all = trees.map(place);
  instances(scene, trunk, PAL.trunk, all);
  instances(scene, cone, PAL.pine, all.filter((_, i) => trees[i].conifer));
  instances(scene, crown, PAL.leafA, all.filter((_, i) => !trees[i].conifer && i % 2 === 0));
  instances(scene, crown, PAL.leafB, all.filter((_, i) => !trees[i].conifer && i % 2 === 1));
}

/** A gabled roof over a 1 x 1 footprint, 1 high, ridge along z. */
function roofGeometry(): THREE.BufferGeometry {
  const a = [-0.55, 0, -0.55], b = [0.55, 0, -0.55], c = [0.55, 0, 0.55], d = [-0.55, 0, 0.55];
  const e = [0, 1, -0.55], f = [0, 1, 0.55];
  const tris = [a, e, b, d, c, f, a, d, f, a, f, e, b, e, f, b, f, c];
  return geometry(tris.flat());
}

/** Village and town buildings. The base buildings are drawn one by one elsewhere. */
function addSettlements(scene: THREE.Scene, buildings: Building[]) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0);
  const roof = roofGeometry();
  const spire = new THREE.ConeGeometry(0.72, 1, 4);
  spire.rotateY(Math.PI / 4);
  spire.translate(0, 0.5, 0);

  const walls: Placement[][] = [[], []];
  const roofs: Placement[][] = [[], []];
  const blocks: Placement[][] = [[], []];
  const caps: Placement[] = [];
  const spires: Placement[] = [];
  const towers: Placement[] = [];
  buildings.forEach((b, i) => {
    const at = (y: number, sx: number, sy: number, sz: number): Placement => ({ x: b.x, y, z: b.z, turn: -b.rot, sx, sy, sz });
    const v = i % 2;
    if (b.kind === 'house') {
      walls[v].push(at(0, b.w, b.h * 0.62, b.l));
      roofs[Math.floor(i / 2) % 2].push(at(b.h * 0.62, b.w, b.h * 0.38, b.l));
    } else if (b.kind === 'block') {
      blocks[v].push(at(0, b.w, b.h, b.l));
      caps.push(at(b.h, b.w * 1.03, 0.9, b.l * 1.03));
    } else if (b.kind === 'church') {
      towers.push(at(0, b.w * 0.8, b.h * 0.68, b.l * 0.8));
      spires.push(at(b.h * 0.68, b.w * 0.8, b.h * 0.32, b.l * 0.8));
    }
  });
  instances(scene, box, PAL.building, walls[0]);
  instances(scene, box, PAL.wallWhite, walls[1]);
  instances(scene, roof, PAL.roofRed, roofs[0]);
  instances(scene, roof, PAL.roof, roofs[1]);
  instances(scene, box, PAL.grey, blocks[0]);
  instances(scene, box, PAL.building, blocks[1]);
  instances(scene, box, PAL.darkGrey, caps);
  instances(scene, box, PAL.wallWhite, towers);
  instances(scene, spire, PAL.roofRed, spires);
}

/** Lattice pylons drawn as solid posts with a cross arm, and three sagging wires. */
function addPowerLines(scene: THREE.Scene, lines: Pylon[][]) {
  const mast = new THREE.CylinderGeometry(0.5, 2.2, PYLON_HEIGHT, 4, 1, true);
  mast.translate(0, PYLON_HEIGHT / 2, 0);
  const arm = new THREE.BoxGeometry(14, 0.8, 0.8);

  const all = lines.flat();
  // the pylon faces along the line, so its local x runs across it
  const place = (p: Pylon, y: number): Placement => ({ x: p.x, y, z: p.z, turn: -p.dir, sx: 1, sy: 1, sz: 1 });
  instances(scene, mast, PAL.pylon, all.map((p) => place(p, p.y)));
  instances(scene, arm, PAL.pylon, all.map((p) => place(p, p.y + PYLON_HEIGHT - 2)));

  const pos: number[] = [];
  const STEPS = 6;
  for (const line of lines) {
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1];
      for (const off of [-6.5, 0, 6.5]) {
        const point = (t: number) => {
          const ox = Math.cos(a.dir) * off, oz = Math.sin(a.dir) * off;
          const top = off === 0 ? PYLON_HEIGHT : PYLON_HEIGHT - 2;
          const sag = off === 0 ? 2.5 : 3.5;
          return [a.x + (b.x - a.x) * t + ox, a.y + (b.y - a.y) * t + top - sag * 4 * t * (1 - t), a.z + (b.z - a.z) * t + oz];
        };
        for (let s = 0; s < STEPS; s++) pos.push(...point(s / STEPS), ...point((s + 1) / STEPS));
      }
    }
  }
  const wires = new THREE.LineSegments(geometry(pos), new THREE.LineBasicMaterial({ color: PAL.wire }));
  wires.frustumCulled = false;
  scene.add(wires);
}

/** Darker and lighter facets lying on the hill faces, so the slopes slide past visibly. */
function addHillPatches(scene: THREE.Scene, world: World) {
  const pos: number[][] = [[], []];
  let n = 0;
  // low-discrepancy numbers: even scatter without another random stream
  const next = () => (++n * 0.6180339887) % 1;
  for (const h of world.hills) {
    const count = h.verts.length;
    for (let i = 0; i < count; i++) {
      const [x1, z1] = h.verts[i];
      const [x2, z2] = h.verts[(i + 1) % count];
      /** A point on this face: t from the peak down to the base, s across. */
      const on = (t: number, s: number) => {
        const bx = x1 + (x2 - x1) * s, bz = z1 + (z2 - z1) * s;
        return [h.cx + (bx - h.cx) * t, h.h * (1 - t) + 0.35, h.cz + (bz - h.cz) * t];
      };
      for (let k = 0; k < 5; k++) {
        const t = 0.2 + k * 0.15 + next() * 0.07;
        const s = 0.08 + next() * 0.68;
        const w = 0.08 + next() * 0.16;
        pos[(n + k) % 2].push(...on(t, s), ...on(t + 0.09, s - 0.04), ...on(t + 0.06, s + w));
      }
    }
  }
  [PAL.hillDark, PAL.hillGreen].forEach((colour, i) => {
    const m = lambert(colour);
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
    scene.add(new THREE.Mesh(geometry(pos[i]), m));
  });
}

export function addSceneryMeshes(scene: THREE.Scene, world: World) {
  const s = world.scenery;
  addPatches(scene, s.tufts, [PAL.grassDark, PAL.grassLight], -95);
  addPatches(scene, s.parcels, [PAL.wheat, PAL.ploughed, PAL.rape, PAL.fieldA, PAL.fieldB], -88);
  addPatches(scene, s.rows, [PAL.furrowDark, PAL.furrowLight], -86);
  addHillPatches(scene, world);
  addTrees(scene, s.trees);
  addSettlements(scene, world.buildings);
  addPowerLines(scene, s.lines);
}
