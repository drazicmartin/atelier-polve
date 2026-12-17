import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Alert,
  Button,
  Card,
  Col,
  ConfigProvider,
  Descriptions,
  Drawer,
  Empty,
  Flex,
  Form,
  Grid,
  Input,
  Layout,
  Menu,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
} from "antd";
import fr from "antd/locale/fr_FR";
import {
  ArrowLeftOutlined,
  BarChartOutlined,
  DashboardOutlined,
  LogoutOutlined,
  MenuOutlined,
  ReloadOutlined,
  SearchOutlined,
  ShoppingOutlined,
  LockOutlined,
} from "@ant-design/icons";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { parts, shades, palette, description } from "./static/product.mjs";
import "antd/dist/reset.css";
import "./admin.css";

const { Title, Text } = Typography;
const sections = [
  { key: "overview", label: "Vue d’ensemble", icon: <DashboardOutlined /> },
  { key: "orders", label: "Commandes", icon: <ShoppingOutlined /> },
  { key: "stats", label: "Audience", icon: <BarChartOutlined /> },
];
const dateTime = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  dateStyle: "short",
  timeStyle: "short",
});
const date = (value) => dateTime.format(new Date(value));
const dayLabel = (day) => day.split("-").reverse().join("/");
const status = (value) => (
  <Tag color={{ Payée: "green", "En attente": "gold", Démo: "blue" }[value]}>
    {value}
  </Tag>
);
const normalize = (s) =>
  s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const compare = (field) => (a, b) =>
  typeof a[field] === "number"
    ? a[field] - b[field]
    : a[field].localeCompare(b[field], "fr");
const column = (title, dataIndex, render) => ({
  title,
  dataIndex,
  render,
  sorter: compare(dataIndex),
});
const searchBox = (value, onChange, placeholder) => (
  <Input
    type="search"
    aria-label={placeholder}
    placeholder={placeholder}
    prefix={<SearchOutlined />}
    allowClear
    value={value}
    onChange={(e) => onChange(e.target.value)}
  />
);

function OrderDetails({ order, onClose }) {
  const shipping = order?.shipping;
  const address = shipping?.address;
  return (
    <Drawer
      title="Détail de la commande"
      width="min(100vw, 490px)"
      open={!!order}
      onClose={onClose}
    >
      {order && (
        <Space direction="vertical" size="large" style={{ width: "100%" }}>
          <Flex justify="space-between">
            {status(order.status)}
            <Text>{date(order.date)}</Text>
          </Flex>
          <Text copyable>{order.id}</Text>
          <Descriptions
            column={1}
            size="small"
            title="Client et livraison"
            items={[
              {
                key: "email",
                label: "E-mail",
                children: <Text copyable>{order.email}</Text>,
              },
              {
                key: "delivery",
                label: "Livraison",
                children: shipping ? (
                  <div>
                    {[
                      shipping.name,
                      address?.line1,
                      address?.line2,
                      [address?.postal_code, address?.city]
                        .filter(Boolean)
                        .join(" "),
                      address?.state,
                      address?.country,
                      shipping.phone,
                    ]
                      .filter(Boolean)
                      .map((line, i) => (
                        <div key={i}>{line}</div>
                      ))}
                  </div>
                ) : (
                  "Non renseignée"
                ),
              },
            ]}
          />
          {order.items.map((item, i) => (
            <Card
              key={i}
              size="small"
              title={"Polaire " + (i + 1)}
              extra={<Tag>Taille {item.size}</Tag>}
            >
              {parts.map((part, k) => (
                <Flex key={part} justify="space-between" className="part">
                  <Text type="secondary">{part}</Text>
                  <Space>
                    <span
                      className="sample"
                      style={{ background: palette[item.colors[k]] }}
                    />
                    {shades[item.colors[k]]}
                  </Space>
                </Flex>
              ))}
            </Card>
          ))}
        </Space>
      )}
    </Drawer>
  );
}

