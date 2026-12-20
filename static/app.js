import { looks, showcase } from "./home.js";
import {
  products,
  productOf,
  shades,
  palette,
  available,
  total,
  description,
  valid,
} from "./product.mjs";
import { ready, loadFront, zoneAt, paint, swatch } from "./render.js";
const $ = (s) => document.querySelector(s),
  dialog = $("dialog"),
  canvas = $("#model canvas.photo");
const icons = {
  menu: "M2 8H22M2 16H22",
  bag: "M4 7H20L21 22H3ZM8 9V6A4 4 0 0 1 16 6V9",
  user: "M16 7A4 4 0 1 1 8 7A4 4 0 1 1 16 7M4 21A8 7 0 0 1 20 21",
  reset: "M4 5V11H10M4 11A8 8 0 1 1 6 18",
  turn: "M6 14C0 12 1 6 12 6C25 6 25 16 12 16H8M11 13L8 16L11 19",
  zoom: "M17 17L22 22M19 11A8 8 0 1 1 3 11A8 8 0 1 1 19 11M7 11H15M11 7V15",
  hand: "M9 13V4A1.5 1.5 0 0 1 12 4V11V9A1.5 1.5 0 0 1 15 9V12V10A1.5 1.5 0 0 1 18 10V13V12A1.5 1.5 0 0 1 21 12V17Q21 23 14 22Q10 22 8 19L4 14Q3 10 6 12L9 15",
};
document
  .querySelectorAll("i")
  .forEach(
    (el) =>
      (el.innerHTML = `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[el.dataset.icon]}"/></svg>`),
  );
const params = new URLSearchParams(location.search);
const route = products.find((p) => p.id === location.pathname.split("/")[1]);
const home = !route;
const model = route || products[0];
const { id, parts, sizes, name } = model;
const hood = id === "capuche";
const paths = hood ? [
  "M9 28Q7 26 8 20C8 -4 32 -4 32 20Q33 26 31 28H27V17C27 3 13 3 13 17V28Z",
  "M13 18Q20 16 27 18V28H13Z",
  "M9 28H31L34 37H6Z",
] : [
  "M10 8L17 5H23L30 8V22H10Z",
  "M10 22H30V36H10Z",
  "M10 8L5 12L1 34L7 35L10 19ZM30 8L35 12L39 34L33 35L30 19Z",
  "M15 6V2H25V6L20 8Z",
  "M22 13H29V20H22Z",
];
const pos = hood ? [[26, 34], [50, 54], [55, 80]] : [
  [37.4, 36.2],
  [50, 74],
  [15.1, 62.4],
  [57.6, 11.8],
  [64.5, 41.8],
];
const embedded = !home && window.parent !== window && params.has("atelier");
const readOnly = embedded && params.has("lecture");
const presets = looks[id];
const initial = embedded
  ? params.get("atelier").split(",").map(Number)
  : presets[Number(params.get("modele"))] || presets[0];
if (hood) {
  document.body.classList.add("hood");
  canvas.ariaLabel = "Capuche personnalisable";
  $("#fit").textContent = "Version";
  $('[data-do="guide"]').textContent = "Quelle version choisir ?";
  $("#product details p").textContent =
    "Capuche doublée à cordons réglables, cache-nez et tour de cou évasé. Les couleurs affichées sont indicatives.";
}
if (!home) {
  document.title = "Atelier Polvé — " + name;
  $("#product small").textContent = "Modèle N° " + model.number;
  $("#product h1").textContent = name;
  $("#product strong").textContent = model.price + " €";
  const other = products.find((p) => p !== model);
  $("#other").href = "/" + other.id;
  $("#other").textContent = other.name + " →";
}
const design = () => ({ product: id, size, colors: [...colors] });
if (embedded) {
  $("#other").hidden = true;
  $("#pins").hidden = readOnly;
  $("footer").hidden = true;
  $("header").hidden = true;
  $('[data-do="add"]').hidden = true;
  $("#product article p").textContent = "Composition de la commande";
  window.getDesign = design;
}
const picker = $("#picker");
let viewer;
$("#home").hidden = !home;
$("#product").hidden = home;
if (home) {
  document.body.classList.add("landing");
  document.title = "Atelier Polvé — Accueil";
  showcase();
}
function pick(index, x, y) {
  if (readOnly) return;
  zone = index;
  track("Zone " + parts[zone]);
  render();
  $("#zoneName").textContent = parts[zone] + " · " + shades[colors[zone]];
  $("#picker .swatches").innerHTML = $("#colors").innerHTML;
  picker.showPopover();
  const { offsetWidth: w, offsetHeight: h } = picker;
  picker.style.left =
    Math.max(6, Math.min(innerWidth - w - 6, x - w / 2)) + "px";
  picker.style.top =
    Math.max(
      6,
      Math.min(
        innerHeight - h - 6,
        y + h + 24 < innerHeight ? y + 22 : y - h - 22,
      ),
    ) + "px";
  ($("#picker .active") || $("#picker button[data-color]")).focus({ preventScroll: true });
}
const readCart = () => JSON.parse(localStorage.cart || "[]").filter((item) => valid(item));
let colors = [...initial],
  zone = 0,
  size = embedded ? params.get("taille") : "",
  cart = embedded ? [] : readCart(),
  page = home ? "Accueil" : name,
  start = performance.now(),
  me = {};
