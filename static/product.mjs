export const parts = ["Haut", "Bas", "Manches", "Col", "Poche"],
  sizes = ["XS", "S", "M", "L", "XL", "XXL"],
  price = 149;

// IDs are stored in carts and orders. Keep retired shades for past designs.
const fabrics = [
  ["Écru", "#f3e7d8"],
  ["Sable", "#cbb295"],
  ["Cognac", "#a5562d"],
  ["Chocolat", "#4b3127"],
  ["Sauge", "#89917a"],
  ["Forêt", "#2e4a40"],
  ["Marine", "#20293b"],
  ["Bordeaux", "#762c38"],
  ["Camel", "#945233"],
  ["Blanc cassé", "#cfcabe"],
  ["Beige", "#ab9589"],
  ["Rose", "#d7a09d"],
  ["Canard", "#063a54"],
  ["Lie de vin", "#65283a"],
  ["Rouge", "#891822"],
  ["Marron", "#3a312d"],
  ["Noir", "#202020"],
  ["Eucalyptus", "#4b6355"],
  ["Vert forêt", "#123430"],
];

// Swatch order from the Couleur selector, sampled 2026-12-19.
// https://les-coupons-de-saint-pierre.fr/products/lainage-bouclette-envers-polaire-camel
export const available = [9, 10, 11, 8, 12, 13, 14, 15, 6, 16, 17, 18],
  shades = fabrics.map(([name]) => name),
  palette = fabrics.map(([, hex]) => hex);

export function valid(x, original) {
  return (
    sizes.includes(x?.size) &&
    Array.isArray(x.colors) &&
    x.colors.length === parts.length &&
    x.colors.every((c, i) => available.includes(c) ||
      (original && c === original.colors[i]))
  );
}
export function description(x) {
  return [x.size, ...parts.map((p, i) => p + " " + shades[x.colors[i]])].join(
    " · ",
  );
}
