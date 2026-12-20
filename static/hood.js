import * as T from "/three/three.module.min.js";
import { panel, spline } from "./garment.js";

const { sin, cos, exp, PI, abs } = Math;
const { smoothstep, lerp } = T.MathUtils;
const bell = (v) => exp(-v * v);

// Transverse sections from the centre seam to the rolled face opening.
// The first row closes along the crown. The last nestles into the collar.
// Each row gives the width, the back, side and brow heights, the depth
// at the back and brow, and the half width of the opening.
const sections = [
  [0,   114,  36, 154, -227, 337,   0],
  [146, 144,  68, 182, -279, 332, 109],
  [245, 222, 150, 252, -333, 315, 185],
  [317, 349, 290, 381, -361, 293, 237],
  [361, 513, 505, 536, -363, 267, 248],
  [353, 663, 658, 657, -341, 247, 237],
  [370, 741, 728, 735, -323, 245, 218],
  [354, 833, 836, 846, -316, 235, 193],
];

function shell(u) {
  const side = u < 0.5 ? -1 : 1, t = abs(2 * u - 1);
  const path = sections.map(([w, back, y, brow, rear, front, opening], row) => {
    const roll = smoothstep(row, 0, 3);
    const lift = 1 - roll;
    return spline([
      [0, back, rear],
      [w * 0.55, lerp(back, y, 0.32), rear * 0.87],
      [w * 0.88, lerp(back, y, 0.77), rear * 0.53],
      [w, y, -20],
      [w * 0.987, lerp(y, brow, 0.26), front * 0.51],
      [w * 0.92, lerp(y, brow, 0.68), front - 55],
      [opening + 63 * roll, brow - 64 * lift, front - 3],
      [opening + 32 * roll, brow - 32 * lift, front + 19],
      [opening, brow, front + 2],
      [opening + 3 * roll, brow - 4 * lift, front - 24],
      [opening + 28 * roll, brow - 29 * lift, front - 45],
    ], t * 10);
  });
  return (v) => {
    let [x, y, z] = spline(path, 7 * v);
    const seam = bell(x / 8) * (1 - smoothstep(v, 0.07, 0.22) * smoothstep(t, 0, 0.2));
    const stitch = bell((t - 0.58) * 92);
    const gather = bell((y - 730) / 165) * smoothstep(t, 0.12, 0.52);
    const folds = 12 * sin(y * 0.042 + t * 8 + side) + 6 * sin(y * 0.078 - t * 9);
    const ripple = 4 * sin(18 * t + side + 5 * v) + 3 * cos(37 * t - 3 * v);
    x += smoothstep(x, 0, 130) * (ripple + gather * folds - 4 * stitch);
    y += 6 * seam + 4 * stitch + 3 * sin(x * 0.026 + z * 0.021);
    z += 5 * seam + smoothstep(x, 0, 100) * (0.6 * ripple + gather * folds * 0.5);
    const shade = 1 - 0.17 * seam - 0.19 * stitch - 0.28 * smoothstep(t, 0.79, 0.96)
      - 0.18 * smoothstep(v, 0.88, 1);
    return [side * x, y, z, shade, side * (x + 720 * t)];
  };
}

