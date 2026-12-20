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
import { draft, editorLink, poses, pinPosition } from "./outfit.mjs";
import { ready, loadFront, frontView, paint, swatch } from "./render.js";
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
const path = location.pathname.split("/")[1];
const route = products.find((p) => p.id === path);
const pair = path === "ensemble";
const home = !route && !pair;
const models = pair ? products : [route || products[0]];
const name = pair ? "L’Ensemble" : models[0].name;
const hood = route?.id === "capuche";
const embedded = !!route && window.parent !== window && params.has("atelier");
const readOnly = embedded && params.has("lecture");
const items = models.map(({ id }) => {
  const preset = looks[id][Number(params.get("modele"))] || looks[id][0];
  return embedded
    ? { product: id, size: params.get("taille"), colors: params.get("atelier").split(",").map(Number) }
    : draft(params, id, preset);
});
const initial = items.map(({ colors }) => [...colors]);
const zones = models.map(() => 0);
let active = pair && params.get("piece") === "capuche" ? 1 : 0;
let pose = pair ? "worn" : "single";
const designs = () => items.map(({ product, size, colors }) => ({ product, size, colors: [...colors] }));
const paths = (hood) => hood ? [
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
const positions = (hood) => hood ? [[26, 34], [50, 54], [55, 80]] : [
  [37.4, 36.2],
  [50, 74],
  [15.1, 62.4],
  [57.6, 11.8],
  [64.5, 41.8],
];
if (pair) {
  document.body.classList.add("pair");
  canvas.width = canvas.height = 1800;
  canvas.ariaLabel = "Polaire et capuche personnalisables";
  $("#poses").hidden = $("#pieces").hidden = $("#matching").hidden = $("#hood-fit").hidden = false;
  $("#product article p").textContent = "Choisissez une zone sur la polaire ou la capuche pour changer sa couleur.";
  $("#fit").textContent = "Taille de la polaire";
  $("#product details summary").textContent = "Détails des deux pièces";
  $("#product details p").textContent = "Polaire à demi-zip et capuche doublée à cordons réglables, en lainage bouclette. Le rendu porté illustre l’accord des couleurs. Les proportions sont indicatives.";
  $('[data-do="add"]').lastChild.textContent = "Ajouter l’ensemble au panier";
  $("#pieces").innerHTML = models.map((m, i) =>
    `<button data-piece="${i}">${m.name} <span>${m.price} €</span></button>`).join("");
} else if (hood) {
  document.body.classList.add("hood");
  canvas.ariaLabel = "Capuche personnalisable";
  $("#fit").textContent = "Version";
  $('[data-do="guide"]').textContent = "Quelle version choisir ?";
  $("#product details p").textContent =
    "Capuche doublée à cordons réglables, cache-nez et tour de cou évasé. Les couleurs affichées sont indicatives.";
}
if (!home) {
  document.title = "Atelier Polvé — " + name;
  $("#product small").textContent = pair ? "Polaire + Capuche" : "Modèle N° " + route.number;
  $("#product h1").textContent = name;
  $("#product strong").textContent = total(items) + " €";
  $("#pair").hidden = pair || embedded;
}
if (embedded) {
  $("#other").hidden = true;
  $("#pins").hidden = readOnly;
  $("footer").hidden = true;
  $("header").hidden = true;
  $('[data-do="add"]').hidden = true;
  $("#product article p").textContent = "Composition de la commande";
  window.getDesign = () => designs()[0];
}
const picker = $("#picker");
let viewer, front;
$("#home").hidden = !home;
$("#product").hidden = home;
if (home) {
  document.body.classList.add("landing");
  document.title = "Atelier Polvé — Accueil";
  showcase();
}
function pick({ index, zone }, x, y) {
  if (readOnly) return;
  active = index;
  selectZone(zone);
  render();
  $("#zoneName").textContent = models[index].parts[zone] + " · " + shades[items[index].colors[zone]];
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
let cart = embedded ? [] : readCart(),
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
function selectZone(zone) {
  zones[active] = zone;
  const part = models[active].parts[zone];
  // The neck warmer conceals the fleece collar when worn.
  if (pair && part === "Col") pose = "separate";
  track("Zone " + part);
}

function swatchButton(i, selected) {
  return `<button data-color="${i}" aria-pressed="${selected}" class="${selected ? "active" : ""}" style="background-color:${palette[i]};background-image:var(--swatch-${i})" title="${shades[i]}" aria-label="${shades[i]}"></button>`;
}

function sizeButtons(index) {
  return models[index].sizes.map((s) => {
    const chosen = items[index].size === s;
    return `<button ${readOnly ? "disabled" : ""} data-size="${s}" data-index="${index}" aria-pressed="${chosen}" class="${chosen ? "active" : ""}">${s}</button>`;
  }).join("");
}

function editorUrl(target) {
  const url = editorLink(target, items, params);
  return target === "ensemble" && hood ? url + "&piece=capuche" : url;
}

function renderPair() {
  document.querySelectorAll("[data-pose]").forEach((b) => b.ariaPressed = String(b.dataset.pose === pose));
  document.querySelectorAll("[data-piece]").forEach((b) => b.ariaPressed = String(+b.dataset.piece === active));
  const other = items[1 - active];
  const colors = [...new Set(other.colors)];
  $("#matching").innerHTML = `<span>Sur la ${other.product}</span>` +
    colors.map((c) => swatchButton(c, c === items[active].colors[zones[active]])).join("");
  $("#versions").innerHTML = sizeButtons(1);
  $("#other").href = editorUrl(items[active].product);
  $("#other").textContent = active ? "Capuche seule →" : "Polaire seule →";
}

function renderZones() {
  const pins = [], buttons = [];
  models.forEach(({ id, parts }, index) => {
    const isHood = id === "capuche";
    const pos = positions(isHood), outlines = paths(isHood);
    parts.forEach((part, zone) => {
      const selected = index === active && zone === zones[index];
      const attrs = `data-index="${index}" data-zone="${zone}" aria-pressed="${selected}" class="${selected ? "active" : ""}"`;
      // The collar sits under the neck warmer. Offset its control to the
      // right so the two buttons never occupy the same spot.
      const collar = pose === "worn" && part === "Col";
      const [left, top] = collar ? [69, 35] : pinPosition(poses[pose][index], pos[zone]);
      const label = collar ? "Col · Voir côte à côte" : part;
      pins.push(`<button ${attrs} ${collar ? "data-collar" : ""} title="${label}" aria-label="${part}"
        style="--left:${left}%;--top:${top}%;--row:${zone}">+<span>${isHood && zone === 0 ? "Capuche" : part}</span></button>`);
      const svg = outlines.map((d, k) =>
        `<path d="${d}" fill="${zone === k ? "#b18467" : "none"}"/>`).join("");
      buttons.push(`<button ${attrs}><svg viewBox="0 0 40 40" stroke="#483a31" fill="none" stroke-linejoin="round">${svg}${isHood ? "" : '<path d="M20 8V18M22 15H29"/>'}</svg>${part}</button>`);
    });
  });
  $("#pins").dataset.pose = pose;
  $("#pins").innerHTML = pins.join("");
  $("#parts").innerHTML = buttons.join("");
}

function render() {
  $("#consent").hidden = embedded || !!localStorage.measure;
  $("#count").textContent = cart.length;
  if (!embedded) localStorage.cart = JSON.stringify(cart);
  if (home) return;
  const { colors } = items[active];
  const zone = zones[active];
  if (pair) renderPair();
  else if (!embedded) {
    const other = products.find((p) => p !== route);
    $("#other").href = editorUrl(other.id);
    $("#other").textContent = other.name + " →";
    $("#pair").href = editorUrl("ensemble");
    $("#pair").textContent = "Assortir avec la " + other.id + " →";
  }
  renderZones();
  $("#colors").innerHTML = readOnly ? "" : available.map((i) => swatchButton(i, colors[zone] === i)).join("");
  $("#shade").textContent = (pair ? models[active].parts[zone] + " · " : "") + shades[colors[zone]];
  $("#sizes").innerHTML = sizeButtons(0);
  front?.draw(pose);
  viewer?.update(pose);
}
render();
if (!home)
  Promise.all([ready, ...items.map(({ product }) => loadFront(product))]).then(async () => {
    front = frontView(canvas, items);
    render();
    if (!readOnly)
      for (const id of available)
        document.body.style.setProperty(`--swatch-${id}`, `url("${swatch(id)}")`);
    try {
      const { createViewer } = await import("./viewer.js");
      viewer = createViewer(canvas, pick, items, name, front.hit);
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
    items.forEach((item, i) => { item.colors = [...initial[i]]; });
    if (embedded) items[0].size = params.get("taille");
    zones.fill(0);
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
    location.assign(editorUrl("polaire"));
  },
  capuche() {
    location.assign(editorUrl("capuche"));
  },
  ensemble() {
    location.assign(editorUrl("ensemble"));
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
        btn("ensemble", "Composer mon ensemble") +
        btn("guide", hood ? "Les versions de la capuche" : "Guide des tailles") +
        btn("account", "Mon compte") +
        btn("cart", "Mon panier") +
        btn("privacy", "Confidentialité et cookies"),
    );
  },
  versions() {
    modal(
      "Quelle version choisir ?",
      "<p><b>Ville</b> se porte sans casque, directement sur la tête.</p><p><b>XL avec casque</b> offre plus d’ampleur pour passer par-dessus un casque.</p>",
    );
  },
  guide() {
    if (hood) return actions.versions();
    modal(
      "Guide des tailles",
      "<p>Mesurez votre tour de poitrine au point le plus large. Entre deux tailles, choisissez la plus grande pour une coupe ample.</p><table><tr><th>Taille</th><th>Tour de poitrine</th></tr>" +
        products[0].sizes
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
    const missing = items.find((item) => !item.size);
    if (missing) {
      $("#warn").textContent = missing.product === "capuche"
        ? "Veuillez choisir la version de la capuche." : "Veuillez choisir la taille de la polaire.";
      return;
    }
    if (cart.length + items.length > 12) {
      $("#warn").textContent = "Le panier est limité à 12 pièces. Retirez un article avant de continuer.";
      return;
    }
    track("Ajout validé");
    cart.push(...designs());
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
            btn("configure", home ? "Découvrir la collection" : pair ? "Composer mon ensemble" : "Créer ma " + route.id, "cta"),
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
    const target = front?.hit(e.offsetX / canvas.clientWidth, e.offsetY / canvas.clientHeight);
    if (target) pick(target, e.clientX, e.clientY);
    return;
  }
  const b = e.target.closest("button,summary");
  if (!b) return;
  const d = b.dataset;
  if (d.zone && b.closest("#pins")) {
    const rect = b.getBoundingClientRect();
    return pick(
      { index: +d.index, zone: +d.zone },
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
  }
  if (d.piece) {
    active = +d.piece;
    selectZone(zones[active]);
  } else if (d.pose) {
    pose = d.pose;
    if (pose === "worn" && models[0].parts[zones[0]] === "Col") zones[0] = 0;
    viewer?.reset();
  } else if (d.zone) {
    active = +d.index;
    selectZone(+d.zone);
  } else if (d.color) {
    picker.hidePopover();
    const zone = zones[active];
    items[active].colors[zone] = +d.color;
    track(models[active].parts[zone] + " · " + shades[d.color]);
  } else if (d.size) {
    items[+d.index].size = d.size;
    $("#warn").textContent = "";
    track("Taille " + d.size);
  } else if (d.remove) {
    cart.splice(+d.remove, 1);
    track("Retrait");
    actions.cart();
  } else {
    if (d.do === "add") return actions.add();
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
