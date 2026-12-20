import { palette } from "./product.mjs";
import { localPoint, poses } from "./outfit.mjs";
const image = new Image();
export const N = 1254,
  map = new Uint8Array(N * N),
  light = new Uint8Array(N * N);
let base;
const seams = [];
const neighbors = [-N, -1, 1, N];
// Dye response to the shadows and highlights in the looped pile. The two
// original fabrics are calibrated from the chest and lower front respectively.
export const dyes = palette.map((hex, i) => {
  if (i === 0) return [[234, 219, 205], [0.35, 0.44, 0.55], [0.28, 0.43, 0.52]];
  if (i === 2) return [[114, 43, 10], [1, 0.54, 0.16], [1, 0.81, 0.41]];
  const rgb = hex.slice(1).match(/../g).map((h) => parseInt(h, 16));
  // Pale pile has little highlight headroom. Compress both sides of the
  // response together so the curls retain detail without grey pits.
  const pale = Math.max(0, (Math.min(...rgb) - 155) / 55);
  return [
    rgb,
    rgb.map((c) => Math.min(0.9 - 0.46 * pale, c * 0.011)),
    rgb.map((c) => Math.min(0.82 - 0.5 * pale, (270 - c) * 0.008)),
  ];
});

// Separate the broad studio shadows on the écru chest from the much
// smaller curls. A masked box average keeps the neighbouring cognac
// sleeve, zip and pocket out of the exposure estimate.
function balanceChest() {
  const radius = 23;
  const sums = new Uint32Array(N * 785), counts = new Uint32Array(sums.length);
  for (let y = 90; y < 785; y++) {
    let sum = 0, count = 0;
    for (let x = 160; x < 1090; x++) {
      const i = y * N + x;
      if (map[i] === 1) {
        sum += light[i];
        count++;
      }
      sums[i] = sums[i - N] + sum;
      counts[i] = counts[i - N] + count;
    }
  }
  const area = (a, i) => a[i + radius * N + radius] - a[i + radius * N - radius] -
    a[i - radius * N + radius] + a[i - radius * N - radius];
  for (let y = 120; y < 755; y++) {
    for (let x = 190; x < 1060; x++) {
      const i = y * N + x;
      if (map[i] !== 1) continue;
      const mean = area(sums, i) / area(counts, i);
      // Work in the original green channel until after local correction.
      // Compress deep folds gradually instead of clipping the pile flat.
      const detail = 2 * (light[i] - mean);
      const nap = detail < 0 ? detail / (1 - detail / 115) : detail * 1.12;
      light[i] = Math.max(0, Math.min(255, 117 + nap + 0.45 * (mean - 219)));
    }
  }
}
// Trace the gaps between the cuffs and torso, and the narrow strip of
// chest between the pocket and right sleeve in the 1254px reference.
function panel(x, y, r, b) {
  if (y >= 690) {
    const gap = (y - 700) * 0.13;
    if (x < 301 - gap || x > 943 + gap) return 2;
    if (y > 738 || (y > 728 && (x < 307 || x > 940))) return 1;
    return y > 721 && r - b > 0.38 * r ? 1 : 0;
  }
  if (y < 132) return 3;
  if (y > 301 && (x < 205 || x > 1042)) return 2;
  if (y > 325 && (x < 225 || x > 1022)) return 2;
  if (y > 460 && (x < 290 || x > 955)) return 2;
  if (r - b < 0.38 * r && r >= 125) return 0;
  if (y < 253 && x > 434 && x < 815) return 3;
  if (y > 335 && y < 630 && x > 690 && x < 946 - Math.max(0, y - 410) * 0.1)
    return 4;
  if (y > 298 && (x < 320 || x > 934)) return 2;
  return 0;
}

