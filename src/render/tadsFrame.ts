// How tight the target camera zooms: the target's model, as seen from the cockpit, fills most of
// the screen, as in 1989.

import * as THREE from 'three';

/** How much of the target camera's width and height the target's model may fill. */
export const TADS_FILL_W = 0.9;
export const TADS_FILL_H = 0.75;

const corner = new THREE.Vector3();
const mat = new THREE.Matrix4();

/** A model's box in its own axes (nose along -z), worked out once and kept on the model. */
function localBox(obj: THREE.Object3D): THREE.Box3 {
  if (obj.userData.localBox) return obj.userData.localBox as THREE.Box3;
  const box = new THREE.Box3();
  obj.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert();
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    // a gun's muzzle flash comes and goes: the frame is the vehicle's
    if (!m.isMesh || !m.visible || m.parent?.userData.flash) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    box.union(m.geometry.boundingBox!.clone().applyMatrix4(mat.multiplyMatrices(inv, m.matrixWorld)));
  });
  obj.userData.localBox = box;
  return box;
}

/**
 * Aim `cam` (already at the cockpit) at the middle of `obj` and return the tangent of the half
 * vertical field of view that makes the model fill TADS_FILL_W of the width or TADS_FILL_H of
 * the height, whichever comes first; 0 when the camera is inside or right next to the model.
 */
export function frameModel(cam: THREE.PerspectiveCamera, obj: THREE.Object3D, aspect: number): number {
  const box = localBox(obj);
  obj.updateMatrixWorld();
  box.getCenter(corner).applyMatrix4(obj.matrixWorld);
  cam.up.set(0, 1, 0);
  cam.lookAt(corner);
  cam.updateMatrixWorld();
  mat.multiplyMatrices(cam.matrixWorldInverse, obj.matrixWorld);
  let tx = 0, ty = 0;
  for (let k = 0; k < 8; k++) {
    corner.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).applyMatrix4(mat);
    if (corner.z > -1) return 0;
    tx = Math.max(tx, Math.abs(corner.x / corner.z));
    ty = Math.max(ty, Math.abs(corner.y / corner.z));
  }
  return Math.max(ty / TADS_FILL_H, tx / (TADS_FILL_W * aspect));
}