// Closed loops around the nose and neck. Turn the edges inwards and let
// the centre of each fold hang lower than the fabric at the side seams.
function band(mask) {
  return (u) => {
    const a = (2 * u - 1) * PI, x = sin(a), z = cos(a);
    const front = Math.max(0, z);
    const sag = front ** 2 * (1 + 0.15 * x);
    const top = mask ? 537 - 27 * front ** 2 : 808 + 41 * front ** 2;
    const bottom = mask ? 878 : 1107 + 73 * front - 4 * sin(3 * a);
    const path = mask ? [
      [0.05, -31], [0, -10], [0.016, 7], [0.08, 14], [0.14, 3],
      [0.21, 14], [0.34, 20], [0.45, -3], [0.56, 9], [0.77, -10],
      [0.89, 11], [1, 0],
    ] : [
      [0.08, -22], [0, -9], [0.035, 8], [0.17, 15], [0.3, -7],
      [0.42, 17], [0.56, 14], [0.66, 0], [0.84, 11], [0.92, 3],
      [0.99, 10], [1, -3], [0.94, -21],
    ];
    return (v) => {
      const [h, r] = spline(path, v * (path.length - 1));
      const drape = sin(PI * h);
      const wave = 22 * sin(3 * a + h * 5) + 9 * cos(5 * a - h * 4);
      const y = lerp(top, bottom, h) + drape * (wave + 23 * sag);
      const radius = r + 5 * cos(a * 7 + h * 6) + drape * 7 * sin(9 * a - h * 3);
      const width = mask ? 275 - 9 * h : 362 + 48 * h;
      const depth = mask ? 293 - 6 * h : 327 + 23 * h;
      const shade = 1 + Math.min(0, r) * 0.008 - 0.16 * bell((h - 0.02) * 14)
        - (mask ? 0.47 * (1 - front) + 0.2 * smoothstep(h, 0.75, 1) : 0);
      return [x * (width + radius), y, z * (depth + radius), shade, a * (mask ? 287 : 350)];
    };
  };
}

function drawstrings(add) {
  const cord = new T.MeshStandardMaterial({ color: 0x241e1b, roughness: 0.9 });
  const weave = new Uint8Array(64 * 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const strand = sin(PI * (x + (y % 16 < 8 ? y : -y)) / 8);
      weave[y * 64 + x] = 128 + 116 * strand;
    }
  }
  const braid = new T.DataTexture(weave, 64, 64, T.RedFormat);
  braid.wrapS = braid.wrapT = T.RepeatWrapping;
  braid.repeat.x = 14;
  braid.magFilter = T.LinearFilter;
  braid.needsUpdate = true;
  const rope = new T.MeshStandardMaterial({
    color: 0x332921, roughness: 0.86, bumpMap: braid, bumpScale: 1.1,
  });
  const metal = new T.MeshPhongMaterial({ color: 0xa57945, specular: 0xffe6b5, shininess: 28 });
  for (const s of [-1, 1]) {
    function trim(shape, material, x, y, z) {
      const mesh = new T.Mesh(shape, material);
      mesh.position.set(s * x, 620 - y, z);
      add(0, mesh);
      return mesh;
    }
    const toggleX = s < 0 ? 242 : 234, toggleY = s < 0 ? 943 : 948;
    const end = s < 0 ? 262 : 256;
    // Anchor each eyelet to its own fold of the rolled edge.
    const edge = shell(0.5 + s * 0.35);
    const [eyeX, eyeY, eyeZ] = edge(6 / 7);
    const ring = trim(new T.TorusGeometry(14, 4, 12, 40), metal,
      abs(eyeX), eyeY, eyeZ + 3);
    const tangent = new T.Vector3(...edge(6 / 7 + 0.005)).sub(new T.Vector3(...edge(6 / 7 - 0.005)));
    ring.rotation.x = -Math.atan2(tangent.z, tangent.y);
    const curve = new T.CatmullRomCurve3([
      [abs(eyeX), eyeY, eyeZ - 8], [abs(eyeX), eyeY, eyeZ + 19],
      [246, 820, 298], [toggleX, toggleY, 312],
      [toggleX + 6, 1000, 317], [end, 1095, 315], [end, 1209, 309],
    ].map(([x, y, z]) => new T.Vector3(s * x, 620 - y, z)));
    add(0, new T.Mesh(new T.TubeGeometry(curve, 90, 7, 12), rope));
    trim(new T.CapsuleGeometry(18, 19, 8, 24), cord, toggleX, toggleY, 312);
    trim(new T.CylinderGeometry(18.6, 18.6, 7, 24), metal, toggleX, toggleY, 312);
    trim(new T.CylinderGeometry(10, 10, 34, 24), metal, end, 1209, 309);
  }
}

export function cutHood(sew, add) {
  sew(0, panel(320, 168, shell, -1));
  sew(1, panel(224, 88, band(true)));
  sew(2, panel(248, 96, band(false)));
  drawstrings(add);
}
