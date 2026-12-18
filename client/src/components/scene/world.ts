import * as THREE from "three";

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (x: number, a: number, b: number) => THREE.MathUtils.smoothstep(x, a, b);

/** Seeded RNG so the valley looks the same on every load. */
export function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ground height: flat along the path (x ~ 0), rising into hills on both sides. */
export function heightAt(x: number, z: number) {
  const d = Math.abs(x);
  const valley = smooth(d, 3, 24);
  const n = Math.sin(x * 0.18) * Math.cos(z * 0.14) * 2.2 + Math.sin(x * 0.07 + z * 0.05) * 3.2 + Math.sin(z * 0.31 + x * 0.22) * 0.6;
  return Math.max(0, valley * (7 + n));
}

/** Time of day by scroll: 0 night, ~.3 dawn, ~.55 day, ~.82 dusk, 1 night. */
const KEYS: [number, string][] = [
  [0, "#0d1a2e"], [0.3, "#d9966b"], [0.55, "#93bcc9"], [0.82, "#c4764f"], [1, "#1a1730"],
];
export function skyColor(p: number, out: THREE.Color) {
  for (let i = 0; i < KEYS.length - 1; i++) {
    const [a, ca] = KEYS[i], [b, cb] = KEYS[i + 1];
    if (p <= b) return out.set(ca).lerp(new THREE.Color(cb), clamp01((p - a) / (b - a)));
  }
  return out.set(KEYS[KEYS.length - 1][1]);
}
export const nightness = (p: number) => 1 - smooth(p, 0.12, 0.3) + smooth(p, 0.74, 0.92);
export const dayness = (p: number) => smooth(p, 0.15, 0.4) * (1 - smooth(p, 0.72, 0.95));

export const COTTAGES = Array.from({ length: 12 }, (_, i) => {
  const r = rng(100 + i);
  const side = i % 2 === 0 ? -1 : 1;
  const x = side * (5.6 + r() * 2.4);
  const z = 4 - i * 5.2;
  return { x, z, y: heightAt(x, z), rot: side * (0.5 + r() * 0.25), hue: r() };
});
