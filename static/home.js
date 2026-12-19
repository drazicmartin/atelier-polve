import { paint, ready } from "./render.js";
import { available, parts, shades } from "./product.mjs";

export const standard = parts.map(() => available[0]);

export async function showcase() {
  const canvas = document.querySelector("#showcase canvas");
  document.querySelector("#caption").textContent = "Lainage bouclette · " + shades[standard[0]];
  await ready;
  paint(canvas, standard);
}
