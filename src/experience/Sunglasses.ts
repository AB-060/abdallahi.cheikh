import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Black acetate sunglasses made for this avatar, built at runtime and parented to the `head` bone,
 * so they follow every head movement and animation. The GLB (face, hair, beard, suit, cigarette,
 * animations) is not modified.
 *
 * Every dimension comes from the skinned mesh measured in head-bone space (metres; +Z is the face
 * direction, +X the avatar's left):
 * - eyes: centres (0.0299, 0.0358, 0.0864) and (-0.0312, 0.0349, 0.0904), so 61 mm apart, and the
 *   face is turned 3.7° in the bone's frame (one eye sits 4 mm deeper). Corneas reach z ≈ 0.099.
 * - nose: a flat bridge at z ≈ 0.110–0.114 from y = 0.028 to 0.052; glabella and brows ≈ 0.114
 *   in the middle, 0.103–0.111 above the eyes; cheeks under the lenses ≈ 0.090–0.096.
 * - sides of the head at temple height: skin at ±0.055–0.065 m, short hair at ±0.069–0.078 m,
 *   ear tops at y ≈ 0.055, z ≈ -0.005.
 * So: lens centres 63 mm apart, 2 mm below the pupils; the bridge rests on the nose with about
 * 1 mm to spare; the rims clear brows, lashes and cheeks; the front wraps with the face; the temple
 * arms run 1.5–3 mm outside the hair and bend down behind the ears.
 */

const FRONT = {
  /** position of the front's centre plane (between the lenses) in head space */
  pos: new THREE.Vector3(-0.0007, 0.033, 0.1155),
  yaw: THREE.MathUtils.degToRad(3.7), // follow the turn of the face
  tilt: THREE.MathUtils.degToRad(6), // pantoscopic tilt: lens bottoms closer to the cheeks
  lensW: 0.047,
  lensH: 0.036,
  bridge: 0.016, // gap between the lenses
  depth: 0.0042, // thickness of the acetate front
  wrap: 3.8, // z -= wrap * x²: the front follows the curve of the face
  hinge: new THREE.Vector3(0.0675, 0.0155, -0.026), // front-local, mirrored for the right side
};

/**
 * Temple arm paths in head space after the hinge, per side (+1 = avatar's left): over the
 * sideburn, along the hair, onto the ear, then down behind it. From the side-of-head profile.
 */
const TEMPLE: Record<'1' | '-1', [number, number, number][]> = {
  '1': [
    [0.0718, 0.0502, 0.07],
    [0.0748, 0.0496, 0.05],
    [0.0768, 0.049, 0.025],
    [0.0782, 0.0484, 0.0],
    [0.0786, 0.0478, -0.012],
    [0.0772, 0.0432, -0.022],
    [0.0748, 0.0345, -0.03],
    [0.0718, 0.025, -0.0345],
  ],
  '-1': [
    [-0.0768, 0.0502, 0.07],
    [-0.0786, 0.0496, 0.05],
    [-0.0768, 0.049, 0.025],
    [-0.0745, 0.0484, 0.0],
    [-0.0738, 0.0478, -0.012],
    [-0.0724, 0.0432, -0.022],
    [-0.0702, 0.0345, -0.03],
    [-0.0674, 0.025, -0.0345],
  ],
};

/**
 * Lens outline for the avatar's left lens (outer edge at +x): a straight, slightly upswept brow
 * line, a taller outer side, and a rounder bottom that narrows toward the nose. Grown outward by
 * `grow(normal)` to make the rim: thicker along the top, thinner at the bottom.
 */
function lensOutline(w: number, h: number, side: number, grow: (n: THREE.Vector2) => number = () => 0) {
  const hw = w / 2, hh = h / 2;
  let pts = [
    new THREE.Vector2(hw * 1.0, hh + 0.0018),
    new THREE.Vector2(-hw * 0.95, hh),
    new THREE.Vector2(-hw * 1.0, hh * 0.3),
    new THREE.Vector2(-hw * 0.74, -hh * 0.95),
    new THREE.Vector2(hw * 0.55, -hh * 1.0),
    new THREE.Vector2(hw * 1.03, -hh * 0.15),
  ];
  for (let k = 0; k < 4; k++) {
    const next: THREE.Vector2[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      next.push(p.clone().lerp(q, 0.25), p.clone().lerp(q, 0.75));
    }
    pts = next;
  }
  const n = pts.length;
  const out = pts.map((p, i) => {
    const t = pts[(i + 1) % n].clone().sub(pts[(i - 1 + n) % n]).normalize();
    const nrm = new THREE.Vector2(t.y, -t.x); // outward for this clockwise outline
    return p.clone().addScaledVector(nrm, grow(nrm));
  });
  return side > 0 ? out : out.map((p) => new THREE.Vector2(-p.x, p.y)).reverse();
}

const rimGrow = (n: THREE.Vector2) => 0.0029 + 0.0019 * Math.max(0, n.y) - 0.0004 * Math.max(0, -n.y);

/**
 * Curve the front: z -= wrap * x². Extruded parts (non-indexed) get smooth normals that keep their
 * sharp edges (crease angle). Their front and back faces are built from outline vertices only, so
 * those get the exact normal of the curved surface, ±(2·wrap·x, 0, 1): the polished acetate then
 * shades as one smooth piece, without facets.
 */
function bend(geo: THREE.BufferGeometry, wrap: number): THREE.BufferGeometry {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - wrap * p.getX(i) * p.getX(i));
  p.needsUpdate = true;
  if (geo.index) {
    geo.computeVertexNormals();
    return geo;
  }
  const faceSign = Array.from({ length: p.count }, (_, i) => {
    const nz = geo.attributes.normal.getZ(i); // ExtrudeGeometry: faces are exactly ±z before bending
    return nz > 0.999 ? 1 : nz < -0.999 ? -1 : 0;
  });
  const smooth = toCreasedNormals(geo, THREE.MathUtils.degToRad(30));
  const sp = smooth.attributes.position, sn = smooth.attributes.normal;
  const n = new THREE.Vector3();
  for (let i = 0; i < sp.count; i++) {
    if (!faceSign[i]) continue;
    n.set(2 * wrap * sp.getX(i), 0, 1).normalize().multiplyScalar(faceSign[i]);
    sn.setXYZ(i, n.x, n.y, n.z);
  }
  geo.dispose();
  return smooth;
}