function Orders({ orders, recent = false, onOpen }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const rows = recent
    ? orders.slice(0, 5)
    : orders.filter(
        (o) =>
          (!filter || filter === o.status) &&
          normalize(
            [o.id, o.email, o.shipping?.name, ...o.items.map(description)].join(
              " ",
            ),
          ).includes(normalize(query.trim())),
      );
  const columns = [
    {
      ...column("Commande", "id", (id, o) => (
        <Space direction="vertical" size={0}>
          <Button
            type="link"
            style={{ padding: 0, height: "auto" }}
            onClick={() => onOpen(o)}
          >
            #{id.slice(0, 8)}
          </Button>
          <Text type="secondary">{date(o.date)}</Text>
        </Space>
      )),
      sorter: compare("date"),
    },
    { ...column("Client", "email"), responsive: ["md"] },
    {
      ...column("Pièces", "items", (items) => items.length),
      sorter: (a, b) => a.items.length - b.items.length,
      responsive: ["lg"],
    },
    column("État", "status", status),
    {
      title: "",
      align: "right",
      responsive: ["sm"],
      render: (_, o) => <Button onClick={() => onOpen(o)}>Détails</Button>,
    },
  ];
  return (
    <>
      {!recent && (
        <Flex gap={12} wrap className="filters">
          {searchBox(query, setQuery, "Référence, client ou composition")}
          <Select
            aria-label="État de la commande"
            value={filter}
            onChange={setFilter}
            options={["", "Payée", "En attente", "Démo"].map((value) => ({
              value,
              label: value || "Tous les états",
            }))}
          />
        </Flex>
      )}
      <Table
        rowKey="id"
        columns={columns}
        dataSource={rows}
        pagination={recent ? false : pagination}
        size="middle"
        onRow={(o) => ({
          onClick: () => onOpen(o),
          style: { cursor: "pointer" },
        })}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={orders.length ? "Aucun résultat" : "Aucune commande"}
            />
          ),
        }}
      />
    </>
  );
}
const pagination = {
  defaultPageSize: 10,
  showSizeChanger: true,
  pageSizeOptions: [10, 25, 50],
  showTotal: (n) => n + (n === 1 ? " résultat" : " résultats"),
  responsive: true,
};
function Report({ rows, columns }) {
  const [q, setQ] = useState("");
  const filtered = rows.filter((row) =>
    normalize(columns.map((c) => row[c.dataIndex]).join(" ")).includes(
      normalize(q),
    ),
  );
  return (
    <>
      <div className="filters">
        {searchBox(q, setQ, "Rechercher dans ce rapport")}
      </div>
      <Table
        size="small"
        dataSource={filtered}
        columns={columns}
        pagination={pagination}
        scroll={{ x: columns.length === 4 ? 580 : 300 }}
      />
    </>
  );
}
function Reports({ data }) {
  const mobile = !Grid.useBreakpoint().md;
  const [active, setActive] = useState("days");
  const tabs = [
    [
      "days",
      "Visites",
      [
        column("Jour", "day", dayLabel),
        column("Visiteurs uniques", "visitors"),
        column("Clics", "clicks"),
      ],
    ],
    [
      "pages",
      "Pages et fenêtres",
      [
        column("Page", "page"),
        column("Vues", "views"),
        column("Secondes par vue", "avg"),
      ],
    ],
    [
      "actions",
      "Clics et couleurs",
      [column("Action", "action"), column("Total", "n")],
    ],
    [
      "events",
      "500 dernières interactions",
      [
        column("Date", "stamp", date),
        column("Visiteur", "visitor"),
        column("Page", "page"),
        column("Action", "action"),
      ],
    ],
  ];
  const items = tabs.map(([key, label, columns]) => ({
    key,
    label,
    children: (
      <Report
        key={key}
        columns={columns}
        rows={data[key].map((row, i) => ({ ...row, key: i }))}
      />
    ),
  }));
  return (
    <Card>
      <Text type="secondary">
        Audience ayant accepté la mesure sur les 90 derniers jours. Heures de
        Paris. Les jours sans visite mesurée sont omis.
      </Text>
      {mobile ? (
        <>
          <Select
            aria-label="Rapport"
            style={{ width: "100%", marginBlock: 16 }}
            value={active}
            onChange={setActive}
            options={items.map(({ label, key }) => ({ value: key, label }))}
          />
          {items.find((i) => i.key === active).children}
        </>
      ) : (
        <Tabs items={items} activeKey={active} onChange={setActive} />
      )}
    </Card>
  );
}

