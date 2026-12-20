import * as T from "/three/three.module.min.js";

// Draft in the photograph's units, with the origin on the centre zip.
// Each panel is a cubic surface. Adjacent panels share their cut lines,
// including the curved seam running from the armpit over the shoulder.
const { sin, cos, PI, exp, hypot } = Math;
const { lerp, smoothstep } = T.MathUtils;
const bell = (v) => exp(-v * v);
const crease = (v) => 0.6 * bell(v - 1.4) - bell(v);
const distance = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function spline(points, t) {
  const i = Math.min(points.length - 2, Math.floor(t));
  const f = t - i;
  const p = points[i], q = points[i + 1];
  const a = points[i - 1] || p, b = points[i + 2] || q;
  return p.map((x, k) => {
    const y = q[k], m = (y - a[k]) * 0.5, n = (b[k] - x) * 0.5;
    return lerp(x, y, f) + f * (1 - f) * ((m - y + x) * (1 - f) - (n - y + x) * f);
  });
}

// Lay out the fleece by distance along the cloth, so narrow cuffs and
// rolled edges have the same pile size as the broad, flatter panels.
export function panel(columns, rows, makeColumn, winding = 1, direction = 1) {
  const paths = Array.from({ length: columns + 1 }, (_, i) => makeColumn(i / columns));
  const positions = [], uv = [], shade = [], indices = [], coarse = [];
  const last = [], lengths = new Float32Array(columns + 1);
  for (let j = 0; j <= rows; j++) {
    let across = 0;
    for (let i = 0; i <= columns; i++) {
      const p = paths[i](j / rows);
      if (i) across += distance(p, last[i - 1]);
      if (j) lengths[i] += distance(p, last[i]);
      last[i] = p;
      const n = shade.length;
      positions.push(p[0], 620 - p[1], p[2]);
      uv.push(direction * (p[4] ?? across), lengths[i]);
      shade.push(p[3]);
      if (i && j)
        indices.push(n - columns - 2, n - 1, n, n - columns - 2, n, n - columns - 1);
      if (i && j && i % 2 === 0 && j % 2 === 0) {
        const above = n - 2 * (columns + 1);
        coarse.push(above - 2, n - 2, n, above - 2, n, above);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(winding > 0 ? indices : indices.reverse());
  geometry.userData.coarse = new T.Uint16BufferAttribute(winding > 0 ? coarse : coarse.reverse(), 1);
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("shade", new T.Float32BufferAttribute(shade, 1));
  geometry.computeVertexNormals();
  return geometry;
}

function neck(u, face) {
  const a = u * PI / 2, c = cos(a);
  return [179 * sin(a), 131 + (face > 0 ? 111 : 12) * c ** 1.55, 157 * c];
}

// Sections from centre front/back to side, then from underarm to shoulder.
const chest = [[0, 530, 184], [87, 530, 182], [165, 530, 175],
  [235, 530, 158], [287, 530, 128], [311, 530, 74], [317, 530, 0]];
const armhole = [chest[6], [323, 441, 85], [356, 365, 127],
  [396, 317, 93], [416, 300, 0]];
const shoulder = [
  [[0, 267, 176], [51, 257, 173], [105, 228, 163], [156, 202, 148],
    [189, 184, 132], [209, 173, 114], [223, 165, 95], [235, 160, 76],
    [242, 157, 54], [247, 155, 28], [249, 154, 0]],
  [[0, 323, 187], [71, 316, 184], [135, 299, 177], [192, 273, 166],
    [237, 250, 150], [267, 235, 134], [286, 224, 118], [305, 211, 100],
    [322, 201, 77], [333, 195, 43], [337, 193, 0]],
  [[0, 405, 188], [83, 400, 186], [159, 386, 179], [224, 365, 166],
    [267, 343, 151], [295, 323, 124], [314, 308, 108], [341, 285, 116],
    [366, 261, 98], [383, 246, 59], [388, 242, 0]],
  [[0, 479, 186], [85, 477, 184], [165, 469, 177], [234, 454, 161],
    [281, 437, 138], [302, 423, 105], [314, 401, 75], [334, 361, 110],
    [365, 319, 117], [396, 283, 79], [408, 275, 0]],
];

function yoke(u, side, face) {
  const top = neck(u, face);
  const edge = u < 0.6 ? spline(chest, u * 10) : spline(armhole, u * 10 - 6);
  const rows = shoulder.map((line, i) => {
    const p = spline(line, u * 10);
    if (face < 0) p[1] -= [81, 49, 21, 6][i] * cos(u * PI / 2) ** 2;
    return p;
  });
  const line = [top, ...rows, edge];
  return (v) => {
    const [x, y, z] = spline(line, v * 5);
    const join = smoothstep(u, 0.52, 0.65) * bell((v - 1) * 23);
    const neckShadow = exp(-v * 13);
    return drape([x, y, z, 1 - 0.32 * neckShadow - 0.13 * join], side, face);
  };
}

// Tuck a little fabric into each side seam and let the folds fall away
// from the armholes. Both halves meet at the centre without a mirror seam.
function drape([x, y, z, shade], side, face) {
  const s = side * lerp(1, face, smoothstep(z, 0, 100));
  const fall = smoothstep(y, 242, 400);
  const ripple =
    13 * crease((x - 319 + (y - 300) * 0.22) / 17) * bell((y - 426) / 173) +
    10 * crease((x - 263 + (y - 670) * 0.35) / 25) * bell((y - 650) / 180) +
    12 * crease((x - 277 + (y - 960) * (0.18 + s * 0.07)) / 28) * bell((y - 1000) / 198) +
    8 * crease((y - 1160 + (x - 285) * 0.42) / 16) * bell((x - 316) / 56) +
    4 * sin(x * 0.041 + y * 0.009 + s) + 2 * cos(x * 0.086 - y * 0.014);
  const fold = ripple * smoothstep(x, 12, 208) * smoothstep(y, 242, 316);
  const edge = 1 - smoothstep(z, 0, 108);
  const pit = bell((x - 322) / 45) * bell((y - 553) / 185) * fall;
  return [
    side * (x + edge * fold * 0.46),
    y + smoothstep(x, 0, 150) * fall * (2 * sin(x * 0.032 + s) + 1.3 * sin(x * 0.079 + y * 0.03)),
    face * (z + fold * smoothstep(z, 0, 112)),
    shade * (1 - 0.37 * pit - 0.09 * edge * fall) * (1 + Math.min(fold, 0) * 0.009),
  ];
}

// The last sections of the hem and each cuff roll back into the lining.
const waist = [732, 322, 176, 0.88];
const upper = [[530, 317, 184, 1], [616, 318, 180, 1], [696, 322, 178, 1],
  [724, 324, 178, 1], waist];
const lower = [waist, [744, 325, 178, 1], [811, 331, 181, 1],
  [947, 345, 189, 1], [1078, 356, 195, 1], [1170, 358, 194, 1],
  [1202, 356, 189, 0.98], [1216, 350, 184, 0.95], [1222, 336, 173, 0.87],
  [1214, 326, 163, 0.56], [1196, 325, 160, 0.35]];

function body(u, sections, side, face) {
  const [x, , z] = spline(chest, u * 6);
  return (v) => {
    const [y, w, depth, shade] = spline(sections, v * (sections.length - 1));
    const hem = 11 * u ** 4 * smoothstep(y, 1160, 1222);
    return drape([x * w / 317, y - hem, z * depth / 184, shade], side, face);
  };
}

// Sleeve sections give the height, distance from centre, width, depth,
// forward swing and local occlusion. The elbow sits behind the wrist.
const sleeve = [
  [498, 390, 77, 127, 0, 1], [589, 411, 96, 128, -11, 1],
  [688, 433, 109, 124, -24, 1], [786, 452, 107, 118, -31, 1],
  [933, 478, 103, 113, -16, 1], [1055, 497, 98, 108, 12, 1],
  [1123, 505, 95, 102, 39, 1], [1154, 505, 89, 97, 50, 0.97],
  [1173, 504, 85, 90, 53, 0.94], [1180, 503, 80, 85, 54, 0.79],
  [1188, 503, 81, 86, 55, 0.97], [1214, 503, 80, 85, 58, 1],
  [1225, 503, 74, 79, 58, 0.95], [1224, 503, 63, 67, 58, 0.72],
  [1210, 503, 57, 61, 58, 0.44], [1179, 503, 57, 60, 54, 0.26],
];

function arm(u, side, face) {
  const a = u * PI;
  const sections = sleeve.map(([y, x, w, d, z, shade], i) => [
    x - w * cos(a), y + ([73, 29, 9][i] ?? 0) * cos(a), d * sin(a), shade, z,
  ]);
  sections.unshift([...spline(armhole, u * 4), 0.86, 0]);
  return (v) => {
    const along = v * sleeve.length;
    return gather(spline(sections, along), a, along, side, face);
  };
}

function gather([x, y, z, shade, swing], a, along, side, face) {
  const fall = smoothstep(along, 0, 1.3);
  const bunch = 1 - smoothstep(y, 1150, 1184);
  const phase = a * face + side;
  const fold = (
    4 * sin(a * 7 + sin(y * 0.012) + side) +
    11 * crease((y - 700 - (x - 415) * 0.96 + 9 * side) / 23) * bell((x - 405) / 79) +
    8 * crease((y - 774 + (x - 438) * 0.59) / 20) * bell((x - 422) / 88) +
    7 * crease((y - 887 + 31 * cos(a) + 32 * side) / 28) +
    6 * crease((y - 1082 + 23 * cos(2 * a + side)) / 17) +
    8 * crease((y - 1147 + 11 * sin(phase * 3)) / 13)
  ) * fall * bunch * (0.32 + 0.68 * sin(a));
  const pit = bell((x - 315) / 88) * bell((y - 558) / 211);
  const p = drape([x, y, z, shade], side, face);
  return [
    lerp(p[0], side * (x - fold * cos(a)), fall),
    lerp(p[1], y + 3 * sin(a * 4 + side) * bunch, fall),
    lerp(p[2], face * (z + fold * sin(a)) + swing, fall),
    lerp(p[3], shade * (1 - pit * 0.59) * (1 + Math.min(fold, 0) * 0.012), fall),
    // Keep the grain running down the sleeve as the fabric gathers.
    (1 - a / PI) * lerp(369, 282, smoothstep(y, 690, 1180)),
  ];
}

function collar(u, side, face) {
  const a = u * PI / 2, c = cos(a);
  const [x, y, z] = neck(u, face);
  const rim = 55 + (face > 0 ? 55 : -41) * c * (1 + 0.48 * sin(a) ** 2);
  const line = [
    [y, 179, 157, 0.81], [y - 14, 182, 161, 0.94],
    [lerp(y, rim, 0.55), 177, 157, 1], [rim + 18, 168, 149, 1],
    [rim + 4, 160, 145, 1.07], [rim, 148, 135, 1.08],
    [rim + 11, 138, 123, 0.89], [rim + 39, 137, 122, 0.66],
    [y + 27, 149, 132, 0.34],
  ];
  return (v) => {
    const [height, w, d, shade] = spline(line, v * 8);
    return [side * x * w / 179, height, face * z * d / 157, shade];
  };
}

export function cutFleece(add) {
  for (const side of [-1, 1]) {
    for (const face of [-1, 1]) {
      const outward = side * face;
      add(0, panel(80, 52, (u) => yoke(u, side, face), outward, side));
      add(0, panel(48, 32, (u) => body(u, upper, side, face), outward, side));
      add(1, panel(48, 80, (u) => body(u, lower, side, face), outward, side));
      add(2, panel(32, 128, (u) => arm(1 - u, side, face), -outward, face));
      add(3, panel(80, 40, (u) => collar(u, side, face), -outward, side));
    }
  }
}

// Project the unposed right chest once. Interpolate depth inside each
// triangle so every trim point can sit directly against the curved cloth.
function depthMap(panels) {
  const width = 315, height = 630;
  const grid = new Float32Array(width * height);
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (const { geometry } of panels) {
    const points = geometry.attributes.position, indices = geometry.index.array;
    for (let i = 0; i < indices.length; i += 3) {
      a.fromBufferAttribute(points, indices[i]);
      b.fromBufferAttribute(points, indices[i + 1]);
      c.fromBufferAttribute(points, indices[i + 2]);
      if (Math.max(a.x, b.x, c.x) <= 0 || Math.max(a.z, b.z, c.z) <= 0) continue;
      const left = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x)));
      const right = Math.min(width - 1, Math.max(a.x, b.x, c.x));
      const top = Math.ceil(620 - Math.max(a.y, b.y, c.y));
      const bottom = Math.min(height - 1, 620 - Math.min(a.y, b.y, c.y));
      b.sub(a);
      c.sub(a);
      const det = b.x * c.y - b.y * c.x;
      if (!det) continue;
      for (let y = top; y <= bottom; y++) {
        for (let x = left; x <= right; x++) {
          const dx = x - a.x, dy = 620 - y - a.y;
          const u = (dx * c.y - dy * c.x) / det;
          const v = (dy * b.x - dx * b.y) / det;
          if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue;
          const pixel = y * width + x;
          grid[pixel] = Math.max(grid[pixel], a.z + u * b.z + v * c.z);
        }
      }
    }
  }
  return (x, y) => grid[Math.round(y) * width + Math.round(x)];
}

export function fitPocket(panels, add) {
  const depth = depthMap(panels);
  const zipY = (x) => 403 + (x - 100) * 0.024;
  const patchDepth = (x, y) =>
    depth(x, y) + 17 + 1.8 * sin(x * 0.071 + y * 0.06) -
    5 * bell((y - zipY(x)) / 9);
  add(4, panel(48, 52, (u) => (v) => {
    const y = 347 + v * 271 + 4 * u;
    const edge = Math.min(u * 226, (1 - u) * 226, v * 271, (1 - v) * 271);
    const corner = 24 * Math.max(0, 1 - Math.min(v, 1 - v) * 9) ** 2;
    const x = lerp(74 + v * 6 + corner, 301 - v * 9 - corner, u) + 1.4 * sin(v * 10);
    const roll = 1 - smoothstep(edge, 0, 13);
    return [x, y, patchDepth(x, y) - 24 * roll, 1 - 0.27 * roll - 0.33 * bell((y - zipY(x)) / 10)];
  }));
  return {
    front: (y) => new T.Vector3(0, 620 - y, depth(0, y) - 2),
    pocket: (x) => new T.Vector3(x, 620 - zipY(x), patchDepth(x, zipY(x))),
  };
}
