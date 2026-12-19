import { paint, ready } from "./render.js";
import { shades } from "./product.mjs";

export const looks = [
  [9, 8, 8, 8, 8],
  [17, 18, 18, 18, 9],
  [11, 13, 13, 13, 13],
  [9, 6, 6, 6, 12],
  [10, 15, 15, 15, 9],
];

export async function showcase() {
  const stage = document.querySelector("#showcase");
  const caption = document.querySelector("#caption span");
  const pause = document.querySelector("#caption button");
  const names = looks.map((colors) =>
    [...new Set(colors)].map((id) => shades[id]).join(" & "),
  );
  let current = 0,
    timer;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = motion.matches;
  await ready;
  const slides = looks.map((colors, i) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1254;
    paint(canvas, colors);
    canvas.setAttribute("aria-label", names[i]);
    stage.append(canvas);
    return canvas;
  });
  function show(step) {
    current = (current + step + slides.length) % slides.length;
    slides.forEach((canvas, i) => {
      const offset = ((i - current + 7) % 5) - 2;
      canvas.dataset.offset = offset;
      canvas.onclick = () =>
        offset ? show(offset) : document.querySelector("#configure").click();
    });
    caption.textContent = names[current];
    document.querySelector("#configure").href = "/polaire?modele=" + current;
    pause.textContent = paused ? "▶" : "Ⅱ";
    pause.ariaLabel = paused
      ? "Lancer le défilement"
      : "Suspendre le défilement";
    clearTimeout(timer);
    if (!paused) timer = setTimeout(() => show(1), 5200);
  }
  stage
    .querySelectorAll("button")
    .forEach((b) => (b.onclick = () => show(+b.dataset.step)));
  pause.onclick = () => {
    paused = !paused;
    show(0);
  };
  show(0);
}
