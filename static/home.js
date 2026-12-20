import { paint, loadFront } from "./render.js";
import { shades, productOf } from "./product.mjs";

export const looks = {
  polaire: [
    [9, 8, 8, 8, 8],
    [17, 18, 18, 18, 9],
    [11, 13, 13, 13, 13],
    [9, 6, 6, 6, 12],
    [10, 15, 15, 15, 9],
  ],
  capuche: [
    [9, 10, 8],
    [18, 9, 17],
    [11, 9, 13],
    [6, 12, 6],
    [10, 10, 10],
  ],
};

export function showcase() {
  const stage = document.querySelector("#showcase");
  const caption = document.querySelector("#caption span");
  const pause = document.querySelector("#caption button");
  const configure = document.querySelector("#configure");
  const buttons = document.querySelectorAll("#collection button");
  let current = 0, timer, product, slides = [];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = motion.matches;
  async function select(id) {
    if (product === id) return;
    clearTimeout(timer);
    slides.forEach((canvas) => canvas.remove());
    slides = [];
    caption.textContent = "";
    product = id;
    current = 0;
    buttons.forEach((b) => b.ariaPressed = String(b.dataset.product === id));
    document.querySelector("#home h1 span").textContent = productOf({ product }).name;
    configure.firstChild.textContent = "Configurer ma " + id + " ";
    configure.href = "/" + id;
    await loadFront(id);
    if (product !== id) return;
    slides = looks[id].map((colors) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1254;
      paint(canvas, colors, id);
      canvas.ariaLabel = [...new Set(colors)].map((k) => shades[k]).join(" & ");
      stage.append(canvas);
      return canvas;
    });
    show(0);
  }
  function show(step) {
    if (!slides.length) return;
    current = (current + step + slides.length) % slides.length;
    slides.forEach((canvas, i) => {
      const offset = ((i - current + slides.length + 2) % slides.length) - 2;
      canvas.dataset.offset = offset;
      canvas.onclick = () =>
        offset ? show(offset) : document.querySelector("#configure").click();
    });
    caption.textContent = slides[current].ariaLabel;
    configure.href = "/" + product + "?modele=" + current;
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
  buttons.forEach((b) => b.onclick = () => select(b.dataset.product));
  select("polaire");
}
