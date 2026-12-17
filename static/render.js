import { palette } from "./product.mjs";
const image = new Image();
export const N = 1254,
  map = new Uint8Array(N * N),
  light = new Uint8Array(N * N);
let base;
// Dye response to the shadows and highlights in the looped pile. The two
// original fabrics are calibrated from the chest and lower front respectively.
export const dyes = palette.map((hex, i) => {
  if (i === 0) return [[234, 219, 205], [0.35, 0.44, 0.55], [0.28, 0.43, 0.52]];
  if (i === 2) return [[114, 43, 10], [1, 0.54, 0.16], [1, 0.81, 0.41]];
  const rgb = hex.slice(1).match(/../g).map((h) => parseInt(h, 16));
  return [
    rgb,
    rgb.map((c) => Math.min(0.9, c * 0.011)),
    rgb.map((c) => Math.min(0.82, (270 - c) * 0.008)),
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
      light[i] = Math.max(0, Math.min(255, 116 + 0.9 * (light[i] - mean) + 0.22 * (mean - 116)));
    }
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
      (y < 250 || x < 310 || x > 932 || y > 1200)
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
    let zone = 0;
    if (r - b > 64 || r < 125) {
      if (y < 260) zone = 3;
      else if (x > 690 && x < 940 && y > 335 && y < 630 && (x < 931 || y < 482))
        zone = 4;
      else if (
        y > 719 &&
        x > 300 - (y - 720) * 0.075 &&
        x < 946 + (y - 720) * 0.077
      )
        zone = 1;
      else zone = 2;
    }
    map[i] = zone + 1;
    light[i] = Math.max(0, Math.min(255, 116 + (zone ? r - 114 : (g - 219) * 2.3)));
  }
  balanceChest();
});
export function zoneAt(x, y) {
  const i = Math.floor(y * N) * N + Math.floor(x * N);
  if (map[i] || !base?.data[4 * i + 3]) return map[i] - 1;
  // Hardware belongs to the panel it is stitched to.
  return x * N >= 710 ? 4 : y * N < 242 ? 3 : 0;
}
export function paint(canvas, colors) {
  if (!base) return;
  const out = new ImageData(new Uint8ClampedArray(base.data), N, N);
  for (let i = 0; i < map.length; i++) {
    const z = map[i] - 1;
    if (z < 0 || colors[z] === (z ? 2 : 0)) continue;
    const dye = dyes[colors[z]], delta = light[i] - 116;
    const slope = dye[delta < 0 ? 1 : 2];
    for (let k = 0; k < 3; k++)
      out.data[i * 4 + k] = dye[0][k] + delta * slope[k];
  }
  canvas.getContext("2d").putImageData(out, 0, 0);
}
