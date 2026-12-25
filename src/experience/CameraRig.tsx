import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { motion } from '../lib/store';
import { prefersReducedMotion, isTouch } from '../lib/device';
import {
  INTRO_DESKTOP, INTRO_PORTRAIT, SHOTS_DESKTOP, SHOTS_PORTRAIT, resolveShot, smoothstep, easeInOutCubic, type Shot,
  PORTAL_R, PORTAL_BACK, PORTAL_FILL,
} from './keyframes';

const tmpP = new THREE.Vector3();
const tmpT = new THREE.Vector3();
const aP = new THREE.Vector3();
const aT = new THREE.Vector3();
const bP = new THREE.Vector3();
const bT = new THREE.Vector3();

/** Interpolate the shot list at a continuous section position. */
export function sampleShots(shots: Shot[], p: number, pos: THREE.Vector3, target: THREE.Vector3) {
  const n = shots.length;
  const c = Math.min(n - 1, Math.max(0, p));
  const i = Math.min(n - 2, Math.floor(c));
  const t = smoothstep(c - i);
  resolveShot(shots[i], aP, aT);
  resolveShot(shots[i + 1], bP, bT);
  pos.lerpVectors(aP, bP, t);
  target.lerpVectors(aT, bT, t);
  // lift the path between shots so the camera arcs over the monument instead of cutting through it
  pos.y += Math.sin(Math.PI * t) * 0.9;
  return {
    fov: THREE.MathUtils.lerp(shots[i].fov, shots[i + 1].fov, t),
    yaw: THREE.MathUtils.lerp(shots[i].yaw ?? 0, shots[i + 1].yaw ?? 0, t),
  };
}

export function useIsPortrait() {
  const size = useThree((s) => s.size);
  return size.width / size.height < 0.85;
}

/** Owns the camera: intro → scroll journey, damping, pointer parallax, dynamic fog. */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const scene = useThree((s) => s.scene);
  const portrait = useIsPortrait();
  const size = useThree((s) => s.size);
  const dir = useMemo(() => new THREE.Vector3(), []);
  const reduced = useMemo(prefersReducedMotion, []);
  const touch = useMemo(isTouch, []);
  const look = useRef(new THREE.Vector3(0, 1, 0));
  const par = useRef({ x: 0, y: 0 });
  const right = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    // damped section position (instant when reduced motion is requested)
    motion.smooth = reduced ? motion.progress : THREE.MathUtils.damp(motion.smooth, motion.progress, 3.2, dt);

    const shots = portrait ? SHOTS_PORTRAIT : SHOTS_DESKTOP;
    const intro = portrait ? INTRO_PORTRAIT : INTRO_DESKTOP;
    const j = sampleShots(shots, motion.smooth, tmpP, tmpT);
    resolveShot(intro, aP, aT);
    // fit the intro distance so the portal ring fills PORTAL_FILL of the smaller screen side
    const tanV = Math.tan(THREE.MathUtils.degToRad(intro.fov / 2));
    const tanMin = tanV * Math.min(1, size.width / size.height);
    const dRing = PORTAL_R / (PORTAL_FILL * tanMin);
    dir.subVectors(aP, aT).normalize();
    aP.copy(aT).addScaledVector(dir, dRing - PORTAL_BACK);

    const e = easeInOutCubic(motion.enter);
    tmpP.lerpVectors(aP, tmpP, e);
    tmpT.lerpVectors(aT, tmpT, e);
    // cinematic sweep during the enter transition: swing around the avatar and crane up
    const sweep = Math.sin(Math.PI * e) * 0.45;
    const cs = Math.cos(sweep), sn = Math.sin(sweep);
    const x = tmpP.x, z = tmpP.z;
    tmpP.x = x * cs + z * sn;
    tmpP.z = -x * sn + z * cs;
    tmpP.y += Math.sin(Math.PI * e) * 2.2;
    const fov = THREE.MathUtils.lerp(intro.fov, j.fov, e);
    motion.avatarYaw = j.yaw * e;

    // subtle pointer parallax (desktop pointers only, never with reduced motion)
    const amt = reduced || touch ? 0 : 1;
    par.current.x = THREE.MathUtils.damp(par.current.x, motion.pointer.x * amt, 2.5, dt);
    par.current.y = THREE.MathUtils.damp(par.current.y, motion.pointer.y * amt, 2.5, dt);
    right.subVectors(tmpT, tmpP).normalize().cross(camera.up).normalize();
    const dist = tmpP.distanceTo(tmpT);
    motion.camDist = dist;
    const k = Math.min(0.045 * dist, 0.5);
    tmpP.addScaledVector(right, par.current.x * k);
    tmpP.y += par.current.y * k * 0.55;

    camera.position.copy(tmpP);
    look.current.copy(tmpT);
    camera.lookAt(look.current);
    if (Math.abs(camera.fov - fov) > 1e-3) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const fog = scene.fog as THREE.Fog | null;
    if (fog) {
      fog.near = dist * 0.9;
      fog.far = dist + 30;
    }
  });
  return null;
}