// A stray dark loop in the light cloth can resemble the other fabric.
// Remove small islands without straightening the natural sewn edge.
function cleanPanels(map, top, bottom) {
  const mask = map.slice();
  const votes = new Uint8Array(6);
  for (let y = top; y <= bottom; y++) {
    for (let x = 200; x < 1050; x++) {
      const i = y * N + x, id = mask[i];
      if (!id || (mask[i-1] === id && mask[i+1] === id &&
          mask[i-N] === id && mask[i+N] === id)) continue;
      votes.fill(0);
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++)
          votes[mask[i + dy * N + dx]]++;
      for (let z = 1; z <= 5; z++)
        if (votes[z] >= 17) map[i] = z;
    }
  }
}

// Only mix pixels along a shared fabric edge. The background and metal
// hardware never contribute to the colour, and picking stays unambiguous.
function prepareSeams(map, light, seams) {
  const original = light.slice();
  for (let i = N; i < map.length - N; i++) {
    const id = map[i];
    if (!id || (map[i-1] === id && map[i+1] === id &&
        map[i-N] === id && map[i+N] === id)) continue;
    let total = 0, count = 0, shared = false;
    for (const d of neighbors) {
      if (map[i+d] === id) {
        total += original[i+d];
        count++;
      } else if (map[i+d]) shared = true;
    }
    // At the boundary the source photo contains a mixture of two dyes.
    // Recover the lighting from the interior of this panel instead.
    if (count) light[i] = 0.8 * total / count + 0.2 * original[i];
    if (shared) seams.push(i);
  }
}
image.src = "/polaire.png";
export const ready = image.decode().then(() => {
  const ctx = Object.assign(document.createElement("canvas"), {
    width: N,
    height: N,
  }).getContext("2d");
  ctx.drawImage(image, 0, 0);
  base = ctx.getImageData(0, 0, N, N);
  // Distinguish the two original fabrics at fuzzy edges by chroma.
  for (let i = 0; i < map.length; i++) {
    const x = i % N,
      y = Math.floor(i / N),
      j = i * 4,
      [r, g, b] = [base.data[j], base.data[j + 1], base.data[j + 2]];
    if (
      b >= 244 &&
      r - b < 9 &&
      (x < 460 || x > 790 || y < 145 || y > 1200) &&
      (y < 250 || x < 310 || x > 950 || y > 1200 || (y > 699 && x > 942))
    ) {
      base.data[j + 3] = 0;
      continue;
    }
    // Keep brass and zipper tape out of the dye, including on pale pockets.
    if (
      (y >= 118 && y <= 488 && Math.abs(x - 626) <= 7) ||
      (y >= 118 && y <= 154 && Math.abs(x - 627) <= 10) ||
      (y >= 148 && y <= 196 && Math.abs(Math.hypot(x - 627, y - 172) - 20) < 3) ||
      (x >= 746 && x <= 911 && Math.abs(y - 403 - (x - 746) * 0.029) < 5) ||
      (x >= 710 && x < 755 && Math.abs(y - (x < 725 ? 406 : 402)) < 7)
    ) continue;
    const zone = panel(x, y, r, b);
    // Remove the white studio backdrop from partially covered outer fibres.
    if (zone && b > 80 && (y < 132 || y > 738 || x < 205 || x > 1042 ||
        (y > 695 && (x < 302 || x > 943)))) {
      base.data[j + 3] = 255 * Math.max(0, (244 - b) / 164);
      if (!base.data[j + 3]) continue;
    }
    map[i] = zone + 1;
  }
  cleanPanels(map, 132, 742);
  for (let i = 0; i < map.length; i++) {
    if (map[i]) light[i] = map[i] === 1 ? base.data[4 * i + 1] : Math.min(255, base.data[4 * i] + 2);
  }
  balanceChest();
  prepareSeams(map, light, seams);
});

