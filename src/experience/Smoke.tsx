import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

/**
 * Continuous cigarette smoke: one pool of soft particles simulated in world space.
 *
 * - A thin stream is emitted every frame from the real position of the cigarette tip
 *   (the `EmberTip` node, child of the right hand), so it follows the hand everywhere:
 *   relaxed, raised to the lips, lowered again, and while the avatar moves between sections.
 * - Particles live in the scene root, not under the avatar: once emitted they drift on their own
 *   (buoyancy, turbulence, drag), so a moving avatar leaves a natural trail.
 * - While the hand is at the lips the ember burns brighter (inhale); when the hand comes down the
 *   avatar exhales a soft puff from the mouth.
 * - The pool is created once and never reset (sections, scrolling, camera moves, animation blends).
 */
export const smokeState = { alive: 0, emitted: 0, inhale: 0, exhaling: false };

const vertex = /* glsl */ `
uniform float uPx;
attribute float aSize;
attribute float aAlpha;
attribute float aSeed;
attribute float aAge;
varying float vAlpha;
varying float vSeed;
varying float vAge;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uPx / max(-mv.z, 0.05);
  vAlpha = aAlpha;
  vSeed = aSeed;
  vAge = aAge;
}`;

const fragment = /* glsl */ `
varying float vAlpha;
varying float vSeed;
varying float vAge;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  // wobbling, uneven edge so the puffs read as smoke rather than discs
  float ang = atan(c.y, c.x);
  float wob = 0.10 * sin(ang * 3.0 + vSeed * 20.0 + vAge * 2.5) + 0.06 * sin(ang * 5.0 - vSeed * 13.0 - vAge * 1.7);
  float r = length(c) * 2.0 + wob;
  float m = 1.0 - smoothstep(0.15, 1.0, r);
  float a = m * m * vAlpha;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vec3(0.80, 0.81, 0.83), a);
}`;

interface Props {
  ember: THREE.Object3D;
  head: THREE.Object3D | null;
  /** the avatar's actions map (filled lazily by drei's useAnimations, so read it every frame) */
  actions: { [name: string]: THREE.AnimationAction | null | undefined };
  count?: number;
}

