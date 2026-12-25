import { useLoader, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { FontLoader, type Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { motion } from '../lib/store';
import { profile } from '../content/profile';
import { MONUMENT_H, riseAt, bell } from './keyframes';

export const FONT_URL = '/fonts/anton.typeface.json';
const DEPTH = 1.25; // extrusion: the top of each letter is a 1.25 m deep "roof" to stand on
const WORD_GAP = 1.0;
const TRACK = 0.06; // extra letter spacing (m)

interface Letter {
  geo: THREE.BufferGeometry;
  x: number;
  delay: number;
}

/** Glyph metrics for layout, in metres once scaled. */
function glyphMetrics(font: Font, ch: string, scale: number) {
  const g = (font.data as unknown as { glyphs: Record<string, { ha: number; x_min: number; x_max: number }> }).glyphs[ch];
  return { advance: g.ha * scale, xmin: g.x_min * scale, xmax: g.x_max * scale };
}

/**
 * Layout of the three words, with the avatar standing at x = 0 on the centre of the "E" of MED.
 * Returns one extruded geometry per letter so the letters can rise one by one.
 */
function buildLetters(font: Font): { letters: Letter[]; width: number } {
  const res = (font.data as unknown as { resolution: number }).resolution;
  // measure cap height of "E" at size 1 to scale letters to exactly MONUMENT_H
  const probe = new TextGeometry('E', { font, size: 1, depth: 0.01, curveSegments: 2 });
  probe.computeBoundingBox();
  const capAt1 = probe.boundingBox!.max.y - probe.boundingBox!.min.y;
  probe.dispose();
  const size = MONUMENT_H / capAt1;
  const scale = size / res;

  const [w1, w2, w3] = profile.nameWords;
  const wordWidth = (w: string) =>
    [...w].reduce((s, ch, i) => s + glyphMetrics(font, ch, scale).advance + (i < w.length - 1 ? TRACK : 0), 0);

  // x of the "E" centre inside MED, so MED is placed with E at the origin
  const m = glyphMetrics(font, 'M', scale);
  const e = glyphMetrics(font, 'E', scale);
  const eCentre = m.advance + TRACK + (e.xmin + e.xmax) / 2;
  const medStart = -eCentre;
  const starts: [string, number][] = [
    [w1, medStart - WORD_GAP - wordWidth(w1)],
    [w2, medStart],
    [w3, medStart + wordWidth(w2) + WORD_GAP],
  ];

  const letters: Letter[] = [];
  let minX = Infinity, maxX = -Infinity;
  for (const [word, start] of starts) {
    let x = start;
    for (const ch of word) {
      const geo = new TextGeometry(ch, {
        font, size, depth: DEPTH, curveSegments: 7,
        bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.018, bevelSegments: 2,
      });
      geo.computeBoundingBox();
      const bb = geo.boundingBox!;
      geo.translate(0, -bb.min.y, -DEPTH / 2); // baseline on the ground, centred in depth
      geo.computeVertexNormals();
      const mt = glyphMetrics(font, ch, scale);
      const cx = x + (mt.xmin + mt.xmax) / 2;
      letters.push({ geo, x, delay: Math.min(0.32, Math.abs(cx) * 0.022) });
      minX = Math.min(minX, x + mt.xmin);
      maxX = Math.max(maxX, x + mt.xmax);
      x += mt.advance + TRACK;
    }
  }
  return { letters, width: maxX - minX };
}

export function NameMonument({ shadows = true }: { shadows?: boolean }) {
  const font = useLoader(FontLoader, FONT_URL);
  const { letters } = useMemo(() => buildLetters(font), [font]);
  const refs = useRef<(THREE.Mesh | null)[]>([]);

  // [0] caps (front/back faces) — near-white, [1] extruded sides — graphite
  const mats = useMemo(
    () => [
      new THREE.MeshStandardMaterial({ color: '#e9e9e9', roughness: 0.34, metalness: 0.0 }),
      new THREE.MeshStandardMaterial({ color: '#262626', roughness: 0.62, metalness: 0.1 }),
    ],
    [],
  );
  useEffect(() => () => {
    letters.forEach((l) => l.geo.dispose());
    mats.forEach((m) => m.dispose());
  }, [letters, mats]);

  const capColor = useMemo(() => new THREE.Color(), []);
  const bright = useMemo(() => new THREE.Color('#ededed'), []);
  const dim = useMemo(() => new THREE.Color('#6d6d6d'), []);

  useFrame(({ clock }) => {
    const p = motion.smooth;
    const t = clock.elapsedTime;
    // dim the monument while the skills ring is on stage, so the orbiting words read first
    const k = bell(p, 2, 0.9) * 0.85;
    capColor.copy(bright).lerp(dim, k);
    mats[0].color.copy(capColor);

    for (let i = 0; i < letters.length; i++) {
      const mesh = refs.current[i];
      if (!mesh) continue;
      const r = riseAt(motion.enter, letters[i].delay);
      // scroll-driven wave travelling along the name (very small: architecture, not jelly)
      const wave = motion.enter >= 1 ? Math.sin(letters[i].x * 0.55 - p * 2.4 + t * 0.15) * 0.025 * bell(p, 3, 1.2) : 0;
      mesh.position.y = -MONUMENT_H * 1.04 * (1 - r) + wave;
      mesh.visible = r > 0.001;
    }
  });

  return (
    <group>
      {letters.map((l, i) => (
        <mesh
          key={i}
          ref={(m) => {
            refs.current[i] = m;
          }}
          geometry={l.geo}
          material={mats}
          position={[l.x, -MONUMENT_H, 0]}
          castShadow={shadows}
          receiveShadow={shadows}
        />
      ))}
    </group>
  );
}