// Trace the two cords by row so dark piles, brass tips and toggles keep
// their own colours even if both neighbouring fabrics are dyed white.
const cordPath = [
  [736, 380, 874], [800, 380, 872], [845, 379, 870], [915, 384, 862],
  [970, 386, 859], [1000, 381, 863], [1060, 368, 874], [1110, 363, 880],
  [1190, 364, 882], [1235, 365, 882],
];
const opening = [
  [510, 371, 862], [548, 375, 864], [585, 377, 865], [600, 383, 866],
  [630, 384, 847], [642, 385, 843], [660, 373, 847], [670, 382, 848],
  [680, 401, 840], [705, 411, 834], [725, 408, 841], [750, 405, 843],
  [759, 405, 839], [784, 418, 824], [825, 424, 816], [857, 424, 816],
];
function edgeAt(path, y, side) {
  const i = path.findIndex(([row]) => row >= y);
  if (i <= 0) return path[0][side];
  const a = path[i - 1], b = path[i];
  return a[side] + (b[side] - a[side]) * (y - a[0]) / (b[0] - a[0]);
}
function fittings(x, y, r, b) {
  if (y < 716 || y > 1235 || Math.abs(Math.abs(x - 626) - 247) > 46) return false;
  const left = x < 626;
  if (Math.hypot(x - (left ? 380 : 874), y - (left ? 736 : 739)) < 18.5)
    return true;
  if (y < 736) return false;
  const center = edgeAt(cordPath, y, left ? 1 : 2);
  const d = Math.abs(x - center);
  if (y > 1182) return d < 14;
  const dy = Math.abs(y - (left ? 943 : 948));
  if (dy < 28 && Math.hypot(Math.max(0, d - 6), Math.max(0, dy - 14)) < 13) return true;
  return d < 6 || (d < 21 && r < 100 && r - b < 30);
}

function hoodPanel(x, y, r, g) {
  if (y > 856 || (y > 790 && r - g > 0.27 * r)) return 3;
  if (y < 505 || x < 364 || x > 874) return 1;
  // Keep the boundary within one curl of the sewn opening. In that band
  // use the actual pile colour to follow the irregular edge of each loop.
  const top = 510 + 0.00039 * (x - 617) ** 2;
  const inset = Math.min(x - edgeAt(opening, y, 1), edgeAt(opening, y, 2) - x);
  if (inset < -6 || y < top - 6) return 1;
  if (inset < 6 && r > 139) return 1;
  if (y < top + 8 && r - g > 11) return 1;
  return 2;
}

export let hoodFront;
let hoodLoad;
export function loadFront(product) {
  if (product !== "capuche") return ready;
  if (!hoodLoad) {
    const source = new Image();
    source.src = "/capuche.png";
    hoodLoad = source.decode().then(() => {
      const c = document.createElement("canvas");
      c.width = c.height = N;
      const ctx = c.getContext("2d");
      ctx.drawImage(source, 0, 0);
      const base = ctx.getImageData(0, 0, N, N);
      const map = new Uint8Array(N * N), light = new Uint8Array(N * N), seams = [];
      const exposure = new Uint8Array(N * N).fill(255);
      const { data } = base;
      for (let i = 0; i < map.length; i++) {
        const j = i * 4;
        if (!data[j + 3]) continue;
        const x = i % N, y = Math.floor(i / N);
        const r = data[j], g = data[j + 1], b = data[j + 2];
        if (fittings(x, y, r, b)) continue;
        map[i] = hoodPanel(x, y, r, g);
      }
      cleanPanels(map, 490, 861);
      for (let i = 0; i < map.length; i++) {
        const z = map[i];
        if (!z) continue;
        // Normalize the three source fabrics to the same midtone as the
        // fleece. Keep the deeper studio shadows inside the hood.
        const r = data[4 * i], g = data[4 * i + 1];
        if (z === 1 && g < 180) exposure[i] = Math.round(255 * g / 180);
        const value = z === 1 ? 116 + 1.48 * (Math.max(180, g) - 205)
          : z === 2 ? 116 + 0.84 * (g - 102) : 116 + 0.87 * (r - 124);
        light[i] = Math.min(255, Math.max(0, value));
      }
      prepareSeams(map, light, seams);
      hoodFront = { base, map, light, seams, exposure };
    });
  }
  return hoodLoad;
}
export function zoneAt(x, y, product) {
  const i = Math.floor(y * N) * N + Math.floor(x * N);
  if (product === "capuche") {
    if (!hoodFront?.base.data[4 * i + 3]) return -1;
    return Math.max(0, hoodFront.map[i] - 1);
  }
  if (map[i] || !base?.data[4 * i + 3]) return map[i] - 1;
  // Hardware belongs to the panel it is stitched to.
  return x * N >= 710 ? 4 : y * N < 242 ? 3 : 0;
}
function tintPixel(data, offset, dye, delta) {
  const slope = dye[delta < 0 ? 1 : 2];
  for (let k = 0; k < 3; k++)
    data[offset + k] = dye[0][k] + delta * slope[k];
}

