import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { motion } from '../lib/store';
import { prefersReducedMotion } from '../lib/device';
import { PORTAL_BACK, PORTAL_CENTER, PORTAL_R } from './keyframes';

/**
 * Where the portal is on screen this frame (read by the binary field to brighten the code
 * fragments inside the circle). `radius` is in NDC-height units; `strength` fades to 0 on enter.
 */
export const portalState = { ndc: new THREE.Vector2(0, 0), radius: 0.8, strength: 1 };

const HALF = PORTAL_R + 0.45; // half size of the quad that carries the ring
const CODE = '01001101 </> 10110 { } 0110 => 1001 [ ] 01> 110 </01> 0x1F && 1010 :: 0101 $_ 11 // 01 ';

/** Text written around a circle, drawn once into a texture. */
function codeRingTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 2048;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  const draw = () => {
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, 2048, 2048);
    g.translate(1024, 1024);
    g.fillStyle = '#fff';
    g.font = '400 30px "JetBrains Mono", ui-monospace, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const r = ((PORTAL_R - 0.11) / HALF) * 1024;
    const text = CODE.repeat(3);
    const step = (Math.PI * 2) / text.length;
    for (let i = 0; i < text.length; i++) {
      g.save();
      g.rotate(i * step);
      g.translate(0, -r);
      g.fillText(text[i], 0, 0);
      g.restore();
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    tex.needsUpdate = true;
  };
  draw();
  document.fonts?.load('400 30px "JetBrains Mono"').then(draw).catch(() => {});
  return tex;
}

const ringVertex = /* glsl */ `
varying vec2 vP;
void main() {
  vP = (uv - 0.5) * 2.0 * ${HALF.toFixed(4)};
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const ringFragment = /* glsl */ `
uniform float uAlpha;
uniform float uSpin;
uniform sampler2D uCode;
varying vec2 vP;
const float R = ${PORTAL_R.toFixed(4)};
const float TAU = 6.2831853;
void main() {
  float r = length(vP);
  float dr = abs(r - R);
  // crisp core line + two-stage glow
  float a = (1.0 - smoothstep(0.003, 0.010, dr)) * 0.85;
  a += exp(-dr * 60.0) * 0.26 + exp(-dr * 14.0) * 0.1;
  // faint light just inside the rim
  a += smoothstep(R - 0.55, R, r) * step(r, R) * 0.05;
  // outer instrument ticks, slowly turning
  float ang = atan(vP.y, vP.x) + uSpin;
  float f = fract(ang / TAU * 180.0);
  float minor = step(R + 0.075, r) * step(r, R + 0.1) * step(f, 0.16);
  float g = fract(ang / TAU * 24.0);
  float major = step(R + 0.06, r) * step(r, R + 0.135) * step(g, 0.006);
  a += minor * 0.3 + major * 0.7;
  // ring of code just inside, turning the other way
  float c = cos(-uSpin * 1.6), s = sin(-uSpin * 1.6);
  vec2 q = vec2(c * vP.x - s * vP.y, s * vP.x + c * vP.y);
  a += texture2D(uCode, q / (2.0 * ${HALF.toFixed(4)}) + 0.5).a * 0.42;
  a *= uAlpha;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vec3(1.0), a);
}`;

const backFragment = /* glsl */ `
uniform float uAlpha;
varying vec2 vP;
void main() {
  // soft cold backlight behind the body: separates the dark suit from the dark world
  vec2 p = vP - vec2(0.0, 0.15);
  float a = exp(-dot(p, p) * 1.25) * 0.16 * uAlpha;
  gl_FragColor = vec4(vec3(0.85, 0.88, 0.92), a);
}`;

/** The intro portal around the avatar. Disappears (expands and fades) as the visitor enters. */
export function Portal() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const group = useRef<THREE.Group>(null!);
  const back = useRef<THREE.Mesh>(null!);
  const reduced = useMemo(prefersReducedMotion, []);
  const center = useMemo(() => new THREE.Vector3(...PORTAL_CENTER), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const edge = useMemo(() => new THREE.Vector3(), []);

  const { ringMat, backMat } = useMemo(() => {
    const ringMat = new THREE.ShaderMaterial({
      vertexShader: ringVertex,
      fragmentShader: ringFragment,
      transparent: true,
      depthWrite: false,
      depthTest: false, // the whole circle stays visible over the floor; the avatar sits well inside it
      blending: THREE.AdditiveBlending,
      uniforms: { uAlpha: { value: 1 }, uSpin: { value: 0 }, uCode: { value: codeRingTexture() } },
    });
    const backMat = new THREE.ShaderMaterial({
      vertexShader: ringVertex,
      fragmentShader: backFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uAlpha: { value: 1 } },
    });
    return { ringMat, backMat };
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV) {
      const w = window as unknown as { __exp?: Record<string, unknown> };
      if (w.__exp) w.__exp.portal = portalState;
    }
  }, []);

  useEffect(
    () => () => {
      (ringMat.uniforms.uCode.value as THREE.Texture).dispose();
      ringMat.dispose();
      backMat.dispose();
    },
    [ringMat, backMat],
  );

  useFrame(({ clock }) => {
    const e = motion.enter;
    const alpha = 1 - THREE.MathUtils.smoothstep(e, 0, 0.32);
    const g = group.current;
    g.visible = alpha > 0.002;
    portalState.strength = alpha;
    if (!g.visible) return;
    // on the camera's line of sight through the body centre, PORTAL_BACK behind it
    tmp.subVectors(center, camera.position).normalize();
    g.position.copy(center).addScaledVector(tmp, PORTAL_BACK);
    g.quaternion.copy(camera.quaternion);
    const t = Math.min(1, e / 0.32);
    g.scale.setScalar(1 + 1.7 * t * t);
    ringMat.uniforms.uAlpha.value = alpha;
    backMat.uniforms.uAlpha.value = alpha;
    if (!reduced) ringMat.uniforms.uSpin.value = clock.elapsedTime * 0.035;
    // publish the circle's screen position and radius
    tmp.copy(g.position).project(camera);
    edge.set(0, PORTAL_R * g.scale.x, 0).applyQuaternion(camera.quaternion).add(g.position).project(camera);
    portalState.ndc.set(tmp.x, tmp.y);
    const aspect = size.width / size.height;
    portalState.radius = Math.hypot((edge.x - tmp.x) * aspect, edge.y - tmp.y);
  });

  return (
    <group ref={group}>
      <mesh ref={back} material={backMat} renderOrder={0}>
        <planeGeometry args={[HALF * 2, HALF * 2]} />
      </mesh>
      <mesh material={ringMat} renderOrder={4}>
        <planeGeometry args={[HALF * 2, HALF * 2]} />
      </mesh>
    </group>
  );
}
