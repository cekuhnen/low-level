// Small 3D vector helpers on plain tuples, for the simulation.

export type Vec3 = [number, number, number];

export const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: Vec3): Vec3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];

/** Turn unit vector `dir` towards unit vector `want` by at most `max` radians. */
export function turnToward(dir: Vec3, want: Vec3, max: number): Vec3 {
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(dir, want))));
  if (angle <= max) return want;
  return norm(add(dir, sub(want, dir), max / angle));
}

/** Fraction along the segment p0 -> p1 at which it enters the sphere, or -1. */
export function segmentSphere(p0: Vec3, p1: Vec3, c: Vec3, r: number): number {
  const d = sub(p1, p0);
  const f = sub(p0, c);
  const a = dot(d, d);
  const b = 2 * dot(f, d);
  const cc = dot(f, f) - r * r;
  const disc = b * b - 4 * a * cc;
  if (disc < 0 || a === 0) return -1;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t >= 0 && t <= 1) return t;
  if (cc < 0) return 0; // starts inside
  return -1;
}
