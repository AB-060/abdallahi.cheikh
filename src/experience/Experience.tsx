import { Canvas, useThree } from '@react-three/fiber';
import { AdaptiveDpr, PerformanceMonitor } from '@react-three/drei';
import { Suspense, useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { setUi } from '../lib/store';
import { qualityTier } from '../lib/device';
import { Avatar } from './Avatar';
import { NameMonument } from './NameMonument';
import { SkillsRing } from './SkillsRing';
import { CameraRig } from './CameraRig';
import { Dust, Ground, LightBeam, Lights, StudioEnvironment } from './Stage';
import { BinaryField } from './BinaryField';
import { Portal } from './Portal';

/**
 * Mirrors three's loading manager into the UI store. Updates are deferred to a macrotask:
 * loaders start during React render (Suspense), and the store must not update mid-render.
 */
function installLoadReporter() {
  const m = THREE.DefaultLoadingManager;
  m.onProgress = (_url, loaded, total) => {
    setTimeout(() => setUi({ loadProgress: Math.min(99, (loaded / Math.max(1, total)) * 100) }), 0);
  };
  m.onError = (url) => {
    setTimeout(() => setUi({ error: `Could not load ${url}` }), 0);
  };
}
installLoadReporter();

function Ready() {
  // mounted only once every suspended asset inside <Suspense> resolved
  useEffect(() => {
    setUi({ loaded: true, loadProgress: 100 });
  }, []);
  return null;
}

/** Stop rendering while the tab is hidden; resume when it comes back. */
function VisibilityPause() {
  const setFrameloop = useThree((s) => s.setFrameloop);
  useEffect(() => {
    const on = () => setFrameloop(document.hidden ? 'never' : 'always');
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [setFrameloop]);
  return null;
}

/**
 * Development-only probe used by tools/e2e.mjs to verify the architecture: one scene, one
 * renderer, one avatar (one skeleton), one cigarette, and what the renderer holds in memory.
 */
function DevProbe() {
  const { scene, gl, camera } = useThree();
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __exp?: Record<string, unknown> };
    if (!w.__exp) return;
    w.__exp.three = { scene, gl, camera };
    w.__exp.census = () => {
      const skeletonRoots = new Set<string>();
      const named: Record<string, number> = { Cigarette: 0, EmberTip: 0, head: 0, CigaretteSmoke: 0 };
      let skinned = 0;
      scene.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (m.isSkinnedMesh) {
          skinned++;
          // every skinned part of the avatar is bound to the same bone hierarchy
          let root: THREE.Object3D = m.skeleton.bones[0];
          while (root.parent && (root.parent as THREE.Bone).isBone) root = root.parent;
          skeletonRoots.add(root.uuid);
        }
        if (o.name in named) named[o.name]++;
      });
      return {
        sceneId: scene.uuid,
        avatarSkeletons: skeletonRoots.size,
        skinnedMeshes: skinned,
        named,
        canvases: document.querySelectorAll('canvas').length,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
        programs: gl.info.programs?.length ?? 0,
        drawCalls: gl.info.render.calls,
      };
    };
  }, [scene, gl, camera]);
  return null;
}

export default function Experience() {
  const tier = useMemo(qualityTier, []);
  const [dprMax, setDprMax] = useState(tier === 'high' ? 1.75 : 1.35);

  return (
    <Canvas
      className="webgl"
      // the DOM journey sits above the canvas: listen on the page root so 3D hover and click still work
      eventSource={document.getElementById('root') ?? undefined}
      eventPrefix="client"
      shadows={{ type: THREE.PCFShadowMap }}
      dpr={[1, dprMax]}
      camera={{ fov: 30, near: 0.1, far: 120, position: [0, 1.3, 5.4] }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.AgXToneMapping,
        toneMappingExposure: 1.05,
        outputColorSpace: THREE.SRGBColorSpace,
      }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          setUi({ error: 'The 3D context was lost by the browser.' });
        });
      }}
    >
      <color attach="background" args={['#000000']} />
      <fog attach="fog" args={['#000000', 12, 45]} />
      {/* drop the pixel ratio when the frame rate stays low, raise it back when it recovers */}
      <PerformanceMonitor onDecline={() => setDprMax(1)} onIncline={() => setDprMax(tier === 'high' ? 1.75 : 1.35)} />
      <AdaptiveDpr pixelated={false} />
      <VisibilityPause />
      <DevProbe />
      <CameraRig />
      <Lights shadowMap={tier === 'high' ? 2048 : 1024} />
      <Ground />
      <Suspense fallback={null}>
        <StudioEnvironment />
        <Avatar />
        <NameMonument />
        <SkillsRing />
        <Ready />
      </Suspense>
      <LightBeam />
      <Dust count={tier === 'high' ? 450 : 180} />
      {/* one persistent digital environment for every section */}
      <BinaryField count={tier === 'high' ? 3400 : 1500} />
      <Portal />
    </Canvas>
  );
}
