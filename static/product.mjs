export const parts = ["Haut", "Bas", "Manches", "Col", "Poche"],
  sizes = ["XS", "S", "M", "L", "XL", "XXL"],
  shades = [
    "Écru",
    "Sable",
    "Cognac",
    "Chocolat",
    "Sauge",
    "Forêt",
    "Marine",
    "Bordeaux",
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
  ],
  price = 149;
export function valid(x) {
  return (
    sizes.includes(x?.size) &&
    Array.isArray(x.colors) &&
    x.colors.length === 5 &&
    x.colors.every((c) => Number.isInteger(c) && shades[c])
  );
}
export function description(x) {
  return [x.size, ...parts.map((p, i) => p + " " + shades[x.colors[i]])].join(
    " · ",
  );
}
