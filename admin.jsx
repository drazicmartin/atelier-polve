import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Alert, Popconfirm, Button, ConfigProvider, Drawer, Empty, Grid, Input, Segmented,
  Select, Switch, Table, Tabs, Tooltip, Typography,
} from "antd";
import fr from "antd/locale/fr_FR";
import {
  AppstoreOutlined, ArrowLeftOutlined, ArrowRightOutlined, ArrowUpOutlined,
  BarChartOutlined, CalendarOutlined, CheckCircleOutlined, CloseOutlined,
  DownloadOutlined, EyeInvisibleOutlined, EyeOutlined, InfoCircleOutlined,
  LockOutlined, LogoutOutlined, MenuOutlined, PrinterOutlined, ReloadOutlined, ShopOutlined,
  RightOutlined, SearchOutlined, ShoppingCartOutlined, ShoppingOutlined, SkinOutlined,
} from "@ant-design/icons";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis,
  Tooltip as ChartTooltip, CartesianGrid,
} from "recharts";
import { products, productOf, shades } from "./static/product.mjs";
import {
  chartDays, date, dayLabel, filterOrders, normalize, ordersCsv, parseOrder,
} from "./admin-data.mjs";
import "antd/dist/reset.css";
import "./admin.css";

const sections = [
  { key: "overview", label: "Vue d’ensemble", icon: <AppstoreOutlined /> },
  { key: "orders", label: "Commandes", icon: <ShoppingOutlined /> },
  { key: "stats", label: "Audience", icon: <BarChartOutlined /> },
];
const states = ["Payée", "En attente", "Démo", "Annulée"];
const sizes = products.flatMap((model) => model.sizes);
const periods = [7, 30, 90].map((value) => ({ value, label: value + " derniers jours" }));
const allDates = [{ value: 0, label: "Toutes les dates" }, ...periods];
const number = (n) => n.toLocaleString("fr-FR");
const pieceCount = (orders) => orders.reduce((n, o) => n + o.items.length, 0);
const plural = (n, word) => number(n) + " " + word + (n > 1 ? "s" : "");
const compare = (field) => (a, b) =>
  typeof a[field] === "number"
    ? a[field] - b[field]
    : a[field].localeCompare(b[field], "fr");
const column = (title, dataIndex, render) => ({
  title, dataIndex, render, sorter: compare(dataIndex),
});
const pagination = {
  defaultPageSize: 10,
  showSizeChanger: true,
  pageSizeOptions: [10, 25, 50],
  showTotal: (n) => plural(n, "résultat"),
  responsive: true,
  hideOnSinglePage: true,
};

function Brand() {
  return (
    <a className="brand" href="/">
      <svg viewBox="0 0 52 38" fill="none" aria-hidden="true">
        <circle cx="36" cy="8" r="4.3" fill="currentColor" />
        <path d="M2 32 19 6l9 14m-8 12 13-19 17 19H2M12 32l10-15m7 15 7-10"
          stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" />
      </svg>
      Atelier Polvé
    </a>
  );
}

function Login({ onLogin, busy, error }) {
  const [visible, setVisible] = useState(false);
  return (
    <main className="login">
      <div className="login-panel">
        <Brand />
        <form onSubmit={(event) => {
          event.preventDefault();
          onLogin(event.currentTarget.elements.password.value);
        }}>
          <div className="eyebrow">Accès privé</div>
          <h1>Administration</h1>
          <p>Connectez-vous pour gérer votre boutique.</p>
          <label htmlFor="password">Mot de passe</label>
          <Input
            type={visible ? "text" : "password"}
            id="password"
            name="password"
            required
            autoComplete="current-password"
            placeholder="Votre mot de passe"
            prefix={<LockOutlined />}
            suffix={
              <button type="button" className="eye"
                aria-label={(visible ? "Masquer" : "Afficher") + " le mot de passe"}
                onClick={() => setVisible(!visible)}>
                {visible ? <EyeInvisibleOutlined /> : <EyeOutlined />}
              </button>
            }
          />
          {error && <Alert showIcon type="error" message={error} />}
          <Button type="primary" htmlType="submit" block loading={busy}>
            Se connecter <ArrowRightOutlined />
          </Button>
        </form>
        <a href="/" className="back"><ArrowLeftOutlined /> Retour à la boutique</a>
      </div>
      <div className="login-photo"><img src="/atelier.webp" alt="" /></div>
    </main>
  );
}

