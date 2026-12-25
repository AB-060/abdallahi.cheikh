import * as THREE from 'three';

/**
 * Black acetate sunglasses for the avatar, built at runtime and parented to the `head` bone, so
 * they follow every head movement and animation. The GLB (face, hair, beard, suit, cigarette,
 * animations) is not modified.
 *
 * Fit, measured on the model in head-bone space (metres; +Z is the face direction):
 * - eye centres (0.0199, 0.0461, 0.0825) and (-0.0411, 0.0406, 0.0849): 61 mm apart, the eye
 *   line rolls about 5° and the left eye sits 2 mm deeper;
 * - corneas reach z ≈ 0.093, nose bridge 0.104, brows 0.120, cheeks beside the nose 0.117;
 * - hair and sideburns at eye level reach ±0.078 m from the face centre.
 * - a height map of the face (skin, brows, lashes) gives the surface the frame must clear:
 *   z ≈ 0.124 in the middle, 0.115 at ±45 mm, 0.105 at ±60 mm, 0.090 at ±75 mm.
 * So the lenses sit at z ≈ 0.129 in the middle and the front wraps back (z -= 4.2·x²), keeping
 * 4–6 mm from the face, and the temple arms run at ±0.084 m, outside the hair, to the ears.
 */
const FIT = {
  center: new THREE.Vector3(-0.0106, 0.0425, 0.129),
  roll: Math.atan2(0.0461 - 0.0406, 0.0199 + 0.0411), // follow the eye line
  yaw: Math.atan2(0.0849 - 0.0825, 0.061) * 0.5,
  lensW: 0.052,
  lensH: 0.037,
  bridge: 0.016, // gap between the lenses
  rim: 0.0038, // frame thickness around the lens
  depth: 0.0045, // frame front thickness
  wrap: 4.2, // z -= wrap * x²: the front curves back toward the temples
  templeX: 0.084,
  earZ: -0.008, // head space: where the arms bend down behind the ears
  earY: -0.021, // head space, relative to the eye line: the arms rest on the ears
};

/**
 * Lens outline, side = +1 (left lens, outer edge at +x) or -1: a soft trapezoid with a straight,
 * slightly upswept brow line and a rounder, narrower bottom (a classic acetate shape).
 */
function lensOutline(w: number, h: number, side: number, grow = 0): THREE.Vector2[] {
  const hw = w / 2, hh = h / 2;
  // corner points (outer = +x before mirroring), then rounded with Chaikin subdivision
  let pts = [
    new THREE.Vector2(hw, hh + 0.0025), // outer top, upswept
    new THREE.Vector2(-hw * 0.97, hh),
    new THREE.Vector2(-hw, hh * 0.35),
    new THREE.Vector2(-hw * 0.72, -hh),
    new THREE.Vector2(hw * 0.62, -hh * 0.98),
    new THREE.Vector2(hw * 1.02, -hh * 0.2),
  ];
  for (let k = 0; k < 4; k++) {
    const next: THREE.Vector2[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      next.push(p.clone().lerp(q, 0.25), p.clone().lerp(q, 0.75));
    }
    pts = next;
  }
  // grow outward along the normals (for the rim), then mirror for the right lens
  const n = pts.length;
  const out = pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const t = b.clone().sub(a).normalize();
    const nrm = new THREE.Vector2(t.y, -t.x);
    return p.clone().addScaledVector(nrm, grow);
  });
  return side > 0 ? out : out.map((p) => new THREE.Vector2(-p.x, p.y)).reverse();
}

function bend(geo: THREE.BufferGeometry, wrap: number) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - wrap * p.getX(i) * p.getX(i));
  p.needsUpdate = true;
  geo.computeVertexNormals();
}

