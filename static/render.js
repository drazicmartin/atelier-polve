import { palette } from "./product.mjs";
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
function cleanPanels() {
  const mask = map.slice();
  const votes = new Uint8Array(6);
  for (let y = 132; y <= 742; y++) {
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
function prepareSeams() {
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
  cleanPanels();
  for (let i = 0; i < map.length; i++) {
    if (map[i]) light[i] = map[i] === 1 ? base.data[4 * i + 1] : Math.min(255, base.data[4 * i] + 2);
  }
  balanceChest();
  prepareSeams();
});
// The front render of the 3D hood stores the brightness of each fabric
// in its own RGB channel. The cord and metal fittings keep their RGB values.
const hoodSize = 1310;
let hoodFront, hoodLoad;
export function loadFront(product) {
  if (product !== "capuche") return ready;
  if (!hoodLoad) {
    const source = new Image();
    source.src = "/capuche.png";
    hoodLoad = source.decode().then(() => {
      const c = document.createElement("canvas");
      c.width = c.height = hoodSize;
      const ctx = c.getContext("2d");
      ctx.drawImage(source, 0, 0);
      hoodFront = ctx.getImageData(0, 0, hoodSize, hoodSize).data;
    });
  }
  return hoodLoad;
}
function hoodZone(i) {
  if (!hoodFront?.[i + 3]) return -1;
  const r = hoodFront[i], g = hoodFront[i + 1], b = hoodFront[i + 2];
  if (!g && !b) return 0;
  if (!r && !b) return 1;
  if (!r && !g) return 2;
  return 3;
}
function paintHood(canvas, colors) {
  if (!hoodFront) return;
  const pixels = new Uint8ClampedArray(hoodFront);
  const tints = colors.map((id) => dyes[id][0].map((c) => c / 157));
  for (let i = 0; i < pixels.length; i += 4) {
    const zone = hoodZone(i);
    if (zone < 0 || zone === 3) continue;
    const value = pixels[i + zone];
    for (let k = 0; k < 3; k++) pixels[i + k] = tints[zone][k] * value;
  }
  if (canvas.width !== hoodSize) canvas.width = canvas.height = hoodSize;
  canvas.getContext("2d").putImageData(new ImageData(pixels, hoodSize), 0, 0);
}
export function zoneAt(x, y, product) {
  if (product === "capuche") {
    const zone = hoodZone(4 * (Math.floor(y * hoodSize) * hoodSize + Math.floor(x * hoodSize)));
    return zone === 3 ? 0 : zone;
  }
  const i = Math.floor(y * N) * N + Math.floor(x * N);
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
  if (product === "capuche") return paintHood(canvas, colors);
  if (!base) return;
  const out = new ImageData(new Uint8ClampedArray(base.data), N, N);
  for (let i = 0; i < map.length; i++) {
    const z = map[i] - 1;
    if (z < 0 || colors[z] === (z ? 2 : 0)) continue;
    tintPixel(out.data, i * 4, dyes[colors[z]], light[i] - 116);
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
