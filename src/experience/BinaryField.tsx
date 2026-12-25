import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { motion } from '../lib/store';
import { prefersReducedMotion } from '../lib/device';
import { portalState } from './Portal';

/**
 * The permanent digital environment: thousands of code fragments (0, 1, 01, </01>, { }, => …)
 * floating in depth around the camera. One instanced mesh, one draw call, one material, created
 * once for the lifetime of the canvas and never rebuilt between sections.
 *
 * - Each fragment has its own size, tone, opacity, drift direction and speed.
 * - World positions wrap inside a box that follows the camera, so the field is endless while
 *   still giving true parallax (fragments are fixed in the world, only the wrap box moves).
 * - Fragments between the camera and the avatar are faded so the character stays readable.
 * - In the intro, fragments inside the portal circle are brighter, outside it they are dimmed.
 */
const TOKENS = ['0', '1', '01', '10', '01>', '</', '</01>', '{ }', '[ ]', '=>', '//', '0x', '&&', '::', '$_', '1010'];
const COLS = 2;
const ROWS = 8;

function buildAtlas() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  const draw = () => {
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const cw = c.width / COLS;
    const ch = c.height / ROWS;
    TOKENS.forEach((t, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      let size = 92;
      g.font = `400 ${size}px "JetBrains Mono", ui-monospace, monospace`;
      const w = g.measureText(t).width;
      if (w > cw * 0.9) size = Math.floor((size * cw * 0.9) / w);
      g.font = `400 ${size}px "JetBrains Mono", ui-monospace, monospace`;
      g.fillText(t, col * cw + cw / 2, row * ch + ch / 2 + 4);
    });
    tex.needsUpdate = true;
  };
  draw();
  // redraw with the real monospace face once it is available
  document.fonts?.load('400 92px "JetBrains Mono"').then(draw).catch(() => {});
  return tex;
}

const vertex = /* glsl */ `
uniform float uTime;
uniform vec3 uBox;
uniform vec3 uBoxCenter;
attribute vec3 aOffset;
attribute vec3 aVel;
attribute float aScale;
attribute float aCell;
attribute float aSeed;
attribute float aAlpha;
varying vec2 vUv;
varying float vAlpha;
varying float vTone;
varying float vDepth;
varying vec2 vNdc;

void main() {
  vec3 p = aOffset + aVel * uTime;
  vec3 rel = mod(p - uBoxCenter + uBox * 0.5, uBox) - uBox * 0.5;
  vec3 world = uBoxCenter + rel;
  // camera-facing quad, 4:1 like the atlas cells
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  world += (right * position.x * 4.0 + up * position.y) * aScale;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mv;
  vDepth = -mv.z;
  vNdc = gl_Position.xy / gl_Position.w;

  // a few fragments slowly flip to another token ("bits changing")
  float cell = aCell;
  if (aSeed > 0.82) cell = mod(aCell + floor(uTime * (0.12 + aSeed * 0.2) + aSeed * 31.0), 16.0);
  vec2 origin = vec2(mod(cell, 2.0) * 0.5, 1.0 - (floor(cell / 2.0) + 1.0) * 0.125);
  vUv = origin + uv * vec2(0.5, 0.125);

  float twinkle = 0.72 + 0.28 * sin(uTime * (0.25 + aSeed * 0.9) + aSeed * 40.0);
  vec3 edge = abs(rel) / (uBox * 0.5);
  float wrapFade = 1.0 - smoothstep(0.78, 1.0, max(max(edge.x, edge.y), edge.z));
  vAlpha = aAlpha * twinkle * wrapFade;
  vTone = 0.5 + 0.48 * fract(aSeed * 7.13);
}
`;

const fragment = /* glsl */ `
uniform sampler2D uAtlas;
uniform float uFogNear;
uniform float uFogFar;
uniform float uGlobal;
uniform float uSubject;
uniform vec2 uPortalC;
uniform float uPortalR;
uniform float uAspect;
uniform float uPortalK;
varying vec2 vUv;
varying float vAlpha;
varying float vTone;
varying float vDepth;
varying vec2 vNdc;

void main() {
  float a = texture2D(uAtlas, vUv).a * vAlpha;
  a *= 1.0 - smoothstep(uFogNear, uFogFar, vDepth);   // distance haze
  a *= smoothstep(0.9, 3.2, vDepth);                   // nothing right against the lens
  // keep the space between the camera and the avatar light: the character comes first
  a *= mix(0.22, 1.0, smoothstep(uSubject - 1.2, uSubject + 0.8, vDepth));
  // intro portal: brighter inside the circle, dim outside
  float d = length((vNdc - uPortalC) * vec2(uAspect, 1.0)) / max(uPortalR, 1e-3);
  a *= mix(1.0, mix(1.45, 0.32, smoothstep(0.96, 1.04, d)), uPortalK);
  a *= uGlobal;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vec3(vTone), a);
}
`;

