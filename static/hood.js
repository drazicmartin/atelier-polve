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
  [0,   139,  73, 148, -227, 365,   0],
  [137, 170,  97, 181, -279, 344, 110],
  [245, 242, 174, 256, -333, 313, 192],
  [316, 361, 310, 385, -361, 280, 241],
  [354, 517, 493, 540, -363, 253, 256],
  [349, 680, 673, 695, -341, 231, 245],
  [359, 779, 759, 786, -323, 236, 224],
  [331, 840, 838, 870, -298, 218, 198],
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
      [opening + 46 * roll, brow - 48 * lift, front - 3],
      [opening + 25 * roll, brow - 25 * lift, front + 14],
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
    const top = mask ? 560 - 39 * sag + 6 * sin(4 * a) : 813 + 42 * sag;
    const bottom = mask ? 878 : 1125 + 44 * sag - 8 * sin(3 * a);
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
      const width = mask ? 275 - 9 * h : 340 + 47 * h;
      const depth = mask ? 296 - 5 * h : 318 + 24 * h;
      const shade = 1 + Math.min(0, r) * 0.008 - 0.16 * bell((h - 0.02) * 14)
        - (mask ? 0.47 * (1 - front) + 0.2 * smoothstep(h, 0.75, 1) : 0);
      return [x * (width + radius), y, z * (depth + radius), shade, a * (mask ? 287 : 350)];
    };
  };
}

function drawstrings(add) {
  const cord = new T.MeshStandardMaterial({ color: 0x392c22, roughness: 0.9 });
  const metal = new T.MeshPhongMaterial({ color: 0xa57945, specular: 0xffe6b5, shininess: 28 });
  for (const s of [-1, 1]) {
    function trim(shape, material, x, y, z) {
      const mesh = new T.Mesh(shape, material);
      mesh.position.set(s * x, 620 - y, z);
      add(0, mesh);
      return mesh;
    }
    const drop = s * 12;
    // Anchor each eyelet to its own fold of the rolled edge.
    const edge = shell(0.5 + s * 0.35);
    const [eyeX, eyeY, eyeZ] = edge(0.8);
    const ring = trim(new T.TorusGeometry(14, 4, 12, 40), metal,
      abs(eyeX), eyeY, eyeZ + 3);
    const tangent = new T.Vector3(...edge(0.805)).sub(new T.Vector3(...edge(0.795)));
    ring.rotation.x = -Math.atan2(tangent.z, tangent.y);
    const curve = new T.CatmullRomCurve3([
      [abs(eyeX), eyeY, eyeZ - 8], [abs(eyeX), eyeY, eyeZ + 19],
      [253, 810, 286], [241, 922 + drop, 296],
      [241, 995 + drop, 301], [257, 1095, 295], [249, 1195 + drop, 288],
    ].map(([x, y, z]) => new T.Vector3(s * x, 620 - y, z)));
    add(0, new T.Mesh(new T.TubeGeometry(curve, 90, 5, 10), cord));
    trim(new T.CapsuleGeometry(15, 22, 6, 16), cord, 240, 961 + drop, 299);
    trim(new T.CylinderGeometry(15.6, 15.6, 6, 20), metal, 240, 960 + drop, 299);
    trim(new T.CylinderGeometry(7, 7, 23, 16), metal, 249, 1195 + drop, 288);
  }
}

export function cutHood(sew, add) {
  sew(0, panel(320, 168, shell, -1));
  sew(1, panel(224, 88, band(true)));
  sew(2, panel(248, 96, band(false)));
  drawstrings(add);
}
