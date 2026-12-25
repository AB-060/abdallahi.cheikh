import { Environment, Grid, Lightformer } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { motion } from '../lib/store';
import { prefersReducedMotion } from '../lib/device';
import { MONUMENT_TOP, bell, easeInOutCubic } from './keyframes';

/** Ground disc that fades into the black, plus a faint architectural grid. */
export function Ground() {
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.82, metalness: 0.05 });
    // radial fade to pure black at the edge of the disc (keeps the horizon invisible)
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos2;')
        .replace(
          '#include <dithering_fragment>',
          '#include <dithering_fragment>\nfloat d = length(vWorldPos2.xz);\ngl_FragColor.rgb *= 1.0 - smoothstep(9.0, 26.0, d);',
        );
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos2;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldPos2 = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    };
    return m;
  }, []);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow material={mat}>
        <circleGeometry args={[30, 96]} />
      </mesh>
      <Grid
        position={[0, 0.002, 0]}
        args={[60, 60]}
        cellSize={0.5}
        cellThickness={0.5}
        cellColor="#2a2a2a"
        sectionSize={4}
        sectionThickness={0.9}
        sectionColor="#3a3a3a"
        fadeDistance={24}
        fadeStrength={1.6}
        infiniteGrid
      />
    </group>
  );
}

/**
 * Studio lighting. One shadow-casting key spot, two cool rims, a fill.
 * Intensities follow the journey (enter transition + current section).
 */
export function Lights({ shadowMap = 2048 }: { shadowMap?: number }) {
  const key = useRef<THREE.SpotLight>(null!);
  const rimL = useRef<THREE.SpotLight>(null!);
  const rimR = useRef<THREE.SpotLight>(null!);
  const fill = useRef<THREE.PointLight>(null!);
  const top = useRef<THREE.SpotLight>(null!);
  const face = useRef<THREE.SpotLight>(null!);
  const keyTarget = useMemo(() => new THREE.Object3D(), []);
  const faceTarget = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    const e = easeInOutCubic(motion.enter);
    const p = motion.smooth;
    keyTarget.position.set(0, MONUMENT_TOP * e + 0.9, 0);
    faceTarget.position.set(0, MONUMENT_TOP * e + 1.62, 0.05);
    face.current.position.set(1.2, MONUMENT_TOP * e + 2.3, 4.5);
    // soft frontal fill on the face: keeps him recognisable in every shot
    face.current.intensity = 16 + 10 * bell(p, 1, 1);
    // key: on from the start, a touch brighter in the about close-up, softer in contact
    key.current.intensity = 260 * (0.9 + 0.25 * bell(p, 1, 1) - 0.25 * bell(p, 4, 1));
    // rims switch on with the monument
    const rim = 0.25 + 0.75 * e;
    rimL.current.intensity = 190 * rim * (1 + 0.5 * bell(p, 3, 1));
    rimR.current.intensity = 150 * rim;
    // top light: a single spot from above in the final scene
    top.current.intensity = 40 + 260 * bell(p, 4, 1) * e;
    fill.current.intensity = 6 + 6 * bell(p, 2, 1);
  });

  return (
    <>
      <hemisphereLight args={['#bfbfbf', '#050505', 0.18]} />
      <primitive object={keyTarget} />
      <spotLight
        ref={key}
        position={[-4.5, 9.5, 7]}
        angle={0.42}
        penumbra={0.85}
        decay={2}
        distance={40}
        color="#fffaf4"
        target={keyTarget}
        castShadow
        shadow-mapSize={[shadowMap, shadowMap]}
        shadow-bias={-0.00015}
        shadow-normalBias={0.03}
        shadow-radius={5}
        shadow-camera-near={4}
        shadow-camera-far={30}
      />
      <spotLight ref={rimL} position={[-5, 6.5, -6.5]} angle={0.55} penumbra={0.9} decay={2} distance={35} color="#e6eeff" target={keyTarget} />
      <spotLight ref={rimR} position={[5.5, 5.5, -6]} angle={0.55} penumbra={0.9} decay={2} distance={35} color="#e6eeff" target={keyTarget} />
      <spotLight ref={top} position={[0, 12, 0.5]} angle={0.28} penumbra={0.7} decay={2} distance={30} color="#ffffff" target={keyTarget} />
      <pointLight ref={fill} position={[4, 2.5, 6]} decay={2} distance={25} color="#dfe6ff" />
      <primitive object={faceTarget} />
      <spotLight ref={face} angle={0.16} penumbra={1} decay={2} distance={12} color="#fff8f0" target={faceTarget} />
    </>
  );
}

/** Procedural studio environment for reflections only (rendered once, no HDR download). */
export function StudioEnvironment() {
  return (
    <Environment resolution={128} frames={1} environmentIntensity={0.35}>
      <Lightformer form="rect" intensity={2} position={[-5, 5, 5]} scale={[6, 3, 1]} target={[0, 2, 0]} />
      <Lightformer form="rect" intensity={1.2} position={[6, 3, -4]} scale={[3, 6, 1]} target={[0, 2, 0]} />
      <Lightformer form="ring" intensity={0.8} position={[0, 9, 0]} scale={3} target={[0, 0, 0]} />
    </Environment>
  );
}

/** Fake volumetric beam from the top light down onto the avatar. */
export function LightBeam() {
  const mesh = useRef<THREE.Mesh>(null!);
  const mat = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 256;
    const g = c.getContext('2d')!;
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, 'rgba(255,255,255,0.9)');
    grd.addColorStop(0.6, 'rgba(255,255,255,0.25)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 4, 256);
    const tex = new THREE.CanvasTexture(c);
    return new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
  }, []);
  useFrame(({ clock }) => {
    const e = easeInOutCubic(motion.enter);
    const p = motion.smooth;
    mat.opacity = (0.035 + 0.05 * bell(p, 4, 1.2)) * (0.4 + 0.6 * e) * (0.92 + 0.08 * Math.sin(clock.elapsedTime * 0.7));
    mesh.current.position.y = MONUMENT_TOP * e + 5;
  });
  return (
    <mesh ref={mesh} material={mat} position={[0, 5, 0.3]} renderOrder={5}>
      <cylinderGeometry args={[0.15, 1.7, 10, 48, 1, true]} />
    </mesh>
  );
}

/** Slow floating dust motes catching the light. */
export function Dust({ count = 600 }: { count?: number }) {
  const points = useRef<THREE.Points>(null!);
  const reduced = useMemo(prefersReducedMotion, []);
  const { geo, speeds } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const sp = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 22;
      pos[i * 3 + 1] = Math.random() * 9;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 14;
      sp[i] = 0.03 + Math.random() * 0.08;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { geo: g, speeds: sp };
  }, [count]);
  const mat = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 32, 32);
    return new THREE.PointsMaterial({
      size: 0.035, map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.45,
      depthWrite: false, color: '#d0d0d0', sizeAttenuation: true, blending: THREE.AdditiveBlending,
    });
  }, []);
  useFrame(({ clock }, dt) => {
    if (reduced) return;
    const a = geo.attributes.position as THREE.BufferAttribute;
    const arr = a.array as Float32Array;
    const t = clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] += speeds[i] * dt;
      arr[i * 3] += Math.sin(t * 0.2 + i) * 0.002;
      if (arr[i * 3 + 1] > 9) arr[i * 3 + 1] = 0;
    }
    a.needsUpdate = true;
    points.current.rotation.y = motion.smooth * 0.15;
  });
  return <points ref={points} geometry={geo} material={mat} />;
}
