export const parts = ["Haut", "Bas", "Manches", "Col", "Poche"],
  sizes = ["XS", "S", "M", "L", "XL", "XXL"],
  // Keep old IDs stable for order history. Only Camel (LB/90) is in stock.
  available = [8],
  shades = [
    "Écru",
    "Sable",
    "Cognac",
    "Chocolat",
    "Sauge",
    "Forêt",
    "Marine",
    "Bordeaux",
    "Camel",
  ],
  palette = [
    "#f3e7d8",
    "#cbb295",
    "#a5562d",
    "#4b3127",
    "#89917a",
    "#2e4a40",
    "#263245",
    "#762c38",
    "#995737",
  ],
  price = 149;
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