function track(action = "", seconds = 0) {
  if (embedded || localStorage.measure !== "yes") return;
  const visitor =
    localStorage.visitor || (localStorage.visitor = crypto.randomUUID());
  fetch("/event", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ visitor, page, action, seconds }),
    keepalive: true,
  }).catch(() => {});
}
function tick() {
  const now = performance.now();
  if (start != null) track("", Math.min(60, (now - start) / 1000));
  start = document.hidden ? null : now;
}
function view(p) {
  tick();
  page = p;
  track("Vue");
}
setInterval(tick, 15000);
document.addEventListener("visibilitychange", tick);
window.addEventListener("pagehide", tick);
// A previous product page can be restored from the browser's back cache.
window.addEventListener("pageshow", (e) => {
  if (!embedded && e.persisted) {
    cart = readCart();
    render();
    if (dialog.open && dialog.querySelector("[data-remove], #checkout")) actions.cart();
  }
});
track("Vue");
function render() {
  $("#consent").hidden = embedded || !!localStorage.measure;
  $("#count").textContent = cart.length;
  if (!embedded) localStorage.cart = JSON.stringify(cart);
  if (home) return;
  $("#pins").innerHTML = parts
    .map(
      (p, i) =>
        `<button data-zone="${i}" title="${p}" aria-label="${p}" class="${i === zone ? "active" : ""}" style="left:${pos[i][0]}%;top:${pos[i][1]}%">+</button>`,
    )
    .join("");
  $("#parts").innerHTML = parts
    .map(
      (p, i) =>
        `<button data-zone="${i}" aria-pressed="${i === zone}" class="${i === zone ? "active" : ""}"><svg viewBox="0 0 40 40" stroke="#483a31" fill="none" stroke-linejoin="round">${paths.map((d, k) => `<path d="${d}" fill="${i === k ? "#b18467" : "none"}"/>`).join("")}${hood ? "" : '<path d="M20 8V18M22 15H29"/>'}</svg>${p}</button>`,
    )
    .join("");
  $("#colors").innerHTML = readOnly ? "" : available
    .map(
      (i) =>
        `<button data-color="${i}" aria-pressed="${colors[zone] === i}" class="${colors[zone] === i ? "active" : ""}" style="background-color:${palette[i]};background-image:var(--swatch-${i})" title="${shades[i]}" aria-label="${shades[i]}"></button>`,
    )
    .join("");
  $("#shade").textContent = shades[colors[zone]];
  $("#sizes").innerHTML = sizes
    .map(
      (s) =>
        `<button ${readOnly ? "disabled" : ""} data-size="${s}" aria-pressed="${size === s}" class="${size === s ? "active" : ""}">${s}</button>`,
    )
    .join("");
  if (viewer) viewer.update(colors);
  else paint(canvas, colors, id);
}
render();
if (!home)
  Promise.all([loadFront(id), ready]).then(async () => {
    render();
    if (!readOnly)
      for (const id of available)
        document.body.style.setProperty(`--swatch-${id}`, `url("${swatch(id)}")`);
    try {
      const { createViewer } = await import("./viewer.js");
      viewer = createViewer(canvas, pick, model);
      render();
    } catch (error) {
      console.warn("Aperçu de face", error);
      $("#hint").textContent = readOnly ? "Vue de face" : "Cliquez sur + pour personnaliser";
    }
  });
function modal(title, html) {
  view(title);
  $("#error").textContent = "";
  $("#body").innerHTML = `<h2>${title}</h2>` + html;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
dialog.onclose = () => view(home ? "Accueil" : name);
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close();
};
const btn = (a, t, c = "") =>
  `<button class="${c}" data-do="${a}">${t}</button>`;
const email =
  '<label>Adresse e-mail<input required type="email" name="email" autocomplete="email"></label>';
