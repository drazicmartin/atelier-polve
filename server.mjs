import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import Stripe from "stripe";
import { DatabaseSync } from "node:sqlite";
import { randomUUID, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { valid, products, productOf, total, description } from "./static/product.mjs";
const app = express(),
  env = process.env,
  db = new DatabaseSync(env.DB || "atelier.db");
const url = env.PUBLIC_URL || "http://localhost:3000",
  demo = !env.STRIPE_SECRET_KEY;
if (!demo && (!env.STRIPE_WEBHOOK_SECRET || !url.startsWith("https://")))
  throw Error("URL HTTPS et secret webhook requis");
const stripe = demo ? null : new Stripe(env.STRIPE_SECRET_KEY);
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(email TEXT PRIMARY KEY,salt TEXT,hash TEXT);
CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,email TEXT,expires INT);
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,owner TEXT,email TEXT,items TEXT,status TEXT,date TEXT,shipping TEXT);
CREATE TABLE IF NOT EXISTS checkouts(orderId TEXT PRIMARY KEY, sessionId TEXT);
CREATE TABLE IF NOT EXISTS events(day TEXT,visitor TEXT,page TEXT,action TEXT,seconds REAL,stamp TEXT);
CREATE TABLE IF NOT EXISTS admin_visitors(visitor TEXT PRIMARY KEY);
CREATE INDEX IF NOT EXISTS days ON events(day);`);
const sql = (q) => db.prepare(q);
function clean() {
  sql("DELETE FROM sessions WHERE expires<?").run(Date.now());
  db.exec(
    `DELETE FROM events WHERE day<date('now','-90 days');
     DELETE FROM admin_visitors WHERE visitor NOT IN (SELECT visitor FROM events);
     DELETE FROM orders WHERE status IN ('Démo','En attente') AND date<date('now','-30 days');
     DELETE FROM checkouts WHERE orderId NOT IN (SELECT id FROM orders WHERE status='En attente')`,
  );
}
clean();
setInterval(clean, 3600000).unref();
app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
    strictTransportSecurity: false,
  }),
);
app.get("/admin", (req, res) => res.sendFile("admin.html", { root: "static" }));
app.get(["/ensemble", ...products.map(({ id }) => "/" + id)], (req, res) =>
  res.sendFile("index.html", { root: "static" }));
app.use("/three", express.static("node_modules/three/build"));
app.use(express.static("static"));
const fail = (res, error = "Requête invalide", code = 400) =>
  res.status(code).json({ error });
app.post("/webhook", express.raw({ type: "application/json" }), (req, res) => {
  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.headers["stripe-signature"],
      env.STRIPE_WEBHOOK_SECRET,
    );
  } catch {
    return fail(res);
  }
  if (event.type === "checkout.session.completed") {
    const s = event.data.object,
      o = sql("select * from orders where id=?").get(
        s.client_reference_id || "",
      );
    if (
      o &&
      s.payment_status === "paid" &&
      s.currency === "eur" &&
      s.amount_total === total(JSON.parse(o.items)) * 100
    ) {
      sql(
        "update orders set status='Payée',shipping=? where id=? and status='En attente'",
      ).run(
        JSON.stringify(
          s.collected_information?.shipping_details ||
            s.shipping_details ||
            s.customer_details,
        ),
        o.id,
      );
    }
  }
  res.json({});
});
app.use(express.json({ limit: "16kb" }), (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    req.method === "POST" &&
    (!req.is("application/json") ||
      !req.body ||
      req.headers["sec-fetch-site"] === "cross-site")
  )
    return fail(res);
  req.sid = req.headers.cookie?.match(/(?:^|; )sid=([a-f0-9]+)/)?.[1] || "";
  req.user = sql("select email from sessions where id=? and expires>?").get(
    req.sid,
    Date.now(),
  )?.email;
  next();
});
const limit = (max, options) =>
  rateLimit({
    windowMs: 60000,
    limit: max,
    message: { error: "Trop de tentatives, réessayez dans une minute." },
    ...options,
  });
const emailOf = (b) =>
  typeof b.email === "string" &&
  /^[^\s@<>]{1,120}@[^\s@<>]{1,100}\.[a-z]{2,30}$/i.test(b.email)
    ? b.email.toLowerCase()
    : null;
app.get("/me", (req, res) =>
  res.json({
    demo,
    email: req.user,
    orders: req.user
      ? sql(
          "select items,date,status from orders where owner=? order by date desc",
        ).all(req.user)
      : [],
  }),
);
app.post("/auth", limit(12), async (req, res) => {
  const { password, create } = req.body,
    email = emailOf(req.body);
  if (
    !email ||
    typeof password !== "string" ||
    password.length < 10 ||
    password.length > 256
  )
    return fail(
      res,
      "E-mail invalide ou mot de passe de moins de 10 caractères.",
    );
  const user = sql("select * from users where email=?").get(email),
    salt = user?.salt || randomUUID();
  const hash = await promisify(scrypt)(password, salt, 64);
  if (create) {
    if (
      !sql("insert or ignore into users values (?,?,?)").run(
        email,
        salt,
        hash.toString("hex"),
      ).changes
    )
      return fail(res, "Adresse déjà utilisée.");
  } else if (!user || !timingSafeEqual(hash, Buffer.from(user.hash, "hex")))
    return fail(res, "Identifiants incorrects.");
  const id = randomBytes(32).toString("hex"),
    maxAge = 604800000;
  sql("insert into sessions values(?,?,?)").run(id, email, Date.now() + maxAge);
  res
    .cookie("sid", id, {
      httpOnly: true,
      sameSite: "lax",
      secure: url.startsWith("https:"),
      maxAge,
    })
    .json({});
});
app.post("/logout", (req, res) => {
  sql("delete from sessions where id=?").run(req.sid);
  res.clearCookie("sid").json({});
});
function orderItem({ product, size, colors }) {
  return { product, size, colors };
}
app.post("/checkout", limit(15), async (req, res) => {
  let { items } = req.body,
    email = req.user || emailOf(req.body);
  if (
    !email ||
    !Array.isArray(items) ||
    !items.length ||
    items.length > 12 ||
    !items.every((item) => valid(item))
  )
    return fail(
      res,
      "Vérifiez votre e-mail et votre panier (12 pièces maximum).",
    );
  items = items.map(orderItem);
  const id = randomUUID();
  sql("insert into orders values(?,?,?,?,?,?,NULL)").run(
    id,
    req.user || null,
    email,
    JSON.stringify(items),
    demo ? "Démo" : "En attente",
    new Date().toISOString(),
  );
  if (demo) return res.json({ id });
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: email,
    client_reference_id: id,
    payment_method_types: ["card"],
    shipping_address_collection: { allowed_countries: ["FR"] },
    locale: "fr",
    success_url: url + "/?order=" + id,
    cancel_url: url + "/?cancel=1",
    line_items: items.map((x) => ({
      quantity: 1,
      price_data: {
        currency: "eur",
        unit_amount: productOf(x).price * 100,
        product_data: { name: productOf(x).name, description: description(x) },
      },
    })),
  });
  sql("INSERT INTO checkouts VALUES (?, ?)").run(id, session.id);
  res.json({ url: session.url });
});
app.get("/status/:id", (req, res) =>
  res.json({
    paid:
      sql("select status from orders where id=?").get(req.params.id)?.status ===
      "Payée",
  }),
);
const parisDay = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
const visitorId = (id) => typeof id === "string" && /^[a-f0-9-]{36}$/.test(id);
const markAdmin = sql("INSERT OR IGNORE INTO admin_visitors VALUES (?)");
app.post("/event", limit(240), (req, res) => {
  const { visitor, page, action, seconds } = req.body;
  if (
    !visitorId(visitor) ||
    typeof page !== "string" ||
    typeof action !== "string" ||
    action.length > 80 ||
    page.length > 40 ||
    !Number.isFinite(seconds) ||
    seconds < 0 ||
    seconds > 65
  )
    return fail(res);
  if (/(?:^|;\s*)adminVisit=1(?:;|$)/.test(req.headers.cookie || ""))
    markAdmin.run(visitor);
  sql("insert into events values(?,?,?,?,?,?)").run(
    parisDay(),
    visitor,
    page,
    action,
    seconds,
    new Date().toISOString(),
  );
  res.json({});
});
const adminAttempts = limit(10, {
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode !== 403,
});
function requireAdmin(req, res, next) {
  const key = Buffer.from(env.ADMIN_PASSWORD || ""),
    test = Buffer.from(String(req.body.password));
  if (
    key.length < 12 ||
    key.length !== test.length ||
    !timingSafeEqual(key, test)
  )
    return fail(res, "Accès refusé ou administration non configurée.", 403);
  next();
}
const adminAccess = [limit(60), adminAttempts, requireAdmin];
app.post("/admin/orders/:id", adminAccess, async (req, res) => {
  const { action, status, previous, index, item } = req.body;
  const { id } = req.params;
  const order = sql("SELECT * FROM orders WHERE id=?").get(id);
  const conflict = () => fail(res, "Commande modifiée. Actualisez la liste.", 409);
  if (!order) return fail(res, "Commande introuvable.", 404);
  if (order.status === "Annulée" || order.status !== status ||
      order.items !== JSON.stringify(previous)) return conflict();

  const items = JSON.parse(order.items);
  if (action === "edit") {
    if (!Number.isInteger(index) || !items[index] || !valid(item, items[index]))
      return fail(res, "Taille ou tissu indisponible.");
    items[index] = orderItem(item);
    sql("UPDATE orders SET items=? WHERE id=?").run(JSON.stringify(items), id);
  } else if (action === "cancel") {
    if (status === "En attente") {
      // Prevent a live payment link from accepting money after cancellation.
      const checkout = sql("SELECT sessionId FROM checkouts WHERE orderId=?").get(id);
      if (!stripe || !checkout)
        return fail(res, "Session de paiement à vérifier dans Stripe.", 409);
      const session = await stripe.checkout.sessions.retrieve(checkout.sessionId);
      if (session.status === "open") await stripe.checkout.sessions.expire(session.id);
      else if (session.status !== "expired") return conflict();
    }
    if (!sql("UPDATE orders SET status='Annulée' WHERE id=? AND status=? AND items=?")
      .run(id, status, order.items).changes) return conflict();
  } else return fail(res);
  res.json(sql("SELECT * FROM orders WHERE id=?").get(id));
});
app.post("/stats", adminAccess, (req, res) => {
  const { visitor, period = 90, includeAdmin = false } = req.body;
  if (![7, 30, 90].includes(period) || typeof includeAdmin !== "boolean")
    return fail(res);

  // This non-unique marker classifies future storefront visits, including
  // after consent is granted. It never authenticates an admin request.
  res.cookie("adminVisit", "1", {
    path: "/event",
    httpOnly: true,
    sameSite: "lax",
    secure: url.startsWith("https:"),
    maxAge: 90 * 86400000,
  });
  if (visitorId(visitor)) markAdmin.run(visitor);

  const today = parisDay();
  const { start } = sql("SELECT date(?, ?) AS start").get(today, `-${period - 1} days`);
  const scope = `FROM events WHERE day BETWEEN ? AND ?
    ${includeAdmin ? "" : "AND visitor NOT IN (SELECT visitor FROM admin_visitors)"}`;
  const report = (query) => sql(query).all(start, today);
  res.json({
    today, start, period, includeAdmin,
    adminViews: sql(
      `SELECT count(*) n FROM events WHERE day BETWEEN ? AND ?
       AND action='Vue' AND visitor IN (SELECT visitor FROM admin_visitors)`,
    ).get(start, today).n,
    days: report(
      `SELECT day, count(DISTINCT visitor) visitors, sum(action NOT IN ('','Vue')) clicks
       ${scope} GROUP BY day ORDER BY day DESC`,
    ),
    pages: report(
      `SELECT page, sum(action='Vue') views, round(sum(seconds)/max(1,sum(action='Vue')),1) avg
       ${scope} GROUP BY page ORDER BY views DESC`,
    ),
    actions: report(
      `SELECT action, count(*) n ${scope} AND action NOT IN ('','Vue') GROUP BY action ORDER BY n DESC`,
    ),
    events: report(
      `SELECT stamp, substr(visitor,1,8) visitor, page, action
       ${scope} AND action!='' ORDER BY rowid DESC LIMIT 500`,
    ),
    orders: sql("select * from orders order by date desc").all(),
  });
});
app.use((err, req, res, next) =>
  fail(res, "Opération impossible. Réessayez ultérieurement.", 500),
);
const server = app.listen(Number(env.PORT || 3000), "0.0.0.0");
process.on("SIGTERM", () =>
  server.close(() => {
    db.close();
    process.exit(0);
  }),
);
