import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { motion } from '../lib/store';
import { profile } from '../content/profile';
import { prefersReducedMotion } from '../lib/device';
import { FONT_URL } from './NameMonument';
import { MONUMENT_TOP, bell } from './keyframes';

const RADIUS = 3.3;

/** The skill words orbit the avatar in the Skills scene. Visible only around that section. */
export function SkillsRing() {
  const font = useLoader(FontLoader, FONT_URL);
  const group = useRef<THREE.Group>(null!);
  const reduced = useMemo(prefersReducedMotion, []);
  const [hover, setHover] = useState(-1);
  const camera = useThree((st) => st.camera);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const wp = useMemo(() => new THREE.Vector3(), []);

  const words = useMemo(
    () =>
      profile.skillRing.map((w) => {
        const g = new TextGeometry(w, { font, size: 0.34, depth: 0.05, curveSegments: 5, bevelEnabled: false });
        g.center();
        return g;
      }),
    [font],
  );
  const mats = useMemo(
    () => profile.skillRing.map(() => new THREE.MeshStandardMaterial({ color: '#bdbdbd', roughness: 0.4, transparent: true, opacity: 0, emissive: '#ffffff', emissiveIntensity: 0 })),
    [],
  );
  useEffect(() => () => {
    words.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }, [words, mats]);

  useFrame(({ clock }, dt) => {
    const p = motion.smooth;
    const vis = bell(p, 2, 0.95) * Math.min(1, motion.enter);
    group.current.visible = vis > 0.002;
    if (!group.current.visible) return;
    const spin = reduced ? 0 : clock.elapsedTime * 0.04;
    group.current.rotation.y = (p - 2) * 1.1 + spin;
    group.current.position.y = MONUMENT_TOP + 0.4 + (1 - vis) * -0.6;
    // every word turns to face the camera (never mirrored), staying on its orbit
    meshes.current.forEach((m) => {
      if (!m) return;
      m.getWorldPosition(wp);
      m.rotation.y = Math.atan2(camera.position.x - wp.x, camera.position.z - wp.z) - group.current.rotation.y;
    });
    const active = hover >= 0 ? hover : motion.hoverSkill;
    mats.forEach((m, i) => {
      const on = i === active ? 1 : 0;
      m.opacity = vis * (active >= 0 && !on ? 0.45 : 1);
      m.emissiveIntensity = THREE.MathUtils.damp(m.emissiveIntensity, on * 0.55, 6, dt);
      m.color.set(on ? '#ffffff' : '#bdbdbd');
    });
  });

  return (
    <group ref={group}>
      {words.map((g, i) => {
        const a = (i / words.length) * Math.PI * 2;
        const y = (i % 2 ? 0.55 : -0.25) + (i % 3) * 0.28;
        return (
          <mesh
            key={i}
            ref={(m) => {
              meshes.current[i] = m;
            }}
            geometry={g}
            material={mats[i]}
            position={[Math.sin(a) * RADIUS, y, Math.cos(a) * RADIUS]}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHover(i);
            }}
            onPointerOut={() => setHover(-1)}
          />
        );
      })}
    </group>
  );
}
