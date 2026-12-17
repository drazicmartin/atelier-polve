import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { randomUUID } from "node:crypto";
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
  const items = [{ size: "L", colors: [0, 1, 2, 3, 4] }];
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
});