/**
 * Sweep a rounded-rectangle section along a curve (the temple arms): `size(t)` gives the section's
 * [height, width] along the curve, so the arm tapers from the hinge to the ear.
 */
function sweep(points: THREE.Vector3[], size: (t: number) => [number, number], segs = 72, ring = 14) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const pos: number[] = [];
  const idx: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const S = new THREE.Vector3(), U = new THREE.Vector3();
  const centres: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const P = curve.getPointAt(t);
    const T = curve.getTangentAt(t);
    S.crossVectors(T, up).normalize();
    U.crossVectors(S, T).normalize();
    const [h, w] = size(t);
    for (let k = 0; k < ring; k++) {
      const a = (k / ring) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const sx = Math.sign(c) * Math.pow(Math.abs(c), 0.45); // rounded rectangle
      const sy = Math.sign(s) * Math.pow(Math.abs(s), 0.45);
      const v = P.clone().addScaledVector(S, (sx * w) / 2).addScaledVector(U, (sy * h) / 2);
      pos.push(v.x, v.y, v.z);
    }
    centres.push(P);
  }
  for (let i = 0; i < segs; i++)
    for (let k = 0; k < ring; k++) {
      const a = i * ring + k, b = i * ring + ((k + 1) % ring), c = a + ring, d = b + ring;
      idx.push(a, c, b, b, c, d);
    }
  for (const i0 of [0, segs]) {
    const P = centres[i0];
    const ci = pos.length / 3;
    pos.push(P.x, P.y, P.z);
    for (let k = 0; k < ring; k++) {
      const a = i0 * ring + k, b = i0 * ring + ((k + 1) % ring);
      if (i0 === 0) idx.push(ci, b, a);
      else idx.push(ci, a, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function createSunglasses(): THREE.Group {
  const F = FRONT;
  const root = new THREE.Group(); // head space
  root.name = 'Sunglasses';

  const acetate = new THREE.MeshPhysicalMaterial({
    color: '#070707',
    roughness: 0.38,
    metalness: 0,
    clearcoat: 0.8,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.7,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: '#0a0b0c',
    roughness: 0.06,
    metalness: 0.2,
    transparent: true,
    opacity: 0.9,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.0,
    side: THREE.DoubleSide,
  });
  const steel = new THREE.MeshStandardMaterial({ color: '#a9a9a9', metalness: 1, roughness: 0.3 });

  // ---- front: rims, lenses, bridge (front-local space, then placed on the face)
  const front = new THREE.Group();
  front.position.copy(F.pos);
  front.rotation.set(F.tilt, F.yaw, 0, 'YXZ');
  root.add(front);

  const cx = F.lensW / 2 + F.bridge / 2;
  const hh = F.lensH / 2;
  const extrude = (shape: THREE.Shape) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth: F.depth, bevelEnabled: true, bevelSize: 0.0007, bevelThickness: 0.0007, bevelSegments: 3, curveSegments: 24 });
    g.translate(0, 0, -F.depth / 2);
    return g;
  };

  for (const side of [-1, 1]) {
    const outer = new THREE.Shape(lensOutline(F.lensW, F.lensH, side, rimGrow));
    outer.holes.push(new THREE.Path(lensOutline(F.lensW, F.lensH, side)));
    const rimGeo = extrude(outer);
    rimGeo.translate(side * cx, 0, 0);
    front.add(new THREE.Mesh(bend(rimGeo, F.wrap), acetate));

    // lens: a thin shell with its own base curve, set in the middle of the rim
    const lensGeo = new THREE.ShapeGeometry(new THREE.Shape(lensOutline(F.lensW, F.lensH, side, () => 0.0006)), 24);
    const lp = lensGeo.attributes.position;
    for (let i = 0; i < lp.count; i++) {
      const lx = lp.getX(i), ly = lp.getY(i);
      lp.setXYZ(i, lx + side * cx, ly, -2.2 * (lx * lx + ly * ly));
    }
    bend(lensGeo, F.wrap);
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.renderOrder = 2;
    front.add(lens);

    // two small steel pins on the outer top corner (the hinge rivets of an acetate front)
    for (const dy of [0.0021, -0.0021]) {
      const rx = side * (cx + F.lensW / 2 - 0.0005);
      const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.00085, 0.00085, 0.0008, 12), steel);
      rivet.rotation.x = Math.PI / 2;
      rivet.position.set(rx, hh - 0.0012 + dy, -F.wrap * rx * rx + F.depth / 2 + 0.0009);
      front.add(rivet);
    }
  }

  // bridge: a slim arch molded into the front, resting on the nose (sampled densely so the
  // wrap can curve it)
  {
    const bx = F.bridge / 2 - 0.0008; // ends inside the rims, never in the lens openings
    // top edge flush with the rims' brow line, dipping 0.6 mm in the middle
    const u = (x: number) => Math.max(0, 1 - (x / bx) ** 2); // 1 in the middle, 0 at the ends
    const top = (x: number) => hh + 0.0047 - 0.0006 * u(x);
    const bottom = (x: number) => hh - 0.0045 + 0.0046 * u(x) ** 1.5;
    const n = 24;
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= n; i++) {
      const x = -bx + (2 * bx * i) / n;
      pts.push(new THREE.Vector2(x, top(x)));
    }
    for (let i = n; i >= 0; i--) {
      const x = -bx + (2 * bx * i) / n;
      pts.push(new THREE.Vector2(x, bottom(x)));
    }
    const g = extrude(new THREE.Shape(pts.reverse()));
    front.add(new THREE.Mesh(bend(g, F.wrap), acetate));
  }

  // ---- temples: one continuous tapered piece per side, from the rim's outer edge through the
  // hinge, along the head, onto the ear (head space)
  front.updateMatrix();
  const toHead = (v: THREE.Vector3) => v.clone().applyMatrix4(front.matrix);
  for (const side of [-1, 1]) {
    const ex = side * (cx + F.lensW / 2 + 0.0022);
    const ey = hh - 0.0045;
    const edge = new THREE.Vector3(ex, ey, -F.wrap * ex * ex);
    // leave the rim along the wrap's tangent
    const along = new THREE.Vector3(side, 0, -2 * F.wrap * Math.abs(ex)).normalize().multiplyScalar(0.005);
    const hinge = F.hinge.clone().setX(side * F.hinge.x);
    const pts = [
      toHead(edge),
      toHead(edge.clone().add(along)),
      toHead(hinge),
      ...TEMPLE[String(side) as '1' | '-1'].map((p) => new THREE.Vector3(...p)),
    ];
    const geo = sweep(pts, (t) => {
      // [height, width]: deep at the front, tapering along the head, thin behind the ear
      const h =
        t < 0.12
          ? THREE.MathUtils.lerp(0.0098, 0.0072, t / 0.12)
          : t < 0.75
            ? THREE.MathUtils.lerp(0.0072, 0.0042, (t - 0.12) / 0.63)
            : THREE.MathUtils.lerp(0.0042, 0.0046, (t - 0.75) / 0.25);
      const w = t < 0.12 ? THREE.MathUtils.lerp(0.0044, 0.0031, t / 0.12) : THREE.MathUtils.lerp(0.0031, 0.0025, (t - 0.12) / 0.88);
      return [h, w];
    });
    root.add(new THREE.Mesh(geo, acetate));
    // hinge barrel, on the inner side of the joint
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0011, 0.0011, 0.0062, 12), steel);
    barrel.position.copy(toHead(hinge)).add(new THREE.Vector3(-side * 0.0021, 0, 0));
    root.add(barrel);
  }

  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = false;
    }
  });
  return root;
}

export function disposeSunglasses(g: THREE.Object3D) {
  const mats = new Set<THREE.Material>();
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => mats.add(x));
  });
  mats.forEach((m) => m.dispose());
}