export function createSunglasses(): THREE.Group {
  const f = FIT;
  const root = new THREE.Group();
  root.name = 'Sunglasses';
  root.position.copy(f.center);
  root.rotation.set(0, f.yaw, f.roll, 'YXZ');

  const acetate = new THREE.MeshPhysicalMaterial({
    color: '#080808',
    roughness: 0.28,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.2,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: '#020202',
    roughness: 0.04,
    metalness: 0.55,
    transparent: true,
    opacity: 0.93,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.2,
    side: THREE.DoubleSide,
  });
  const steel = new THREE.MeshStandardMaterial({ color: '#d8d8d8', metalness: 1, roughness: 0.22 });

  const cx = f.lensW / 2 + f.bridge / 2; // lens centre offset from the middle
  const front = new THREE.Group();
  root.add(front);

  for (const side of [-1, 1]) {
    // rim: lens outline grown by the rim width, with the lens as a hole
    const outer = new THREE.Shape(lensOutline(f.lensW, f.lensH, side, f.rim));
    outer.holes.push(new THREE.Path(lensOutline(f.lensW, f.lensH, side)));
    const rimGeo = new THREE.ExtrudeGeometry(outer, { depth: f.depth, bevelEnabled: true, bevelSize: 0.0008, bevelThickness: 0.0008, bevelSegments: 2, curveSegments: 24 });
    rimGeo.translate(side * cx, 0, -f.depth / 2);
    bend(rimGeo, f.wrap);
    const rim = new THREE.Mesh(rimGeo, acetate);
    front.add(rim);

    // lens: a thin curved shell set inside the rim
    const lensGeo = new THREE.ShapeGeometry(new THREE.Shape(lensOutline(f.lensW, f.lensH, side, 0.0004)), 24);
    lensGeo.translate(side * cx, 0, 0.0004);
    // base curve of the lens itself on top of the frame wrap
    const lp = lensGeo.attributes.position;
    for (let i = 0; i < lp.count; i++) {
      const lx = lp.getX(i) - side * cx, ly = lp.getY(i);
      lp.setZ(i, lp.getZ(i) - 2.4 * (lx * lx + ly * ly));
    }
    bend(lensGeo, f.wrap);
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.renderOrder = 2;
    front.add(lens);

    // end piece: from the outer edge of the rim, following the wrap, to the hinge
    const edgeX = side * (cx + f.lensW / 2 + f.rim * 0.5);
    const edgeZ = -f.wrap * edgeX * edgeX;
    const hingeZ = -f.wrap * f.templeX * f.templeX - 0.004;
    const y0 = f.lensH / 2 - 0.0055;
    const end = new THREE.Vector3(side * f.templeX, y0, hingeZ);
    const start = new THREE.Vector3(edgeX, y0, edgeZ);
    const len = start.distanceTo(end);
    const endPiece = new THREE.Mesh(new THREE.BoxGeometry(0.0045, 0.009, len + 0.004), acetate);
    endPiece.position.copy(start).add(end).multiplyScalar(0.5);
    endPiece.lookAt(root.localToWorld(end.clone())); // root has no parent yet: local == world
    front.add(endPiece);
    // the two small steel rivets on the front corner, a signature detail of acetate frames
    for (const dy of [0.0023, -0.0023]) {
      const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.001, 0.001, 0.001, 12), steel);
      rivet.rotation.x = Math.PI / 2;
      const rx = edgeX - side * 0.0035;
      rivet.position.set(rx, y0 + dy, -f.wrap * rx * rx + f.depth / 2 + 0.001);
      front.add(rivet);
    }

    // temple arm: side profile in the y-z plane (thick at the hinge, tapering, bending down
    // behind the ear), extruded across x
    const z0 = hingeZ + 0.002;
    const z1 = f.earZ - f.center.z; // head-space ear position, in this group's frame
    const y1 = f.earY + 0.0425 - f.center.y + 0.004;
    const arm = new THREE.Shape();
    arm.moveTo(z0, y0 + 0.0045);
    arm.lineTo(z1 + 0.006, y1 + 0.0018);
    arm.quadraticCurveTo(z1 - 0.005, y1 + 0.0014, z1 - 0.016, y1 - 0.016);
    arm.lineTo(z1 - 0.0195, y1 - 0.0138);
    arm.quadraticCurveTo(z1 - 0.008, y1 - 0.0028, z1 + 0.006, y1 - 0.0018);
    arm.lineTo(z0, y0 - 0.0045);
    arm.closePath();
    const armGeo = new THREE.ExtrudeGeometry(arm, { depth: 0.003, bevelEnabled: true, bevelSize: 0.0005, bevelThickness: 0.0005, bevelSegments: 2, curveSegments: 16 });
    // shape x → z, shape y → y, extrusion → -x
    armGeo.rotateY(-Math.PI / 2);
    armGeo.translate(side * f.templeX + 0.0015, 0, 0);
    root.add(new THREE.Mesh(armGeo, acetate));
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0014, 0.011, 12), steel);
    hinge.position.set(side * f.templeX, y0, hingeZ);
    root.add(hinge);
  }

  // bridge: a curved bar between the rims, slightly above the lens centres (keyhole style)
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-cx + f.lensW / 2 - 0.001, f.lensH / 2 - 0.004, 0),
    new THREE.Vector3(0, f.lensH / 2 - 0.0005, 0.0015),
    new THREE.Vector3(cx - f.lensW / 2 + 0.001, f.lensH / 2 - 0.004, 0),
  ]);
  const bridge = new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 24, 0.0026, 10), acetate);
  bridge.scale.set(1, 1.25, 1);
  front.add(bridge);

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
