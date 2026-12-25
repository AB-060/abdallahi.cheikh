/** Pure constants and easing helpers shared by the DOM and the 3D scene (no three.js import). */

/** Height of the name monument letters (m). The avatar stands on top of them. */
export const MONUMENT_H = 1.7;
/** Top surface of the letters (cap height + 2 × bevel size): where the avatar's feet rest. */
export const MONUMENT_TOP = MONUMENT_H + 0.036;
/** Avatar height (m), from the GLB bounding box. */
export const AVATAR_H = 1.8;

export const SECTIONS = ['identity', 'about', 'skills', 'projects', 'contact'] as const;
export type SectionId = (typeof SECTIONS)[number];

export const smoothstep = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** 0 → 1 → 0 bell around `center` (in section units) with half-width `w`. */
export const bell = (p: number, center: number, w: number) => smoothstep(1 - Math.abs(p - center) / w);

/** Rise (0 → 1) of a monument letter during the enter transition; `delay` in enter units. */
export function riseAt(enter: number, delay: number) {
  const t = Math.min(1, Math.max(0, (enter - 0.16 - delay) / 0.4));
  return 1 - Math.pow(1 - t, 3);
}
