import { description } from "./product.mjs";
const stats = document.querySelector("#stats");
function add(parent, tag, value = "") {
  const e = document.createElement(tag);
  e.textContent = value;
  parent.append(e);
  return e;
}
function table(title, headers, rows) {
  add(stats, "h2", title);
  if (!rows.length) return add(stats, "p", "Aucune donnée pour le moment.");
  const t = add(stats, "table"),
    head = add(t, "tr");
  headers.forEach((h) => add(head, "th", h));
  rows.forEach((row) => {
    const tr = add(t, "tr");
    row.forEach((v) => add(tr, "td", v));
  });
}
document.querySelector("form").onsubmit = async (e) => {
  e.preventDefault();
  stats.replaceChildren();
  const input = document.querySelector("input");
  const r = await fetch("/stats", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: input.value }),
  });
  input.value = "";
  const data = await r.json();
  if (!r.ok) return add(stats, "p", data.error);
  e.target.hidden = true;
  add(stats, "button", "Fermer la session").onclick = () => location.reload();
  add(
    stats,
    "p",
    "Audience consentie sur 90 jours, heure de Paris. Les jours sans visite mesurée sont omis.",
  );
  table(
    "Visites par jour",
    ["Jour", "Visiteurs uniques", "Clics"],
    data.days.map(Object.values),
  );
  table(
    "Pages et fenêtres",
    ["Page", "Vues", "Secondes par vue"],
    data.pages.map(Object.values),
  );
  table(
    "Préférences produit",
    ["Modèle", "Vues", "Ajouts au panier", "Pièces payées"],
    [
      [
        "La Polaire",
        data.pages.find((x) => x.page === "La Polaire")?.views || 0,
        data.actions.find((x) => x.action === "Ajout validé")?.n || 0,
        data.orders.reduce(
          (n, x) => n + (x.status === "Payée" ? JSON.parse(x.items).length : 0),
          0,
        ),
      ],
    ],
  );
  table(
    "Commandes",
    ["Date", "État", "Client et livraison", "Composition"],
    data.orders.map((o) => [
      o.date.slice(0, 10) + " · " + o.id.slice(0, 8),
      o.status,
      o.email + " " + (o.shipping || ""),
      JSON.parse(o.items).map(description).join(" / "),
    ]),
  );
  table(
    "Clics et couleurs",
    ["Action", "Total"],
    data.actions.map(Object.values),
  );
  table(
    "500 dernières interactions",
    ["Date", "Visiteur", "Page", "Action"],
    data.events.map((x) => [
      new Date(x.stamp).toLocaleString("fr-FR", { timeZone: "Europe/Paris" }),
      x.visitor,
      x.page,
      x.action,
    ]),
  );
};
