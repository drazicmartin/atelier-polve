import test from "node:test";
import assert from "node:assert/strict";
import { poses, pinPosition, localPoint, draft, editorLink } from "./static/outfit.mjs";
import { valid, total } from "./static/product.mjs";

const fleece = { product: "polaire", colors: [9, 8, 8, 17, 8], size: "M" };
const hood = { product: "capuche", colors: [9, 17, 8], size: "XL avec casque" };
const query = (href) => new URL(href, "https://example.test/").searchParams;

test("Les choix des deux pièces suivent le passage entre les trois configurateurs", () => {
  const params = new URLSearchParams("modele=2");
  const solo = query(editorLink("capuche", [fleece, hood], params));
  const edited = draft(solo, "capuche", []);
  assert.deepEqual(edited, hood);
  edited.colors[1] = 12;
  const pair = query(editorLink("ensemble", [edited], solo));
  assert.equal(pair.get("modele"), "2");
  const items = ["polaire", "capuche"].map((id) => draft(pair, id, []));
  assert.deepEqual(items, [fleece, { ...hood, colors: [9, 12, 8] }]);
  assert.ok(items.every((item) => valid(item)));
  assert.equal(total(items), 228);
});

test("Une composition reste modifiable sans taille et ignore les paramètres invalides", () => {
  const params = new URLSearchParams("capuche=9,11,12&capuche-taille=M&polaire=9,8,2");
  assert.deepEqual(draft(params, "capuche", hood.colors), {
    product: "capuche", colors: [9, 11, 12], size: "",
  });
  const result = draft(params, "polaire", fleece.colors);
  assert.deepEqual(result.colors, fleece.colors);
  assert.notEqual(result.colors, fleece.colors);
  assert.equal(result.size, "");
});

test("Les repères des deux vues correspondent aux coordonnées de sélection du tissu", () => {
  for (const pose of [...poses.worn, ...poses.separate]) {
    const [u, v] = pinPosition(pose, [37.4, 36.2]);
    const [x, y] = localPoint(pose, u / 100, v / 100);
    assert.ok(Math.abs(x * 1254 - (626 - 0.126 * 1310)) < 0.001);
    assert.ok(Math.abs(y * 1254 - (620 - 0.138 * 1310)) < 0.001);
  }
  assert.ok(!valid({ product: "ensemble", colors: [...fleece.colors, ...hood.colors], size: "M" }));
});