// Sample the same patch of pile for every picker button, including pale dyes.
export function swatch(color) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext("2d");
  const tile = ctx.createImageData(96, 96);
  for (let y = 0; y < 96; y++) {
    for (let x = 0; x < 96; x++) {
      const offset = (y * 96 + x) * 4;
      tintPixel(tile.data, offset, dyes[color], light[(930 + y) * N + 570 + x] - 116);
      tile.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(tile, 0, 0);
  return canvas.toDataURL();
}

export function paint(canvas, colors, product) {
  const front = product === "capuche" ? hoodFront : { base, map, light, seams };
  if (front?.base) paintFront(canvas, colors, front);
}

// Keep the full resolution cutouts so switching between views never
// re-dyes either garment. The hood is drawn last, over the collar.
export function frontView(canvas, items) {
  const pair = items.length === 2;
  const layers = items.map(() => pair
    ? Object.assign(document.createElement("canvas"), { width: N, height: N })
    : canvas);
  const painted = [];
  let pose;
  function draw(layout) {
    let changed = pose !== layout;
    pose = layout;
    items.forEach(({ product, colors }, i) => {
      if (painted[i] === colors.join(",")) return;
      paint(layers[i], colors, product);
      painted[i] = colors.join(",");
      changed = true;
    });
    if (!pair || !changed) return;
    const ctx = canvas.getContext("2d");
    const scale = canvas.width / 1310;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(scale, scale);
    ctx.imageSmoothingQuality = "high";
    layers.forEach((layer, i) => {
      const { x, y, scale: s } = poses[pose][i];
      if (i && pose === "worn") {
        ctx.shadowColor = "#2c130b52";
        ctx.shadowBlur = 12 * scale;
        ctx.shadowOffsetY = 9 * scale;
      }
      ctx.drawImage(layer, 655 + x - 626 * s, 655 - y - 620 * s, N * s, N * s);
    });
    ctx.restore();
  }
  function hit(u, v) {
    if (!pose) return;
    for (let i = items.length - 1; i >= 0; i--) {
      const [x, y] = pair ? localPoint(poses[pose][i], u, v) : [u, v];
      if (x < 0 || y < 0 || x >= 1 || y >= 1) continue;
      const zone = zoneAt(x, y, items[i].product);
      if (zone >= 0) return { index: i, zone };
    }
  }
  return { draw, hit };
}
function paintFront(canvas, colors, { base, map, light, seams, exposure }) {
  const out = new ImageData(new Uint8ClampedArray(base.data), N, N);
  for (let i = 0; i < map.length; i++) {
    const z = map[i] - 1;
    if (z < 0 || (!exposure && colors[z] === (z ? 2 : 0))) continue;
    tintPixel(out.data, i * 4, dyes[colors[z]], light[i] - 116);
    if (exposure && exposure[i] !== 255) {
      for (let k = 0; k < 3; k++) out.data[4 * i + k] *= exposure[i] / 255;
    }
  }
  const blended = new Uint8ClampedArray(seams.length * 3);
  let cursor = 0;
  for (const i of seams) {
    const j = i * 4;
    for (let k = 0; k < 3; k++) {
      const current = out.data[j + k];
      let sum = 0;
      for (const d of neighbors)
        if (map[i+d] && map[i+d] !== map[i])
          sum += out.data[j + d * 4 + k] - current;
      blended[cursor++] = current + sum * 0.16;
    }
  }
  cursor = 0;
  for (const i of seams)
    for (let k = 0; k < 3; k++) out.data[i * 4 + k] = blended[cursor++];
  canvas.getContext("2d").putImageData(out, 0, 0);
}
