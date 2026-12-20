import { description, products, productOf, shades } from "./static/product.mjs";

const parisDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" });
const parisTime = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  dateStyle: "short",
  timeStyle: "short",
});
export const date = (value) => parisTime.format(new Date(value));
export const dayLabel = (day) => day.split("-").reverse().join("/");
export const normalize = (text) =>
  text.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export function parseOrder(order) {
  const items = JSON.parse(order.items);
  const shipping = order.shipping ? JSON.parse(order.shipping) : null;
  return {
    ...order,
    items,
    shipping,
    day: parisDate.format(new Date(order.date)),
    search: normalize([
      order.id, order.email, shipping?.name, shipping?.address?.city,
      shipping?.address?.postal_code, ...items.map(description),
    ].join(" ")),
  };
}

// Work in calendar days, including across daylight saving transitions in Paris.
function offsetDay(day, offset) {
  const d = new Date(day);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
export function chartDays({ days, today, period }) {
  const daily = new Map(days.map((row) => [row.day, row]));
  return Array.from({ length: period }, (_, i) => {
    const day = offsetDay(today, i - period + 1);
    return daily.get(day) || { day, visitors: 0, clicks: 0 };
  });
}

export function filterOrders({ orders, today }, { query, status, size, period }) {
  const search = normalize(query || "").replace(/^#/, "");
  const start = period && offsetDay(today, 1 - period);
  return orders.filter((o) =>
    (!start || (o.day >= start && o.day <= today)) &&
    (!status || o.status === status) &&
    (!size || o.items.some((item) => item.size === size)) &&
    (!search || o.search.includes(search)),
  );
}

function csvCell(value) {
  let text = String(value ?? "");
  // Customer-supplied values must stay literal when opened in a spreadsheet.
  if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function ordersCsv(orders) {
  const models = products.filter((p) => orders.some((o) => o.items.some((x) => productOf(x) === p)));
  const parts = models.flatMap((p) => p.parts);
  const rows = [
    ["Commande", "Date (Paris)", "État", "Client", "E-mail", "Modèle", "Pièce", "Taille / version", ...parts],
  ];
  for (const order of orders) {
    order.items.forEach((item, index) => {
      const model = productOf(item);
      rows.push([
        order.id, date(order.date), order.status, order.shipping?.name, order.email,
        model.name, index + 1, item.size, ...parts.map((part) => shades[item.colors[model.parts.indexOf(part)]]),
      ]);
    });
  }
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(";")).join("\r\n");
}
