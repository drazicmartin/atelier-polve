import test from "node:test";
import assert from "node:assert/strict";
import { chartDays, filterOrders, ordersCsv, parseOrder } from "./admin-data.mjs";

const order = parseOrder({
  id: "abcdef12-3456",
  email: "+client@example.com",
  status: "Payée",
  date: "2026-03-28T23:15:00Z",
  items: JSON.stringify([
    { size: "XL", colors: [0, 1, 2, 3, 4] },
    { size: "M", colors: [5, 6, 7, 0, 1] },
  ]),
  shipping: JSON.stringify({
    name: ' =1;"test"',
    address: { city: "Orléans", postal_code: "45000", line1: "Adresse privée" },
  }),
});
const data = { orders: [order], today: "2026-04-04" };

test("Période inclusive à Paris et jours sans visite, y compris au changement d’heure", () => {
  const first = { day: "2026-03-29", visitors: 3, clicks: 4 };
  const chart = chartDays({ ...data, days: [first], period: 7 });
  assert.equal(order.day, first.day);
  assert.equal(chart.length, 7);
  assert.deepEqual(chart[0], first);
  assert.deepEqual(chart.at(-1), { day: data.today, visitors: 0, clicks: 0 });
  assert.deepEqual(filterOrders(data, { period: 7 }), [order]);
  const tomorrow = { ...data, today: "2026-04-05" };
  assert.deepEqual(filterOrders(tomorrow, { period: 7 }), []);
  assert.deepEqual(filterOrders(tomorrow, {}), [order]);
});

test("Recherche sans accents, taille exacte et état combinés", () => {
  for (const query of ["#ABCDEF12", " ecru ", "Orleans", "45000", "Col Chocolat"]) {
    assert.deepEqual(filterOrders(data, { query, size: "M", status: "Payée" }), [order]);
  }
  assert.deepEqual(filterOrders(data, { size: "L" }), []);
  assert.deepEqual(filterOrders(data, { status: "Démo" }), []);
});

test("CSV français, une ligne par pièce, valeurs littérales et adresse omise", () => {
  const csv = ordersCsv([order]);
  const [head, first, second] = csv.split("\r\n");
  assert.match(head, /^\uFEFF"Commande"/);
  assert.ok(first.includes(`"' =1;""test""";"'+client@example.com"`));
  assert.ok(first.endsWith('"1";"XL";"Écru";"Sable";"Cognac";"Chocolat";"Sauge"'));
  assert.ok(second.endsWith('"2";"M";"Forêt";"Marine";"Bordeaux";"Écru";"Sable"'));
  assert.doesNotMatch(csv, /Adresse privée/);
});

test("Les couleurs de la capuche ont leurs propres colonnes dans un export mixte", () => {
  const hood = { product: "capuche", size: "Ville", colors: [17, 9, 18] };
  const mixed = parseOrder({ ...order, shipping: null, items: JSON.stringify([order.items[0], hood]) });
  assert.deepEqual(filterOrders({ orders: [mixed] }, { size: "Ville", query: "capuche" }), [mixed]);
  const [head, fleece, last] = ordersCsv([mixed]).split("\r\n");
  assert.ok(head.endsWith('"Poche";"Capuche extérieure";"Cache-nez";"Tour de cou"'));
  assert.ok(fleece.endsWith('"Sauge";"";"";""'));
  assert.ok(last.endsWith('"La Capuche";"2";"Ville";"";"";"";"";"";"Eucalyptus";"Blanc cassé";"Vert forêt"'));
});
