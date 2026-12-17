import { palette } from "./product.mjs";
const image = new Image(),
  N = 1254,
  map = new Uint8Array(N * N),
  light = new Float32Array(N * N);
let base;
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
    if (
      (Math.abs(x - 626) < (y < 120 ? 0 : y < 197 ? 22 : 9) &&
        y < 492 &&
        g < 156) ||
      (x > 709 && x < 915 && y > 397 && y < 416 && b < 58 && g > 90)
    )
      continue;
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
    const l = r * 0.33 + g * 0.55 + b * 0.12;
    light[i] = zone ? (l - 82) * 1.12 : (l - 229) * 1.55;
  }
});
export function zoneAt(x, y) {
  return map[Math.floor(y * N) * N + Math.floor(x * N)] - 1;
}
export function paint(canvas, colors) {
  if (!base) return;
  const rgb = colors.map((c) =>
    palette[c]
      .slice(1)
      .match(/../g)
      .map((h) => parseInt(h, 16)),
  );
  const out = new ImageData(new Uint8ClampedArray(base.data), N, N);
  for (let i = 0; i < map.length; i++) {
    let z = map[i] - 1;
    if (z < 0 || (!z && !colors[z])) continue;
    const target = rgb[z],
      delta = light[i] * (z ? (colors[z] === 0 ? 0.56 : 0.89) : 1.28);
    for (let k = 0; k < 3; k++)
      out.data[i * 4 + k] = target[k] + delta * (target[k] < 60 ? 0.68 : 1);
  }
  canvas.getContext("2d").putImageData(out, 0, 0);
}