function Overview({ data, navigate, onOpen }) {
  const [metric, setMetric] = useState("visitors");
  const paid = data.orders.filter((o) => o.status === "Payée");
  const values = [
    [
      "Vues de La Polaire",
      data.pages.find((p) => p.page === "La Polaire")?.views || 0,
      "Sur 90 jours",
    ],
    [
      "Ajouts au panier",
      data.actions.find((a) => a.action === "Ajout validé")?.n || 0,
      "Sur 90 jours",
    ],
    ["Commandes payées", paid.length, "Depuis l’ouverture"],
    [
      "Pièces payées",
      paid.reduce((n, o) => n + o.items.length, 0),
      "Depuis l’ouverture",
    ],
  ];
  return (
    <Flex vertical gap={20}>
      <Row gutter={[14, 14]}>
        {values.map(([title, value, period]) => (
          <Col xs={12} lg={6} key={title}>
            <Card className="metric">
              <Statistic title={title} value={value} groupSeparator=" " />
              <Text type="secondary">{period}</Text>
            </Card>
          </Col>
        ))}
      </Row>
      <Card>
        <Flex justify="space-between" align="center" wrap gap={8}>
          <Title level={4}>Audience</Title>
          <Select
            aria-label="Indicateur"
            value={metric}
            onChange={setMetric}
            options={[
              { value: "visitors", label: "Visiteurs uniques" },
              { value: "clicks", label: "Clics" },
            ]}
            style={{ width: 175 }}
          />
        </Flex>
        <p>
          90 derniers jours · Uniquement les jours avec des visites mesurées
          après consentement
        </p>
        {data.days.length ? (
          <ResponsiveContainer width="100%" height={215}>
            <AreaChart
              data={[...data.days].reverse()}
              margin={{ top: 10, right: 22, left: -20 }}
            >
              <CartesianGrid vertical={false} stroke="#eee9e4" />
              <XAxis
                dataKey="day"
                tickFormatter={(day) => dayLabel(day).slice(0, 5)}
                minTickGap={24}
                tickLine={false}
              />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} />
              <Tooltip labelFormatter={dayLabel} />
              <Area
                dataKey={metric}
                name={metric === "visitors" ? "Visiteurs uniques" : "Clics"}
                stroke="#994b2f"
                strokeWidth={2}
                fill="#f3dfd1"
                dot={{ r: 3 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <Empty description="Aucune visite mesurée" />
        )}
      </Card>
      <Card
        title="Dernières commandes"
        extra={
          <Button type="link" onClick={() => navigate("orders")}>
            Voir tout
          </Button>
        }
      >
        <Orders orders={data.orders} recent onOpen={onOpen} />
      </Card>
    </Flex>
  );
}

function App() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [section, setSection] = useState("overview");
  const [order, setOrder] = useState(null);
  const [open, setOpen] = useState(false);
  const desktop = Grid.useBreakpoint().lg;
  const credential = React.useRef("");
  async function load(password) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/stats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (response.status === 429)
        throw Error("Trop de tentatives. Réessayez plus tard.");
      if (response.status === 403) {
        credential.current = "";
        setOrder(null);
        setData(null);
        throw Error("Accès refusé ou administration non configurée.");
      }
      if (!response.ok)
        throw Error("Données indisponibles. Réessayez dans quelques instants.");
      const result = await response.json();
      result.orders = result.orders.map((o) => ({
        ...o,
        items: JSON.parse(o.items),
        shipping: o.shipping ? JSON.parse(o.shipping) : null,
      }));
      credential.current = password;
      setData(result);
    } catch (e) {
      setError(
        e instanceof TypeError
          ? "Impossible de joindre le serveur."
          : e.message,
      );
    } finally {
      setBusy(false);
    }
  }
  const alert = error && <Alert showIcon type="error" message={error} />;
  const brand = (
    <a className="brand" href="/">
      Atelier Polvé
    </a>
  );
  if (!data)
    return (
      <main className="login">
        <Card>
          {brand}
          <Title level={2}>Administration</Title>
          <Form layout="vertical" onFinish={({ password }) => load(password)}>
            <Form.Item
              name="password"
              label="Mot de passe administrateur"
              rules={[
                { required: true, message: "Saisissez le mot de passe." },
              ]}
            >
              <Input.Password
                prefix={<LockOutlined />}
                autoComplete="current-password"
                size="large"
              />
            </Form.Item>
            {alert}
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={busy}
            >
              Se connecter
            </Button>
          </Form>
          <Button href="/" type="link" icon={<ArrowLeftOutlined />}>
            Retour à la boutique
          </Button>
        </Card>
      </main>
    );
  function navigate(key) {
    setSection(key);
    setOpen(false);
    window.scrollTo(0, 0);
  }
  const navigation = (
    <Flex vertical gap={20} className="nav">
      {brand}
      <Menu
        theme="dark"
        mode="inline"
        selectedKeys={[section]}
        items={sections}
        onClick={({ key }) => navigate(key)}
      />
      <Button type="text" href="/" icon={<ArrowLeftOutlined />}>
        Boutique
      </Button>
      <Button
        type="text"
        icon={<LogoutOutlined />}
        onClick={() => {
          credential.current = "";
          location.reload();
        }}
      >
        Déconnexion
      </Button>
    </Flex>
  );
  return (
    <Layout style={{ minHeight: "100dvh" }}>
      {desktop ? (
        <Layout.Sider width={234}>{navigation}</Layout.Sider>
      ) : (
        <Drawer
          placement="left"
          width={275}
          styles={{ body: { padding: 0 } }}
          open={open}
          onClose={() => setOpen(false)}
        >
          {navigation}
        </Drawer>
      )}
      <Layout.Content>
        <Flex className="heading" align="center" gap={12}>
          {!desktop && (
            <Button
              aria-label="Menu"
              icon={<MenuOutlined />}
              onClick={() => setOpen(true)}
            />
          )}
          <Title level={1}>
            {sections.find((s) => s.key === section).label}
          </Title>
          <Button
            aria-label="Actualiser"
            loading={busy}
            icon={<ReloadOutlined />}
            onClick={() => load(credential.current)}
          >
            {desktop ? "Actualiser" : null}
          </Button>
        </Flex>
        {alert}
        {section === "overview" ? (
          <Overview data={data} navigate={navigate} onOpen={setOrder} />
        ) : section === "orders" ? (
          <Card>
            <Orders orders={data.orders} onOpen={setOrder} />
          </Card>
        ) : (
          <Reports data={data} />
        )}
      </Layout.Content>
      <OrderDetails order={order} onClose={() => setOrder(null)} />
    </Layout>
  );
}
createRoot(document.getElementById("root")).render(
  <ConfigProvider
    locale={fr}
    theme={{
      token: {
        colorPrimary: "#914427",
        colorText: "#32251e",
        colorTextSecondary: "#685c53",
        colorBgLayout: "#f7f5f1",
        borderRadius: 8,
        fontFamily: "Arial, sans-serif",
      },
      components: {
        Layout: { siderBg: "#30251f" },
        Menu: { darkItemBg: "#30251f", darkItemSelectedBg: "#844528" },
      },
    }}
  >
    <App />
  </ConfigProvider>,
);
