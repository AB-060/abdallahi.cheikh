import { useAnimations, useGLTF } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { motion } from '../lib/store';
import { prefersReducedMotion } from '../lib/device';
import { MONUMENT_TOP, riseAt } from './keyframes';

export const AVATAR_URL = '/models/character.glb';

/** meshes whose alpha-clipped / transparent surfaces must not cast opaque shadows */
const NO_SHADOW = /hair|beard|eyebrow|eyelash|eyes|smoke/i;

/**
 * The approved avatar, used exactly as exported: same meshes, materials and animations.
 * Only runtime flags are set (shadows, culling, render order of the smoke).
 */
export function Avatar({ shadows = true }: { shadows?: boolean }) {
  const group = useRef<THREE.Group>(null!);
  const { scene, animations } = useGLTF(AVATAR_URL);
  const { actions, mixer } = useAnimations(animations, group);
  const reduced = useMemo(prefersReducedMotion, []);
  const head = useMemo(() => scene.getObjectByName('head') as THREE.Bone | undefined, [scene]);
  const ember = useMemo(() => scene.getObjectByName('EmberTip'), [scene]);
  const busy = useRef(false);
  const look = useRef({ x: 0, y: 0 });

  useEffect(() => {
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.frustumCulled = false; // skinned + posed: bounds are the bind pose
      m.castShadow = shadows && !NO_SHADOW.test(m.name);
      m.receiveShadow = shadows && !/smoke/i.test(m.name);
      if (/smoke/i.test(m.name)) {
        const mat = m.material as THREE.MeshStandardMaterial;
        mat.depthWrite = false;
        m.renderOrder = 10;
      }
    });
  }, [scene, shadows]);

  useEffect(() => {
    actions.Idle?.reset().play();
    actions.SmokeDrift?.reset().play();
    const onFinish = (e: { action: THREE.AnimationAction }) => {
      if (e.action === actions.SmokeGesture && actions.Idle) {
        actions.Idle.reset().crossFadeFrom(actions.SmokeGesture, 0.6, false).play();
        busy.current = false;
      }
    };
    mixer.addEventListener('finished', onFinish as never);
    if (import.meta.env.DEV) {
      const w = window as unknown as { __exp?: Record<string, unknown> };
      if (w.__exp) w.__exp.avatar = { mixer, actions, scene };
    }
    return () => mixer.removeEventListener('finished', onFinish as never);
  }, [actions, mixer]);

  /** one drag of the cigarette: hand to the lips, exhale, back to Idle */
  const smoke = () => {
    const g = actions.SmokeGesture, idle = actions.Idle;
    if (!g || !idle || busy.current) return false;
    busy.current = true;
    g.reset();
    g.setLoop(THREE.LoopOnce, 1);
    g.clampWhenFinished = false;
    g.crossFadeFrom(idle, 0.5, false).play();
    return true;
  };

  /** click on the avatar: an extra drag on demand */
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    // clicks on links, buttons or text panels above the canvas are not meant for the avatar
    if ((e.nativeEvent.target as HTMLElement | null)?.closest?.('a, button, [data-reveal]')) return;
    if (motion.enter < 1) return; // in the intro a click means "enter"
    smoke();
  };

  // he smokes on his own: a first drag soon after the page opens, then every 9 to 14 s.
  // Never during the enter transition, where the camera is moving fast.
  const nextDrag = useRef(3.5);
  const elapsed = useRef(0);
  useFrame((_, dt) => {
    elapsed.current += dt;
    if (import.meta.env.DEV && (window as unknown as { __exp?: { noAutoSmoke?: boolean } }).__exp?.noAutoSmoke) return;
    const transitioning = motion.enter > 0 && motion.enter < 1;
    if (elapsed.current < nextDrag.current || transitioning || busy.current) return;
    if (smoke()) nextDrag.current = elapsed.current + 7 + 9 + Math.random() * 5; // 7 s gesture + pause
  });

  // runs after useAnimations' mixer update (same priority, registered later)
  useFrame((_, dt) => {
    const g = group.current;
    g.position.y = MONUMENT_TOP * riseAt(motion.enter, 0);
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, motion.avatarYaw, 2.5, Math.min(dt, 0.05));
    if (head && !reduced) {
      // gentle head follow of the pointer, additive on top of the animation
      look.current.x = THREE.MathUtils.damp(look.current.x, motion.pointer.x, 2, dt);
      look.current.y = THREE.MathUtils.damp(look.current.y, motion.pointer.y, 2, dt);
      head.rotateY(-look.current.x * 0.14);
      head.rotateX(-look.current.y * 0.06);
    }
  });

  return (
    <group ref={group}>
      <primitive
        object={scene}
        onClick={onClick}
        onPointerOver={() => (document.body.style.cursor = motion.enter >= 1 ? 'pointer' : '')}
        onPointerOut={() => (document.body.style.cursor = '')}
      />
      {ember && <EmberGlow target={ember} head={scene.getObjectByName('head') ?? null} />}
    </group>
  );
}

/** Soft glow + tiny warm light following the EmberTip node (the only warm accent in the scene). */
function EmberGlow({ target, head }: { target: THREE.Object3D; head: THREE.Object3D | null }) {
  const sprite = useRef<THREE.Sprite>(null!);
  const light = useRef<THREE.PointLight>(null!);
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,190,140,1)');
    grd.addColorStop(0.25, 'rgba(255,110,40,0.55)');
    grd.addColorStop(1, 'rgba(255,80,20,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const wp = useMemo(() => new THREE.Vector3(), []);
  const hp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    target.getWorldPosition(wp);
    // near the face (the smoking gesture) a point light a few cm away would flood the eyes:
    // fade the glow out as the ember approaches the head
    let near = 1;
    if (head) {
      head.getWorldPosition(hp);
      const d = wp.distanceTo(hp);
      near = THREE.MathUtils.smoothstep(d, 0.16, 0.32);
    }
    const flicker = 0.85 + 0.15 * Math.sin(clock.elapsedTime * 7.3) * Math.sin(clock.elapsedTime * 3.1);
    const parent = sprite.current.parent!;
    parent.worldToLocal(wp);
    sprite.current.position.copy(wp);
    light.current.position.copy(wp);
    sprite.current.scale.setScalar(0.05 * flicker * (0.35 + 0.65 * near));
    light.current.intensity = 0.05 * flicker * near;
  });
  return (
    <>
      <sprite ref={sprite}>
        <spriteMaterial map={tex} blending={THREE.AdditiveBlending} depthWrite={false} transparent />
      </sprite>
      <pointLight ref={light} color="#ff8a3c" distance={0.45} decay={2} />
    </>
  );
}

useGLTF.preload(AVATAR_URL);