export function BinaryField({ count = 2200 }: { count?: number }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const reduced = useMemo(prefersReducedMotion, []);
  const mesh = useRef<THREE.Mesh>(null!);

  const { geometry, material } = useMemo(() => {
    const plane = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = plane.index;
    geo.setAttribute('position', plane.getAttribute('position'));
    geo.setAttribute('uv', plane.getAttribute('uv'));
    geo.instanceCount = count;
    const offset = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const scale = new Float32Array(count);
    const cell = new Float32Array(count);
    const seed = new Float32Array(count);
    const alpha = new Float32Array(count);
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    for (let i = 0; i < count; i++) {
      offset.set([rnd(-22, 22), rnd(-6, 18), rnd(-22, 22)], i * 3);
      // drift: most fragments wander horizontally, some rise, a few sink, all slowly
      const kind = Math.random();
      const sp = rnd(0.04, 0.32);
      const ang = rnd(0, Math.PI * 2);
      const vy = kind < 0.3 ? rnd(0.05, 0.22) : kind < 0.38 ? -rnd(0.03, 0.12) : rnd(-0.03, 0.03);
      vel.set([Math.cos(ang) * sp, vy, Math.sin(ang) * sp], i * 3);
      // depth layers by size: many small, some medium, a few large and faint
      const layer = Math.random();
      scale[i] = layer < 0.7 ? rnd(0.07, 0.2) : layer < 0.93 ? rnd(0.22, 0.45) : rnd(0.5, 1.1);
      alpha[i] = layer < 0.7 ? rnd(0.3, 0.85) : layer < 0.93 ? rnd(0.2, 0.5) : rnd(0.07, 0.18);
      // 0 and 1 dominate, longer tokens are rarer
      const t = Math.random();
      cell[i] = t < 0.34 ? 0 : t < 0.66 ? 1 : 2 + Math.floor(Math.random() * (TOKENS.length - 2));
      seed[i] = Math.random();
    }
    geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offset, 3));
    geo.setAttribute('aVel', new THREE.InstancedBufferAttribute(vel, 3));
    geo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scale, 1));
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 1));
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
    geo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(alpha, 1));
    const mat = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uAtlas: { value: buildAtlas() },
        uTime: { value: 0 },
        uBox: { value: new THREE.Vector3(44, 24, 44) },
        uBoxCenter: { value: new THREE.Vector3() },
        uFogNear: { value: 8 },
        uFogFar: { value: 24 },
        uGlobal: { value: 1 },
        uSubject: { value: 5 },
        uPortalC: { value: new THREE.Vector2() },
        uPortalR: { value: 0.8 },
        uAspect: { value: 1 },
        uPortalK: { value: 1 },
      },
    });
    return { geometry: geo, material: mat };
  }, [count]);

  useEffect(() => {
    if (import.meta.env.DEV) {
      const w = window as unknown as { __exp?: Record<string, unknown> };
      if (w.__exp) w.__exp.binary = { mesh: mesh.current, material };
    }
    return () => {
      // disposed only when the whole canvas unmounts (the app is destroyed)
      geometry.dispose();
      (material.uniforms.uAtlas.value as THREE.Texture).dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((_, dt) => {
    const u = material.uniforms;
    if (!reduced) u.uTime.value += Math.min(dt, 0.05);
    (u.uBoxCenter.value as THREE.Vector3).set(camera.position.x, camera.position.y + 3, camera.position.z);
    u.uSubject.value = motion.camDist;
    u.uAspect.value = size.width / size.height;
    (u.uPortalC.value as THREE.Vector2).set(portalState.ndc.x, portalState.ndc.y);
    u.uPortalR.value = portalState.radius;
    u.uPortalK.value = portalState.strength;
    // full presence in the intro, a little quieter behind the text sections
    u.uGlobal.value = THREE.MathUtils.lerp(1, 0.9, motion.enter);
  });

  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} renderOrder={1} />;
}
