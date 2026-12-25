import * as THREE from 'three';
import { MONUMENT_TOP } from '../lib/timeline';
export * from '../lib/timeline';

/**
 * A camera shot. `subject` is what the shot is about; `shift` slides the subject across the
 * frame (metres along the camera's right axis, negative = subject appears on the right) so DOM
 * text panels and the avatar never overlap.
 */
export interface Shot {
  pos: [number, number, number];
  subject: [number, number, number];
  shift?: number;
  fov: number;
  /** avatar yaw (rad) — turns the character toward the camera */
  yaw?: number;
}

const top = MONUMENT_TOP; // feet of the avatar once on the monument
const head = top + 1.62;

/**
 * Intro portal: a ring of radius PORTAL_R, PORTAL_BACK metres behind the avatar on the camera's
 * line of sight, sized to fill PORTAL_FILL of the smaller screen dimension (the camera distance
 * is fitted to the aspect ratio, so the circle and the full body fit on any screen).
 */
export const PORTAL_R = 1.3;
export const PORTAL_BACK = 0.6;
export const PORTAL_FILL = 0.84;
/** centre of the body: the portal and the screen are centred on it */
export const PORTAL_CENTER: [number, number, number] = [0, 0.92, 0];

/** Shot before the visitor clicks: the avatar alone inside the portal, letters still underground.
 *  Only the direction of `pos` matters here; the distance is fitted by the camera rig. */
export const INTRO_DESKTOP: Shot = { pos: [0, 1.25, 5.4], subject: PORTAL_CENTER, fov: 30, yaw: 0 };
export const INTRO_PORTRAIT: Shot = { pos: [0, 1.25, 5.4], subject: PORTAL_CENTER, fov: 38, yaw: 0 };

/** One shot per scroll section, in SECTIONS order. */
export const SHOTS_DESKTOP: Shot[] = [
  // identity — three-quarter monument shot: the name recedes into the dark, avatar on "MED"
  { pos: [8.6, 3.5, 15.2], subject: [-0.6, 2.3, 0], fov: 36, yaw: 0.28 },
  // about — close, three-quarter from his left, avatar on the right of frame
  { pos: [3.4, head + 0.2, 4.1], subject: [0, head - 0.35, 0.4], shift: -1.05, fov: 32, yaw: 0.45 },
  // skills — high orbit, the skill ring reads as an ellipse around him
  { pos: [-6.2, top + 6.2, 6.8], subject: [0, top + 0.9, 0.4], shift: 3.4, fov: 40, yaw: -0.25 },
  // projects — low tracking shot along "SIDINA", letters as architecture
  { pos: [9.5, 1.15, 7.2], subject: [3.2, top + 0.6, 0.4], shift: -2.6, fov: 36, yaw: 0.75 },
  // contact — crane up and back, the monument becomes a signature; avatar in the upper third
  { pos: [0, 9.5, 15.5], subject: [0, top - 3.2, 0], fov: 34, yaw: 0 },
];

export const SHOTS_PORTRAIT: Shot[] = [
  // identity (portrait): aimed low so the avatar and the monument sit in the top third, the
  // identity text fills the rest of the first screen without covering him
  { pos: [-5.5, 3.4, 13.5], subject: [1.4, -1.2, 0], fov: 48, yaw: -0.15 },
  // about: aim below the feet so the avatar sits in the upper half, above the text panel
  { pos: [2.4, head + 1.2, 5.8], subject: [0, head - 1.75, 0.4], fov: 44, yaw: 0.35 },
  { pos: [-4.8, top + 6.5, 6.4], subject: [0, top + 0.7, 0.4], fov: 52, yaw: -0.25 },
  // projects (portrait): closer, so the avatar stays readable between and behind the cards
  { pos: [3.6, top + 1.7, 4.9], subject: [0.15, top + 0.75, 0.2], fov: 50, yaw: 0.6 },
  { pos: [0, 11.5, 17.5], subject: [0, top - 3.6, 0], fov: 44, yaw: 0 },
];

const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Resolve a shot into camera position + look-at target. */
export function resolveShot(s: Shot, pos: THREE.Vector3, target: THREE.Vector3) {
  pos.set(...s.pos);
  target.set(...s.subject);
  if (s.shift) {
    _f.subVectors(target, pos).normalize();
    _r.crossVectors(_f, UP).normalize();
    target.addScaledVector(_r, s.shift); // target left of subject => subject drawn on the right
  }
}

