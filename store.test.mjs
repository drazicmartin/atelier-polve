import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { available, shades, palette, valid, total, description } from "./static/product.mjs";

const hood = { product: "capuche", size: "Ville", colors: [9, 10, 8] };

test("Les douze coloris du sélecteur fournisseur sont disponibles sur chaque zone", () => {
  assert.deepEqual(available.map((id) => shades[id]), [
    "Blanc cassé", "Beige", "Rose", "Camel", "Canard", "Lie de vin",
    "Rouge", "Marron", "Marine", "Noir", "Eucalyptus", "Vert forêt",
  ]);
  for (const id of available) {
    assert.match(palette[id], /^#[a-f0-9]{6}$/);
    assert.ok(valid({ size: "M", colors: Array(5).fill(id) }));
    assert.ok(valid({ ...hood, colors: Array(3).fill(id) }));
  }
});

test("La capuche a trois zones indépendantes et deux versions", () => {
  assert.equal(description(hood),
    "La Capuche · Ville · Capuche extérieure Blanc cassé · Cache-nez Beige · Tour de cou Camel");
  assert.equal(total([hood, { size: "M", colors: [9, 8, 8, 8, 8] }]), 228);
  assert.ok(valid({ ...hood, size: "XL avec casque" }));
  for (const change of [{ size: "S" }, { product: "inconnu" }, { product: null },
    { colors: [9, 8] }, { colors: [9, 8, 8, 8, 8] }, { colors: [9, 1, 8] }])
    assert.equal(valid({ ...hood, ...change }), false);
});

test("Parcours invité, compte, contrôle du panier et statistiques", async (t) => {
  const password = randomUUID(),
    email = "demo@example.com";
  const child = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      PORT: "3035",
      DB: ":memory:",
      ADMIN_PASSWORD: password,
      STRIPE_SECRET_KEY: "",
      PUBLIC_URL: "http://localhost:3035",
    },
    stdio: "inherit",
  });
  t.after(() => child.kill());
  let cookie = "";
  const call = (path, data) =>
    fetch("http://127.0.0.1:3035/" + path, {
      method: data ? "POST" : "GET",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  for (let i = 0; i < 60; i++) {
    try {
      await call("me");
      break;
    } catch {
      await wait(100);
    }
  }
  const items = [{ size: "L", colors: [9, 8, 12, 17, 18] }];
  assert.equal((await call("checkout", { email,
    items: [{ size: "L", colors: [0, 1, 2, 3, 4] }] })).status, 400);
  assert.equal(
    (await call("checkout", { email, items: [{ ...items[0], colors: [77] }] }))
      .status,
    400,
  );
  assert.equal((await call("checkout", { email, items })).status, 200);
  const auth = await call("auth", { email, password, create: true });
  cookie = auth.headers.get("set-cookie").split(";")[0];
  assert.equal((await call("checkout", { items })).status, 200);
  assert.equal((await (await call("me")).json()).orders.length, 1);
  await call("logout", {});
  assert.equal((await (await call("me")).json()).orders.length, 0);
  assert.equal((await call("auth", { email, password })).status, 200);
  assert.equal((await call("stats", { password: "xyz" })).status, 403);
  const visitor = randomUUID();
  for (const action of ["Vue", "Zone Col"])
    await call("event", { visitor, action, page: "La Polaire", seconds: 2 });
  const stats = await (await call("stats", { password })).json();
  assert.equal(stats.days[0].visitors, 1);
  assert.equal(stats.pages[0].avg, 4);
  assert.equal(stats.orders.length, 2);
  assert.equal((await call("webhook", {})).status, 400);

  await t.test("Filtre admin, avant et après connexion, sans modifier les commandes", async () => {
    const admin = randomUUID();
    const event = { page: "La Polaire", action: "Vue", seconds: 8 };
    await call("event", { ...event, visitor: admin });
    await call("event", { ...event, visitor: admin, action: "Ajout validé" });

    const denied = await call("stats", { password: "wrong", visitor: admin });
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get("set-cookie"), null);
    assert.equal((await (await call("stats", { password })).json()).events.length, 4);

    const login = await call("stats", { password, visitor: admin, period: 7 });
    const filtered = await login.json();
    assert.equal(filtered.includeAdmin, false);
    assert.equal(filtered.adminViews, 1);
    assert.equal(filtered.period, 7);
    assert.equal(Date.parse(filtered.today) - Date.parse(filtered.start), 6 * 86400000);
    for (const key of ["days", "pages", "actions", "events", "orders"])
      assert.deepEqual(filtered[key], stats[key]);

    // A new analytics ID can appear if consent is first granted after login.
    cookie = "other=1; " + login.headers.get("set-cookie").split(";")[0];
    assert.equal((await call("stats", {})).status, 403);
    await call("event", { ...event, page: "Accueil", visitor: randomUUID() });
    cookie = "";
    const clean = await (await call("stats", { password })).json();
    assert.deepEqual(clean, { ...stats, adminViews: 2 });
    const all = await (await call("stats", { password, includeAdmin: true })).json();
    assert.equal(all.days[0].visitors, 3);
    assert.equal(all.days[0].clicks, 2);
    assert.equal(all.pages.length, 2);
    assert.equal(all.actions.length, 2);
    assert.equal(all.events.length, 5);
    assert.deepEqual(all.orders, stats.orders);
    assert.equal((await call("stats", { password, period: 0 })).status, 400);
    assert.equal((await call("stats", { password, includeAdmin: "false" })).status, 400);
  });

  await t.test("Modification et annulation depuis l’atelier", async () => {
    const order = stats.orders[0];
    const path = "admin/orders/" + order.id;
    const item = { size: "XL", colors: [11, 13, 14, 6, 16] };
    const edit = { password, previous: items, status: order.status, action: "edit", index: 0, item };
    assert.equal((await call(path, { ...edit, password: "wrong" })).status, 403);
    assert.equal((await call(path, { ...edit, item: { ...item, colors: [0,8,8,8,8] } })).status, 400);
    assert.equal((await call(path, { ...edit, index: 1 })).status, 400);
    assert.deepEqual(JSON.parse((await (await call(path, edit)).json()).items), [item]);
    assert.equal((await call(path, edit)).status, 409);
    const cancel = { ...edit, previous: [item], action: "cancel" };
    assert.equal((await (await call(path, cancel)).json()).status, "Annulée");
    assert.equal((await call(path, { ...edit, previous: [item], status: "Annulée" })).status, 409);
    const updated = await (await call("stats", { password })).json();
    assert.equal(updated.orders[0].status, "Annulée");
    assert.deepEqual(updated.orders[1], stats.orders[1]);
  });

  await t.test("Panier mixte et modification d’une capuche sans changement de produit", async () => {
    assert.equal((await call("capuche")).status, 200);
    assert.equal((await call("ensemble")).status, 200);
    const previous = [...items, hood];
    const { id } = await (await call("checkout", { email, items: previous })).json();
    const path = "admin/orders/" + id;
    const edit = { password, previous, status: "Démo", action: "edit", index: 1 };
    assert.equal((await call(path, { ...edit, item: items[0] })).status, 400);
    const item = { ...hood, size: "XL avec casque", colors: [17, 9, 18] };
    const saved = await (await call(path, { ...edit, item })).json();
    assert.deepEqual(JSON.parse(saved.items), [...items, item]);
  });
});
