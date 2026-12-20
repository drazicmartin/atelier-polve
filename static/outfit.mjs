import { productOf, products, valid } from "./product.mjs";

// Photo and 3D views use the same 1310-unit square. The origin of each
// garment is pixel (626, 620) in its own 1254px front view.
export const poses = {
  single: [{ x: 0, y: 0, scale: 1 }],
  worn: [
    { x: 0, y: -125, scale: 0.74 },
    { x: 0, y: 360, scale: 0.39, depth: 0.46 },
  ],
  separate: [
    { x: -225, y: 0, scale: 0.66 },
    { x: 398, y: 0, scale: 0.51 },
  ],
};

export function pinPosition(pose, [x, y]) {
  return [
    50 + pose.x / 13.1 + (x - 50) * pose.scale,
    50 - pose.y / 13.1 + (y - 50) * pose.scale,
  ];
}

export function localPoint(pose, u, v) {
  return [
    ((u * 1310 - 655 - pose.x) / pose.scale + 626) / 1254,
    ((v * 1310 - 655 + pose.y) / pose.scale + 620) / 1254,
  ];
}

// Keep a draft in links between the three editors. A size can still be
// empty while experimenting with colours. Never trust URL values as HTML.
export function draft(params, product, preset) {
  const { sizes } = productOf({ product });
  const colors = params.get(product)?.split(",").map(Number);
  const size = params.get(product + "-taille");
  return {
    product,
    colors: valid({ product, colors, size: sizes[0] }) ? colors : [...preset],
    size: sizes.includes(size) ? size : "",
  };
}

export function editorLink(target, items, params) {
  const query = new URLSearchParams();
  if (params.has("modele")) query.set("modele", params.get("modele"));
  for (const { id } of products) {
    const item = items.find((x) => x.product === id);
    for (const key of [id, id + "-taille"]) {
      if (params.has(key)) query.set(key, params.get(key));
    }
    if (!item) continue;
    query.set(id, item.colors.join(","));
    if (item.size) query.set(id + "-taille", item.size);
  }
  return "/" + target + "?" + query;
}