function Status({ value }) {
  return <span className="status" data-state={value}>{value}</span>;
}

// Capture the editor's resting front view without its interactive controls.
// Reuse the same source for repeated designs without keeping every order in memory.
const captures = new Map();
async function captureFront({ product, colors }) {
  const { loadFront, paint, N } = await import("./static/render.js");
  await loadFront(product);
  const key = product + ":" + colors.join(",");
  if (!captures.has(key)) {
    const photo = document.createElement("canvas");
    photo.width = photo.height = N;
    paint(photo, colors, product);
    if (captures.size >= 4) captures.delete(captures.keys().next().value);
    captures.set(key, photo);
  }
  return captures.get(key);
}

function Preview({ item, full = false, onReady }) {
  const canvas = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setFailed(false);
    captureFront(item).then((photo) => {
      if (!active) return;
      const target = canvas.current;
      target.width = target.height = full ? photo.width : 144;
      const ctx = target.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(photo, 0, 0, target.width, target.height);
      onReady?.(item.colors);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [item, full, onReady]);

  if (failed) return <span role="alert">Aperçu indisponible</span>;
  return <canvas ref={canvas} className="fleece" width="144" height="144"
    role="img" aria-label={productOf(item).name + " · vue de face"} />;
}

function OrderDetails({ order, onClose, onUpdate }) {
  const [editor, setEditor] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const frame = useRef(null);
  const [rendered, setRendered] = useState(() => new Set());
  const markReady = React.useCallback((colors) => {
    setRendered((previous) => new Set(previous).add(colors));
  }, []);
  const printable = order?.items.every(({ colors }) => rendered.has(colors));
  const cancelled = order?.status === "Annulée";
  function closeEditor() {
    setEditor(null);
    setError("");
  }
  async function submit(action) {
    setSaving(true);
    setError("");
    try {
      const change = { action };
      if (action === "edit") {
        change.index = editor.index;
        change.item = frame.current.contentWindow.getDesign?.();
        if (!change.item) throw Error("Chargement du modèle en cours.");
      }
      await onUpdate(order, change);
      closeEditor();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }
  const shipping = order?.shipping;
  const address = shipping?.address;
  const delivery = [
    shipping?.name,
    address?.line1,
    address?.line2,
    [address?.postal_code, address?.city].filter(Boolean).join(" "),
    address?.state,
    address?.country,
    shipping?.phone,
  ].filter(Boolean).join("\n");
  return (
    <Drawer title="Détail de la commande" width="min(100vw, 520px)"
      rootClassName="order-drawer" open={!!order} onClose={saving ? undefined : onClose}
      footer={<Button block type="primary" icon={<PrinterOutlined />}
        disabled={!printable || saving} onClick={() => window.print()}>Imprimer la fiche atelier</Button>}>
      {order && (
        <div className="sheet">
          <h2 className="print-heading">Atelier Polvé · Fiche atelier</h2>
          <div className="line"><Status value={order.status} /> {date(order.date)}</div>
          <Typography.Text copyable>{order.id}</Typography.Text>
          {!cancelled && <Popconfirm title="Annuler toute la commande ?"
            description={order.status === "Payée"
              ? "Aucun remboursement automatique. Effectuez-le séparément dans Stripe."
              : "Cette action est définitive."}
            okText="Confirmer l’annulation" cancelText="Retour"
            okButtonProps={{ danger: true }} onConfirm={() => submit("cancel")}>
            <Button className="no-print" danger loading={saving}>Annuler la commande</Button>
          </Popconfirm>}
          {error && !editor && <Alert type="error" message={error} />}
          <div className="delivery">
            <h2>Client et livraison</h2>
            <Typography.Text copyable>{order.email}</Typography.Text>
            <div>{delivery ? (
              <Typography.Text copyable>{delivery}</Typography.Text>
            ) : "Adresse non renseignée"}</div>
          </div>
          <h2>{plural(order.items.length, "pièce")}</h2>
          {order.items.map((item, i) => (
            <article key={i} className="garment">
              <div className="line">
                <strong>{productOf(item).name} · {i + 1}</strong><b>{item.size}</b>
              </div>
              <div className="composition">
                <Preview item={item} full onReady={markReady} />
                <div>
                  {productOf(item).parts.map((part, k) => (
                    <div className="part" key={part}>
                      <span>{part}</span>
                      {shades[item.colors[k]]}
                    </div>
                  ))}
                </div>
              </div>
              <div className="line no-print">
                <Button onClick={() => setEditor({ index: i, edit: false })}>Voir dans l’éditeur</Button>
                {!cancelled && <Button onClick={() => setEditor({ index: i, edit: true })}>Modifier</Button>}
              </div>
            </article>
          ))}
        </div>
      )}
      {editor && order && (
        <Drawer open width="100vw" title={`${productOf(order.items[editor.index]).name} ${editor.index + 1} · ${editor.edit ? "Modification" : "Aperçu"}`}
          styles={{ body: { padding: 0, display: "flex", flexDirection: "column" } }}
          onClose={saving ? undefined : closeEditor}
          footer={<div className="line">
            <Button disabled={saving} onClick={closeEditor}>{editor.edit ? "Annuler" : "Retour"}</Button>
            {editor.edit && <Button type="primary" loading={saving}
              onClick={() => submit("edit")}>Enregistrer</Button>}
          </div>}>
          {error && <Alert type="error" message={error} />}
          <iframe title="Éditeur de la pièce" ref={frame} style={{ border: 0, flex: 1, width: "100%" }}
            src={"/" + productOf(order.items[editor.index]).id + "?atelier=" + order.items[editor.index].colors.join(",") +
              "&taille=" + encodeURIComponent(order.items[editor.index].size) +
              (editor.edit ? "" : "&lecture=1")} />
        </Drawer>
      )}
    </Drawer>
  );
}

function SearchBox({ value, onChange, placeholder }) {
  return (
    <Input type="search" aria-label={placeholder} placeholder={placeholder}
      prefix={<SearchOutlined />} allowClear value={value}
      onChange={(e) => onChange(e.target.value)} />
  );
}
function Period({ value, onChange, disabled, orders = false }) {
  return (
    <Select aria-label="Période" className="period" prefix={<CalendarOutlined />}
      options={orders ? allDates : periods} value={value}
      onChange={onChange} disabled={disabled} />
  );
}

function ItemSummary({ items }) {
  const counts = sizes.map((size) => ({
    size, count: items.filter((item) => item.size === size).length,
  }));
  const summary = counts.filter(({ count }) => count)
    .map(({ size, count }) => count > 1 ? count + " × " + size : size).join(", ");
  return <span><b>{items.length}</b> · {summary}</span>;
}

function OrderTable({ rows, onOpen, recent = false, onReset }) {
  const columns = [
    {
      ...column("Commande", "id", (id, o) => (
        <div className="order-id">
          <Preview item={o.items[0]} />
          <div>
            <button type="button" onClick={(event) => {
              event.stopPropagation();
              onOpen(o);
            }}>#{id.slice(0, 8)}</button>
            <small>{date(o.date)}</small>
            <small className="compact-client">{o.shipping?.name || o.email}</small>
          </div>
        </div>
      )),
      sorter: compare("date"),
    },
    {
      ...column("Client", "email", (email, o) => (
        <div>{o.shipping?.name && <strong>{o.shipping.name}</strong>}
          <span className="email">{email}</span>
        </div>
      )),
      responsive: ["md"],
    },
    {
      ...column("Pièces", "items", (items) => <ItemSummary items={items} />),
      sorter: (a, b) => a.items.length - b.items.length,
      responsive: ["lg"],
      width: "17%",
    },
    {
      ...column("État", "status", (value) => <Status value={value} />),
      width: 130,
    },
    {
      title: "", width: 48, align: "center", responsive: ["sm"],
      render: () => <RightOutlined className="chevron" />,
    },
  ];
  return (
    <Table rowKey="id" className="order-table"
      columns={recent ? columns.map((col) => ({ ...col, sorter: false })) : columns}
      dataSource={rows} pagination={recent ? false : pagination}
      size="middle" tableLayout="fixed"
      onRow={(o) => ({ onClick: () => onOpen(o) })}
      locale={{ emptyText: (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={onReset ? "Aucune commande ne correspond aux filtres" : "Aucune commande à afficher"}>
          {onReset && <Button onClick={onReset}>Effacer les filtres</Button>}
        </Empty>
      ) }} />
  );
}

function exportOrders(orders, today) {
  const blob = new Blob([ordersCsv(orders)], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "commandes-" + today + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function Orders({ data, onOpen, filters, setFilters }) {
  const rows = filterOrders(data, filters);
  const update = (key) => (value) => setFilters({ ...filters, [key]: value });
  const reset = () => setFilters({});
  const active = Object.values(filters).some(Boolean);
  return (
    <section className="panel orders">
      <div className="line panel-head">
        <h2 aria-live="polite">{plural(rows.length, "commande")} <span>· {plural(pieceCount(rows), "pièce")}</span></h2>
        <Button type="primary" icon={<DownloadOutlined />} disabled={!rows.length}
          onClick={() => exportOrders(rows, data.today)}>Exporter en CSV</Button>
      </div>
      <div className="filters">
        <SearchBox value={filters.query || ""} onChange={update("query")}
          placeholder="Référence, client, ville ou couleur" />
        <Select aria-label="État de la commande" value={filters.status || ""}
          onChange={update("status")}
          options={["", ...states].map((value) => ({ value, label: value || "Tous les états" }))} />
        <Select aria-label="Taille" value={filters.size || ""}
          onChange={update("size")}
          options={["", ...sizes].map((value) => ({ value, label: value || "Toutes tailles" }))} />
        <Period orders value={filters.period || 0} onChange={update("period")} />
        {active && rows.length > 0 && <Button type="text" aria-label="Effacer les filtres"
          title="Effacer les filtres" icon={<CloseOutlined />} onClick={reset} />}
      </div>
      <OrderTable rows={rows} onOpen={onOpen} onReset={active ? reset : null} />
    </section>
  );
}

const reports = [
  [
    "days", "Visites", [
      column("Jour", "day", dayLabel),
      column("Visiteurs uniques", "visitors"),
      column("Clics", "clicks"),
    ],
  ],
  [
    "pages", "Pages et fenêtres", [
      column("Page", "page"),
      column("Vues", "views"),
      column("Secondes par vue", "avg"),
    ],
  ],
  [
    "actions", "Clics et couleurs",
    [column("Action", "action"), column("Total", "n")],
  ],
  [
    "events", "500 dernières interactions", [
      column("Date", "stamp", date),
      column("Visiteur", "visitor"),
      column("Page", "page"),
      column("Action", "action"),
    ],
  ],
];

function Report({ rows, columns }) {
  const [query, setQuery] = useState("");
  const q = normalize(query);
  const filtered = rows.filter((row) =>
    normalize(columns.map(({ dataIndex, render }) => {
      const value = row[dataIndex];
      return render ? render(value) : value;
    }).join(" ")).includes(q),
  );
  return (
    <>
      <SearchBox value={query} onChange={setQuery} placeholder="Rechercher dans ce rapport" />
      <Table size="middle" dataSource={filtered} columns={columns}
        pagination={pagination} scroll={{ x: columns.length === 4 ? 580 : 320 }}
        locale={{ emptyText: q ? "Aucun résultat" : "Aucune donnée sur cette période" }} />
    </>
  );
}
function adminSummary({ adminViews, includeAdmin }) {
  if (!adminViews) return "Aucune vue admin identifiée";
  const state = includeAdmin ? "incluse" : "exclue";
  return plural(adminViews, "vue") + " admin " + state + (adminViews > 1 ? "s" : "");
}

function Reports({ data }) {
  const mobile = !Grid.useBreakpoint().md;
  const [active, setActive] = useState("days");
  const items = reports.map(([key, label, columns]) => ({
    key, label,
    children: (
      <Report key={key} columns={columns}
        rows={data[key].map((row, i) => ({ ...row, key: i }))} />
    ),
  }));
  return (
    <section className="panel reports">
      <p>Visites avec consentement, en heure de Paris. Les jours sans activité mesurée sont omis.</p>
      <p aria-live="polite">{adminSummary(data)} sur cette période.</p>
      {mobile ? (
        <>
          <Select aria-label="Rapport" value={active} onChange={setActive}
            options={items.map(({ label, key }) => ({ value: key, label }))} />
          {items.find((i) => i.key === active).children}
        </>
      ) : <Tabs items={items} activeKey={active} onChange={setActive} />}
    </section>
  );
}

const metrics = [
  { value: "visitors", label: "Visiteurs" },
  { value: "clicks", label: "Clics" },
];
function AudienceChart({ data }) {
  const [metric, setMetric] = useState("visitors");
  const visitors = metric === "visitors";
  return (
    <section className="panel audience">
      <div className="line">
        <h2>Audience</h2>
        <Segmented aria-label="Indicateur" value={metric} onChange={setMetric} options={metrics} />
      </div>
      <p>{visitors ? "Visiteurs uniques" : "Clics"} par jour · Avec consentement</p>
      {data.days.length ? (
        <ResponsiveContainer width="100%" height={210}>
          <AreaChart data={chartDays(data)}
            margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="tint" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#cc693c" stopOpacity=".25" />
                <stop offset="100%" stopColor="#cc693c" stopOpacity=".02" />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#ebe6df" strokeDasharray="4 4" />
            <XAxis dataKey="day" tickFormatter={(day) => dayLabel(day).slice(0, 5)}
              minTickGap={22} tickLine={false} axisLine={false} tickMargin={10}
              interval="preserveStartEnd" />
            <YAxis allowDecimals={false} axisLine={false} tickLine={false} width="auto" />
            <ChartTooltip labelFormatter={dayLabel} />
            <Area dataKey={metric} name={visitors ? "Visiteurs uniques" : "Clics"}
              stroke="#aa5030" strokeWidth={2.5} fill="url(#tint)" type="monotone"
              dot={data.period === 7 ? { r: 3 } : false} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={
          data.adminViews && !data.includeAdmin
            ? "Seules des visites admin ont été mesurées sur cette période."
            : "Aucune visite mesurée sur cette période"
        } />
      )}
    </section>
  );
}

function OrderBreakdown({ orders, onSelect }) {
  const counts = states.map((state) => orders.filter((o) => o.status === state).length);
  return (
    <section className="panel breakdown">
      <h2>Commandes</h2>
      <strong>{number(orders.length)}</strong>
      <div className="distribution" aria-hidden="true">
        {states.map((state, i) => (
          <span key={state} data-state={state} style={{ flex: counts[i] }} />
        ))}
      </div>
      {states.map((state, i) => (
        <button key={state} className="state-row" data-state={state}
          onClick={() => onSelect(state)}>
          {["Payées", "En attente", "Démo", "Annulées"][i]}
          <b>{number(counts[i])}</b> <RightOutlined className="chevron" />
        </button>
      ))}
    </section>
  );
}

function Overview({ data, showOrders, onOpen }) {
  const orders = filterOrders(data, { period: data.period });
  const paid = orders.filter((o) => o.status === "Payée");
  const values = [
    ["Vues des produits", data.pages.reduce((sum, p) =>
      p.page === "L’Ensemble" || products.some((model) => model.name === p.page) ? sum + p.views : sum, 0), <EyeOutlined />],
    ["Ajouts au panier", data.actions.find((a) => a.action === "Ajout validé")?.n || 0, <ShoppingCartOutlined />],
    ["Commandes payées", paid.length, <CheckCircleOutlined />],
    ["Pièces vendues", pieceCount(paid), <SkinOutlined />],
  ];
  return (
    <div className="overview">
      <div className="metrics">
        {values.map(([title, value, icon]) => (
          <div className="panel metric" key={title}>
            <span className="metric-icon">{icon}</span>
            <span>{title}</span>
            <strong>{number(value)}</strong>
          </div>
        ))}
      </div>
      <div className="charts">
        <AudienceChart data={data} />
        <OrderBreakdown orders={orders} onSelect={showOrders} />
      </div>
      <section className="panel">
        <div className="line panel-head">
          <h2>Dernières commandes</h2>
          <Button type="link" onClick={() => showOrders()}>Voir tout <ArrowRightOutlined /></Button>
        </div>
        <OrderTable rows={orders.slice(0, 5)} recent onOpen={onOpen} />
      </section>
    </div>
  );
}

function Navigation({ section, navigate, logout }) {
  return (
    <nav className="nav" aria-label="Administration">
      <Brand />
      <div className="eyebrow">Administration</div>
      {sections.map(({ key, label, icon }) => (
        <button key={key} aria-current={section === key ? "page" : undefined}
          onClick={() => navigate(key)}>{icon}{label}</button>
      ))}
      <a href="/" target="_blank" rel="noopener noreferrer">
        <ShopOutlined /> Voir la boutique <ArrowUpOutlined rotate={45} />
      </a>
      <button onClick={logout}><LogoutOutlined /> Déconnexion</button>
    </nav>
  );
}

function Heading({ section, data, busy, refresh, openMenu }) {
  const orderPage = section === "orders";
  return (
    <header className="heading">
      <div className="page-title">
        <Button className="menu-toggle" aria-label="Menu" icon={<MenuOutlined />} onClick={openMenu} />
        <div>
          <h1>{sections.find((s) => s.key === section).label}</h1>
          <small>{!orderPage && dayLabel(data.start) + " – " + dayLabel(data.today) + " · "}
            Actualisé à {data.updated}</small>
        </div>
      </div>
      {!orderPage && (
        <div className="tools">
          <div className="admin-filter">
            <Switch id="admin-filter" checked={!data.includeAdmin}
              disabled={busy} onChange={(exclude) => refresh({ includeAdmin: !exclude })} />
            <label htmlFor="admin-filter">Exclure les visites admin</label>
            <Tooltip trigger={["hover", "focus", "click"]} title={
              <>{adminSummary(data)} sur cette période. Ce filtre masque les visites des navigateurs ayant servi à se connecter à l’administration. Les commandes restent visibles.</>
            }>
              <button type="button" aria-label="À propos du filtre admin"><InfoCircleOutlined /></button>
            </Tooltip>
          </div>
          <Period value={data.period} disabled={busy}
            onChange={(period) => refresh({ period })} />
        </div>
      )}
      <Button aria-label="Actualiser" title="Actualiser" loading={busy}
        icon={<ReloadOutlined />} onClick={() => refresh()} />
    </header>
  );
}

function App() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [section, setSection] = useState("overview");
  const [orderId, setOrderId] = useState(null);
  const [filters, setFilters] = useState({});
  const [open, setOpen] = useState(false);
  const desktop = Grid.useBreakpoint().lg;
  const credential = useRef("");
  const pending = useRef(null);

  function logout() {
    pending.current?.abort();
    credential.current = "";
    setOrderId(null);
    setData(null);
    setError("");
    setFilters({});
    setSection("overview");
    setOpen(false);
  }
  async function load(password, period = 30, includeAdmin = false) {
    if (busy) return;
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    setError("");
    try {
      let visitor;
      try {
        if (localStorage.measure === "yes") visitor = localStorage.visitor;
      } catch {
        // Storage can be blocked even when administration is available.
      }
      const response = await fetch("/stats", {
        method: "POST",
        signal: request.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, visitor, period, includeAdmin }),
      });
      if (response.status === 429)
        throw Error("Trop de tentatives. Réessayez dans une minute.");
      if (response.status === 403) {
        logout();
        throw Error("Accès refusé ou administration non configurée.");
      }
      if (!response.ok)
        throw Error("Données indisponibles. Réessayez dans quelques instants.");
      const result = await response.json();
      result.orders = result.orders.map(parseOrder);
      result.updated = new Date().toLocaleTimeString("fr-FR", {
        timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit",
      });
      credential.current = password;
      setData(result);
    } catch (e) {
      if (e.name !== "AbortError")
        setError(e instanceof TypeError ? "Impossible de joindre le serveur." : e.message);
    } finally {
      pending.current = null;
      setBusy(false);
    }
  }
  if (!data) return <Login onLogin={load} busy={busy} error={error} />;

  async function updateOrder(order, change) {
    const response = await fetch("/admin/orders/" + encodeURIComponent(order.id), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: credential.current, previous: order.items,
        status: order.status, ...change }),
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    const updated = parseOrder(result);
    setData((current) => current && ({ ...current,
      orders: current.orders.map((o) => o.id === updated.id ? updated : o),
    }));
  }

  function navigate(key) {
    setSection(key);
    setOpen(false);
    window.scrollTo(0, 0);
  }
  function refresh({ period = data.period, includeAdmin = data.includeAdmin } = {}) {
    load(credential.current, period, includeAdmin);
  }
  const navigation = <Navigation section={section} navigate={navigate} logout={logout} />;
  return (
    <div className="app">
      {desktop ? navigation : (
        <Drawer placement="left" width={275} styles={{ body: { padding: 0 } }}
          open={open} onClose={() => setOpen(false)}>
          {navigation}
        </Drawer>
      )}
      <main className="workspace">
        <Heading section={section} data={data} busy={busy} refresh={refresh}
          openMenu={() => setOpen(true)} />
        {error && <Alert showIcon type="error" message={error} />}
        {section === "overview" ? (
          <Overview data={data} onOpen={(o) => setOrderId(o.id)}
            showOrders={(status) => {
              setFilters({ status, period: data.period });
              navigate("orders");
            }} />
        ) : section === "orders" ? (
          <Orders data={data} onOpen={(o) => setOrderId(o.id)}
            filters={filters} setFilters={setFilters} />
        ) : (
          <Reports data={data} />
        )}
      </main>
      <OrderDetails key={orderId} onUpdate={updateOrder} order={data.orders.find((o) => o.id === orderId)}
        onClose={() => setOrderId(null)} />
    </div>
  );
}

createRoot(document.getElementById("root")).render(
  <ConfigProvider locale={fr} theme={{
    token: {
      colorPrimary: "#994528",
      colorLink: "#994528",
      colorText: "#30251e",
      colorTextSecondary: "#756a62",
      colorBorder: "#ded8d0",
      colorBorderSecondary: "#eeeae4",
      colorBgLayout: "#f8f6f2",
      controlHeight: 38,
      borderRadius: 9,
      fontFamily: '"Segoe UI", Arial, sans-serif',
    },
    components: {
      Table: { headerBg: "#faf9f6", headerColor: "#70665d", rowHoverBg: "#fdf8f3" },
      Button: { defaultShadow: "none", primaryShadow: "none" },
      Segmented: { trackBg: "#f6f3ef", itemSelectedColor: "#994528" },
    },
  }}>
    <App />
  </ConfigProvider>,
);