export function Smoke({ ember, head, actions, count = 220 }: Props) {
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const gl = useThree((s) => s.gl);

  const sim = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const age = new Float32Array(count).fill(1e9);
    const life = new Float32Array(count).fill(1);
    const size0 = new Float32Array(count);
    const grow = new Float32Array(count);
    const peak = new Float32Array(count);
    const seed = new Float32Array(count);
    const aSize = new Float32Array(count);
    const aAlpha = new Float32Array(count);
    const aAge = new Float32Array(count);
    for (let i = 0; i < count; i++) seed[i] = Math.random();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(aAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAge', new THREE.BufferAttribute(aAge, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    const mat = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      uniforms: { uPx: { value: 500 } },
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 6;
    points.name = 'CigaretteSmoke';
    return { geo, mat, points, pos, vel, age, life, size0, grow, peak, seed, aSize, aAlpha, aAge, next: 0, acc: 0, puffAcc: 0 };
  }, [count]);

  useEffect(() => {
    if (import.meta.env.DEV) {
      const w = window as unknown as { __exp?: Record<string, unknown> };
      if (w.__exp) w.__exp.smoke = { points: sim.points, state: smokeState };
    }
    return () => {
      sim.geo.dispose();
      sim.mat.dispose();
    };
  }, [sim]);

  const tip = useMemo(() => new THREE.Vector3(), []);
  const prevTip = useMemo(() => new THREE.Vector3(), []);
  const mouth = useMemo(() => new THREE.Vector3(), []);
  const fwd = useMemo(() => new THREE.Vector3(), []);
  const hp = useMemo(() => new THREE.Vector3(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const phase = useMemo(() => ({ wasAtLips: false, exhale: 0, started: false }), []);

  const emit = (p: THREE.Vector3, v: THREE.Vector3Like, life: number, s0: number, grow: number, peak: number) => {
    const i = sim.next;
    sim.next = (sim.next + 1) % count;
    sim.pos.set([p.x, p.y, p.z], i * 3);
    sim.vel.set([v.x, v.y, v.z], i * 3);
    sim.age[i] = 0;
    sim.life[i] = life;
    sim.size0[i] = s0;
    sim.grow[i] = grow;
    sim.peak[i] = peak;
    smokeState.emitted++;
  };

  useFrame(({ clock }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05); // a hidden tab must not produce one huge step
    const t = clock.elapsedTime;
    ember.getWorldPosition(tip);
    if (!phase.started) {
      prevTip.copy(tip);
      phase.started = true;
    }

    // inhale / exhale from the real hand position: ember close to the head = cigarette at the lips
    let atLips = false;
    if (head) {
      head.getWorldPosition(hp);
      atLips = !!actions.SmokeGesture?.isRunning() && tip.distanceTo(hp) < 0.2;
      head.getWorldQuaternion(q);
      fwd.set(0, 0, 1).applyQuaternion(q);
      // mouth: in front of the head bone, where the filter touches the lips (measured on the model)
      mouth.set(-0.015, -0.005, 0.1).applyQuaternion(q).add(hp);
    }
    if (phase.wasAtLips && !atLips) phase.exhale = 1.5; // hand leaves the lips: breathe out
    phase.wasAtLips = atLips;
    smokeState.inhale = THREE.MathUtils.damp(smokeState.inhale, atLips ? 1 : 0, 5, dt);

    // continuous thin stream from the tip (a little denser while he draws on it)
    const tipVel = { x: (tip.x - prevTip.x) / Math.max(dt, 1e-3) * 0.15, y: 0, z: (tip.z - prevTip.z) / Math.max(dt, 1e-3) * 0.15 };
    prevTip.copy(tip);
    // emission counts real time (up to 0.25 s), so a slow frame does not thin out the stream
    const dtEmit = Math.min(dtRaw, 0.25);
    sim.acc += dtEmit * (atLips ? 30 : 22);
    while (sim.acc >= 1) {
      sim.acc -= 1;
      emit(
        tip,
        { x: tipVel.x + (Math.random() - 0.5) * 0.01, y: 0.05 + Math.random() * 0.03, z: tipVel.z + (Math.random() - 0.5) * 0.01 },
        3.2 + Math.random() * 1.6,
        0.012 + Math.random() * 0.01,
        0.045 + Math.random() * 0.03,
        0.2 + Math.random() * 0.08,
      );
    }
    // exhale: a soft puff pushed forward from the mouth, then rising
    smokeState.exhaling = phase.exhale > 0;
    if (phase.exhale > 0 && head) {
      phase.exhale -= dt;
      const strength = Math.min(1, phase.exhale / 0.6);
      sim.puffAcc += dtEmit * 46 * strength;
      while (sim.puffAcc >= 1) {
        sim.puffAcc -= 1;
        const sp = 0.22 + Math.random() * 0.16;
        emit(
          mouth,
          {
            x: fwd.x * sp + (Math.random() - 0.5) * 0.06,
            y: fwd.y * sp - 0.03 + (Math.random() - 0.5) * 0.04,
            z: fwd.z * sp + (Math.random() - 0.5) * 0.06,
          },
          2.6 + Math.random() * 1.4,
          0.03 + Math.random() * 0.02,
          0.12 + Math.random() * 0.06,
          0.17 + Math.random() * 0.07,
        );
      }
    }

    // integrate
    let alive = 0;
    for (let i = 0; i < count; i++) {
      const a = (sim.age[i] += dt);
      const L = sim.life[i];
      if (a >= L) {
        sim.aAlpha[i] = 0;
        continue;
      }
      alive++;
      const k = i * 3;
      const s = sim.seed[i];
      const y = sim.pos[k + 1];
      // buoyancy, slow swirling turbulence that grows with age, drag
      sim.vel[k + 1] += (0.075 - sim.vel[k + 1] * 0.35) * dt;
      const turb = 0.05 + a * 0.05;
      sim.vel[k] += Math.sin(t * 1.1 + s * 31.0 + y * 4.0) * turb * dt;
      sim.vel[k + 2] += Math.cos(t * 0.9 + s * 17.0 + y * 3.3) * turb * dt;
      const drag = Math.exp(-0.9 * dt);
      sim.vel[k] *= drag;
      sim.vel[k + 2] *= drag;
      sim.pos[k] += sim.vel[k] * dt;
      sim.pos[k + 1] += sim.vel[k + 1] * dt;
      sim.pos[k + 2] += sim.vel[k + 2] * dt;
      const n = a / L;
      sim.aAge[i] = a;
      sim.aSize[i] = sim.size0[i] + sim.grow[i] * a;
      sim.aAlpha[i] = sim.peak[i] * THREE.MathUtils.smoothstep(n, 0, 0.08) * Math.pow(1 - n, 1.7);
    }
    smokeState.alive = alive;
    const g = sim.geo;
    (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.aAge as THREE.BufferAttribute).needsUpdate = true;
    // world size → pixels: half the drawing-buffer height over tan(fov/2)
    sim.mat.uniforms.uPx.value = (size.height * gl.getPixelRatio() * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  });

  // live in the scene root: world-space particles must not inherit the avatar's transform
  return createPortal(<primitive object={sim.points} />, scene);
}