async function api(path, data) {
  const r = await fetch(
    "/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const result = await r.json();
  if (!r.ok) throw Error(result.error);
  return result;
}
function done(id) {
  cart = [];
  render();
  modal(
    "Commande de démonstration",
    `Référence ${id.slice(0, 8)}. Aucun débit ni envoi ne sera effectué.` +
      btn("close", "Retour à la boutique", "cta"),
  );
}
const actions = {
  close: () => dialog.close(),
  reset() {
    viewer?.reset();
    colors = [...initial];
    if (embedded) size = params.get("taille");
    zone = 0;
    render();
  },
  flip: () => viewer?.flip(),
  zoom() {
    const expanded = $("section").classList.toggle("expanded");
    $('[data-do="zoom"]').title = expanded ? "Réduire" : "Agrandir";
    $('[data-do="zoom"] path').setAttribute(
      "d",
      expanded ? "M4 4L20 20M4 20L20 4" : icons.zoom,
    );
  },
  configure() {
    if (home) $("#configure").click();
    else dialog.close();
  },
  polaire() {
    location.assign("/polaire");
  },
  capuche() {
    location.assign("/capuche");
  },
  home() {
    location.assign("/");
  },
  menu() {
    modal(
      "Atelier Polvé",
      btn("home", "Accueil") +
        btn("polaire", "Personnaliser ma polaire") +
        btn("capuche", "Personnaliser ma capuche") +
        btn("guide", hood ? "Les versions de la capuche" : "Guide des tailles") +
        btn("account", "Mon compte") +
        btn("cart", "Mon panier") +
        btn("privacy", "Confidentialité et cookies"),
    );
  },
  guide() {
    if (hood) return modal(
      "Quelle version choisir ?",
      "<p><b>Ville</b> se porte sans casque, directement sur la tête.</p><p><b>XL avec casque</b> offre plus d’ampleur pour passer par-dessus un casque.</p>",
    );
    modal(
      "Guide des tailles",
      "<p>Mesurez votre tour de poitrine au point le plus large. Entre deux tailles, choisissez la plus grande pour une coupe ample.</p><table><tr><th>Taille</th><th>Tour de poitrine</th></tr>" +
        sizes
          .map(
            (s, i) =>
              `<tr><td>${s}</td><td>${80 + i * 6} à ${86 + i * 6} cm</td></tr>`,
          )
          .join("") +
        "</table><p>Barème indicatif de démonstration.</p>",
    );
  },
  privacy() {
    modal(
      "Confidentialité",
      `<p>Le panier est conservé sur cet appareil. La session de connexion dure sept jours. Les informations de commande servent au traitement de votre achat.</p><p>Avec votre accord, nous enregistrons pendant 90 jours les vues, le temps visible et les clics sur les commandes de la boutique sous un identifiant aléatoire. Aucun texte saisi n’est suivi. Modifiez votre choix ici à tout moment.</p><p>Mesure d’audience ${localStorage.measure === "yes" ? "activée" : "désactivée"}.</p>` +
        btn("yes", "Accepter") +
        btn("no", "Refuser"),
    );
  },
  yes() {
    localStorage.measure = "yes";
    render();
    if (dialog.open) dialog.close();
    else view(page);
  },
  no() {
    localStorage.measure = "no";
    localStorage.removeItem("visitor");
    render();
    dialog.close();
  },
  add() {
    if (!size) {
      $("#warn").textContent = hood ? "Veuillez choisir une version." : "Veuillez choisir une taille.";
      return;
    }
    if (cart.length >= 12) return actions.cart();
    track("Ajout validé");
    cart.push(design());
    render();
    actions.cart();
  },
  cart() {
    modal(
      "Mon panier",
      cart.length
        ? cart
            .map(
              (x, i) =>
                `<div class="item"><canvas width="1254" height="1254"></canvas>${description(x)}<br>${productOf(x).price} €<button class="link" data-remove="${i}">Retirer</button></div>`,
            )
            .join("") +
            `<p>Total · ${total(cart)} €</p>` +
            btn("checkout", "Commander", "cta") +
            btn("close", "Continuer mes achats")
        : "Votre panier est vide." +
            btn("configure", home ? "Découvrir la collection" : "Créer ma " + id, "cta"),
    );
    document.querySelectorAll("dialog canvas").forEach((el, i) => {
      const item = cart[i];
      loadFront(item.product).then(() => paint(el, item.colors, item.product));
    });
  },
  async account() {
    me = await api("me");
    if (!me.email) return actions.login();
    modal(
      "Mon compte",
      '<p id="address"></p>' +
        btn("logout", "Se déconnecter", "link") +
        "<h3>Mes commandes</h3>" +
        (me.orders
          .map(
            (o) =>
              `<div class="item">${o.date.slice(0, 10)} · ${o.status}<br>${JSON.parse(o.items).map(description).join("<br>")}</div>`,
          )
          .join("") || "Aucune commande.") +
        (cart.length ? btn("cart", "Revoir mon panier", "cta") : ""),
    );
    $("#address").textContent = me.email;
  },
  login() {
    auth(false);
  },
  register() {
    auth(true);
  },
  async logout() {
    await api("logout", {});
    dialog.close();
  },
  async checkout() {
    me = await api("me");
    modal(
      "Commander",
      `<p>${total(cart)} € · Livraison en France incluse</p><form id="checkout">${me.email ? '<p id="address"></p>' : "<h3>Continuer sans compte</h3>" + email}<p>${me.demo ? "Démonstration sans débit ni expédition." : "Renseignez votre adresse de livraison sur Stripe."}</p><button class="cta">${me.demo ? "Simuler la commande" : "Payer sur Stripe"}</button></form>` +
        (me.email
          ? ""
          : btn("login", "Se connecter") + btn("register", "Créer un compte")) +
        (!localStorage.measure
          ? "<hr><p>Acceptez-vous la mesure d’audience facultative (clics et durée des visites) ?</p>" +
            btn("privacy", "Gérer mes préférences", "link")
          : ""),
    );
    if (me.email) $("#address").textContent = me.email;
  },
};
function auth(create) {
  modal(
    create ? "Créer un compte" : "Connexion",
    `<form id="auth">${email}<label>Mot de passe (10 caractères minimum)<input type="password" name="password" required minlength="10"></label><button class="cta">${create ? "Créer mon compte" : "Se connecter"}</button></form>` +
      btn(
        create ? "login" : "register",
        create ? "Se connecter" : "Créer un compte",
      ),
  );
  $("#auth").dataset.create = String(create);
}
document.onsubmit = async (e) => {
  e.preventDefault();
  const form = e.target,
    b = form.querySelector("button"),
    data = Object.fromEntries(new FormData(form));
  b.disabled = true;
  try {
    if (form.id === "auth") {
      await api("auth", { ...data, create: form.dataset.create === "true" });
      await actions.account();
    } else {
      const r = await api("checkout", { ...data, items: cart });
      if (r.url) location.assign(r.url);
      else done(r.id);
    }
  } catch (err) {
    $("#error").textContent = err.message;
    b.disabled = false;
  }
};
document.onclick = async (e) => {
  if (e.target === canvas) {
    const z = zoneAt(
      e.offsetX / canvas.clientWidth,
      e.offsetY / canvas.clientHeight,
      id,
    );
    if (z >= 0) pick(z, e.clientX, e.clientY);
    return;
  }
  const b = e.target.closest("button,summary");
  if (!b) return;
  const d = b.dataset;
  if (d.zone && b.closest("#pins")) {
    const rect = b.getBoundingClientRect();
    return pick(
      +d.zone,
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
  }
  if (d.zone) {
    zone = +d.zone;
    track("Zone " + parts[zone]);
  } else if (d.color) {
    picker.hidePopover();
    colors[zone] = +d.color;
    track(parts[zone] + " · " + shades[d.color]);
  } else if (d.size) {
    size = d.size;
    $("#warn").textContent = "";
    track("Taille " + size);
  } else if (d.remove) {
    cart.splice(+d.remove, 1);
    track("Retrait");
    actions.cart();
  } else {
    if (d.do === "add" && size && cart.length < 12) return actions.add();
    track(b.title || b.ariaLabel || b.textContent.trim());
    try {
      if (d.do) await actions[d.do]();
    } catch (err) {
      modal("Erreur", "Service momentanément indisponible.");
    }
    return;
  }
  render();
};
document.addEventListener("keydown", (e) => {
  if (
    e.key === "Escape" &&
    !dialog.open &&
    !picker.matches(":popover-open") &&
    $("section.expanded")
  )
    actions.zoom();
});
window.addEventListener("resize", () => picker.hidePopover());
if (!embedded && params.has("cancel")) actions.cart();
if (!embedded && params.has("order")) {
  const id = params.get("order");
  modal("Vérification du paiement", "Confirmation en cours…");
  for (let i = 0; i < 10; i++) {
    if ((await api("status/" + encodeURIComponent(id))).paid) {
      cart = [];
      render();
      modal("Merci !", "Votre paiement est confirmé.");
      history.replaceState(null, "", "/");
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
    if (i === 9)
      modal(
        "Paiement en attente",
        "Actualisez cette page pour vérifier le règlement avant toute nouvelle tentative.",
      );
  }
}
