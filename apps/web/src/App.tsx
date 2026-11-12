import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  apiRequest,
  type AuthSession,
  type Category,
  type DashboardData,
  type DiningTable,
  type PublicMenu,
  type PublicOrder,
  type Product,
  type RestaurantSettings,
  type TrackedOrder,
} from "./api";

type AdminRoute =
  | "home"
  | "login"
  | "register"
  | "dashboard"
  | "categories"
  | "products"
  | "tables"
  | "settings";

type Route = AdminRoute | "menu" | "cart" | "order-success" | "track";

const routeLabels: Record<Exclude<AdminRoute, "home" | "login" | "register">, string> = {
  dashboard: "Visao geral",
  categories: "Categorias",
  products: "Produtos",
  tables: "Mesas e QR Codes",
  settings: "Restaurante",
};

const protectedRoutes: AdminRoute[] = [
  "dashboard",
  "categories",
  "products",
  "tables",
  "settings",
];

function readRoute(): Route {
  const parts = window.location.hash.replace(/^#\/?/, "").split("/");
  const value = parts[0];
  if (parts.length >= 3 && (value === "menu" || value === "cart")) return value;
  if (parts.length >= 2 && (value === "order-success" || value === "track")) return value;
  const routes: AdminRoute[] = [
    "home",
    "login",
    "register",
    "dashboard",
    "categories",
    "products",
    "tables",
    "settings",
  ];
  return routes.includes(value as AdminRoute) ? (value as AdminRoute) : "home";
}

function navigate(route: AdminRoute) {
  window.location.hash = route === "home" ? "/" : `/${route}`;
}

function navigateToPath(path: string) {
  window.location.hash = `/${path}`;
}

function isProtectedRoute(route: Route): route is Exclude<AdminRoute, "home" | "login" | "register"> {
  return protectedRoutes.includes(route as AdminRoute);
}

function hashParts(): string[] {
  return window.location.hash.replace(/^#\/?/, "").split("/").map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return "";
    }
  });
}

function formatCurrency(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Ocorreu um erro inesperado. Tente novamente.";
}

function jsonBody(value: unknown): string {
  return JSON.stringify(value);
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <span className="brand-mark" aria-hidden="true">M</span>
      {!compact && <span className="text-xl font-semibold tracking-tight">menugo</span>}
    </span>
  );
}

function Button({
  children,
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  const variants = {
    primary: "bg-orange-300 text-[#24130c] hover:bg-orange-200",
    secondary: "border border-white/10 bg-white/[0.05] text-white hover:bg-white/10",
    ghost: "text-white/60 hover:bg-white/[0.06] hover:text-white",
    danger: "border border-rose-300/20 bg-rose-300/10 text-rose-200 hover:bg-rose-300/15",
  };
  return (
    <button
      {...props}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-2 text-sm text-white/75">
      <span>{label}</span>
      {children}
      {hint && <span className="text-xs leading-5 text-white/35">{hint}</span>}
    </label>
  );
}

function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`form-control ${props.className ?? ""}`}
    />
  );
}

function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`form-control min-h-24 resize-y ${props.className ?? ""}`}
    />
  );
}

function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-orange-200/75">
          MenuGo · Operacao
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-white/45">{description}</p>
      </div>
      {action}
    </div>
  );
}

function Feedback({ message, kind = "error" }: { message: string; kind?: "error" | "success" }) {
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={`mb-5 rounded-xl border px-4 py-3 text-sm ${
        kind === "error"
          ? "border-rose-300/20 bg-rose-300/[0.07] text-rose-200"
          : "border-emerald-300/20 bg-emerald-300/[0.07] text-emerald-200"
      }`}
    >
      {message}
    </div>
  );
}

function LoadingPanel({ label = "Carregando..." }: { label?: string }) {
  return (
    <div className="panel flex min-h-40 items-center justify-center gap-3 text-sm text-white/45">
      <span className="loading-dot" aria-hidden="true" />
      {label}
    </div>
  );
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
      <span className="mx-auto mb-4 grid h-11 w-11 place-items-center rounded-2xl bg-orange-300/10 text-lg text-orange-200">
        +
      </span>
      <h3 className="font-medium text-white/85">{title}</h3>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-white/40">{description}</p>
    </div>
  );
}

function AdminLayout({
  route,
  session,
  onNavigate,
  onLogout,
  children,
}: {
  route: Exclude<AdminRoute, "home" | "login" | "register">;
  session: AuthSession;
  onNavigate: (route: AdminRoute) => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const userInitial = session.user.name.trim().charAt(0).toUpperCase() || "U";

  function navItems() {
    return (Object.entries(routeLabels) as Array<[Exclude<AdminRoute, "home" | "login" | "register">, string]>).map(
      ([path, label]) => (
        <button
          key={path}
          type="button"
          onClick={() => {
            onNavigate(path);
            setMenuOpen(false);
          }}
          className={`nav-link ${route === path ? "nav-link-active" : ""}`}
        >
          <span className="nav-indicator" aria-hidden="true" />
          {label}
        </button>
      ),
    );
  }

  return (
    <div className="admin-shell min-h-screen">
      <aside className={`admin-sidebar ${menuOpen ? "admin-sidebar-open" : ""}`}>
        <div className="flex items-center justify-between px-6 pb-8 pt-7">
          <Brand />
          <button
            type="button"
            className="rounded-lg p-2 text-white/50 hover:bg-white/5 lg:hidden"
            aria-label="Fechar menu"
            onClick={() => setMenuOpen(false)}
          >
            ×
          </button>
        </div>
        <div className="mx-4 mb-7 rounded-2xl border border-white/[0.07] bg-white/[0.035] p-4">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-white/35">
            Restaurante
          </span>
          <span className="mt-2 block truncate text-sm font-semibold text-white/85">
            {session.restaurant.name}
          </span>
          <span className="mt-1 block truncate text-xs text-white/35">
            @{session.restaurant.slug}
          </span>
        </div>
        <nav className="grid gap-1 px-3" aria-label="Navegacao administrativa">
          {navItems()}
        </nav>
        <div className="mt-auto border-t border-white/[0.07] p-4">
          <div className="flex items-center gap-3 px-2 py-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-orange-300/15 font-semibold text-orange-100">
              {userInitial}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-white/80">{session.user.name}</span>
              <span className="mt-0.5 block truncate text-xs text-white/35">{session.user.email}</span>
            </span>
          </div>
          <Button variant="ghost" className="w-full justify-start" onClick={onLogout}>
            Sair da conta
          </Button>
        </div>
      </aside>

      {menuOpen && (
        <button
          type="button"
          className="sidebar-backdrop lg:hidden"
          aria-label="Fechar navegacao"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="min-w-0 lg:pl-64">
        <header className="admin-topbar">
          <button
            type="button"
            className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-white/70 lg:hidden"
            aria-label="Abrir menu"
            onClick={() => setMenuOpen(true)}
          >
            ☰
          </button>
          <div className="hidden text-sm text-white/40 sm:block">
            Painel <span className="px-2 text-white/20">/</span>
            <span className="text-white/75">{routeLabels[route as keyof typeof routeLabels]}</span>
          </div>
          <span className="ml-auto inline-flex items-center gap-2 text-xs text-white/45">
            <span className={`status-dot ${session ? "status-online" : ""}`} />
            Ambiente de operacao
          </span>
        </header>
        <main className="mx-auto w-full max-w-[1440px] px-5 pb-12 pt-8 sm:px-8 lg:px-10 lg:pt-10">
          {children}
        </main>
      </div>
    </div>
  );
}

function HomePage({ onNavigate }: { onNavigate: (route: AdminRoute) => void }) {
  return (
    <main className="home-shell kitchen-home min-h-screen text-white">
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />
      <div className="relative mx-auto flex min-h-screen w-full max-w-7xl flex-col px-6 py-7 sm:px-10 lg:px-16">
        <header className="flex items-center justify-between">
          <Brand />
          <Button variant="secondary" onClick={() => onNavigate("login")}>Acesso da equipe</Button>
        </header>
        <section className="grid flex-1 items-center gap-12 py-14 lg:grid-cols-[1fr_0.9fr] lg:gap-16">
          <div className="max-w-2xl">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-orange-300/20 bg-orange-300/[0.08] px-3.5 py-2 text-sm text-orange-100">
              <span className="h-1.5 w-1.5 rounded-full bg-orange-300" />
              DA COZINHA A MESA
            </div>
            <h1 className="text-5xl font-semibold leading-[1.08] tracking-[-0.055em] sm:text-6xl lg:text-7xl">
              Sua cozinha,
              <br />
              <span className="headline-gradient">no ritmo certo.</span>
            </h1>
            <p className="mt-7 max-w-lg text-base leading-7 text-white/55 sm:text-lg sm:leading-8">
              Receba pedidos com mais organizacao e deixe sua equipe livre para
              fazer o que sabe fazer melhor: servir bem.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <Button onClick={() => onNavigate("register")}>Comecar agora</Button>
              <Button variant="ghost" onClick={() => onNavigate("login")}>Entrar na area da equipe</Button>
            </div>
          </div>
          <div className="kitchen-scene" role="img" aria-label="Ilustracao de um prato servido em uma cozinha">
            <div className="scene-stamp" aria-hidden="true">MG</div>
            <div className="scene-plate">
              <svg viewBox="0 0 360 360" fill="none" aria-hidden="true">
                <circle cx="180" cy="180" r="151" fill="#F8F1E7" />
                <circle cx="180" cy="180" r="119" fill="#E9E0D3" />
                <circle cx="180" cy="180" r="104" fill="#FFFDF8" />
                <path d="M124 196c20-48 53-61 83-42 28 18 42 13 61-5-7 47-42 80-87 80-24 0-43-13-57-33Z" fill="#D95D39" />
                <path d="M122 196c18-18 37-29 59-33 21-4 42 2 62 18-21 22-45 33-72 33-20 0-36-6-49-18Z" fill="#EAA64B" />
                <path d="M170 134c5-21 19-33 41-35-3 18-16 31-41 35Z" fill="#6F8F54" />
                <path d="M190 148c12-23 29-31 50-25-10 18-27 27-50 25Z" fill="#8BA36A" />
                <circle cx="142" cy="164" r="8" fill="#B94731" />
                <circle cx="226" cy="208" r="7" fill="#B94731" />
                <circle cx="156" cy="225" r="5" fill="#F4D59A" />
                <circle cx="212" cy="164" r="5" fill="#F4D59A" />
                <path d="M139 119c-13 12-20 26-21 42" stroke="#D8CBB7" strokeWidth="4" strokeLinecap="round" />
                <path d="M224 248c12-10 20-23 24-39" stroke="#D8CBB7" strokeWidth="4" strokeLinecap="round" />
              </svg>
            </div>
            <div className="kitchen-ticket">
              <span className="ticket-mark" aria-hidden="true">✓</span>
              <span>
                <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">Feito para servir</span>
                <span className="mt-1 block text-sm font-semibold text-white/85">Com carinho, sempre.</span>
              </span>
            </div>
            <span className="scene-spark scene-spark-one" aria-hidden="true">✦</span>
            <span className="scene-spark scene-spark-two" aria-hidden="true">✦</span>
          </div>
        </section>
        <footer className="flex flex-col gap-2 border-t border-white/[0.07] py-5 text-xs text-white/35 sm:flex-row sm:items-center sm:justify-between">
          <span>MenuGo — pedidos organizados, servico mais leve.</span>
          <span>Seu time cuida do sabor. A gente ajuda no fluxo.</span>
        </footer>
      </div>
    </main>
  );
}

function AuthPage({
  mode,
  onSuccess,
  onNavigate,
}: {
  mode: "login" | "register";
  onSuccess: (session: AuthSession) => void;
  onNavigate: (route: AdminRoute) => void;
}) {
  const isRegister = mode === "register";
  const [values, setValues] = useState({
    restaurantName: "",
    slug: "",
    ownerName: "",
    email: "",
    password: "",
    phone: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const session = await apiRequest<AuthSession>(`/api/auth/${mode}`, {
        method: "POST",
        body: jsonBody(
          isRegister
            ? {
                restaurantName: values.restaurantName,
                slug: values.slug,
                ownerName: values.ownerName,
                email: values.email,
                password: values.password,
                phone: values.phone || undefined,
              }
            : {
                restaurantSlug: values.slug,
                email: values.email,
                password: values.password,
              },
        ),
      });
      onSuccess(session);
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setBusy(false);
    }
  }

  function update(field: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  return (
    <main className="auth-shell min-h-screen px-5 py-8 text-white sm:px-8">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between">
        <button type="button" className="text-left" onClick={() => onNavigate("home")} aria-label="Voltar ao inicio">
          <Brand />
        </button>
        <Button variant="ghost" onClick={() => onNavigate(isRegister ? "login" : "register")}>
          {isRegister ? "Ja tenho uma conta" : "Criar conta"}
        </Button>
      </div>
      <div className="mx-auto grid min-h-[calc(100vh-7rem)] w-full max-w-6xl items-center gap-12 py-10 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="hidden max-w-md lg:block">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-orange-200/70">
            {isRegister ? "Comece por aqui" : "Bem-vindo de volta"}
          </p>
          <h1 className="text-5xl font-semibold leading-tight tracking-tight">
            {isRegister ? "Seu restaurante, mais conectado." : "Sua operacao em boas maos."}
          </h1>
          <p className="mt-5 text-base leading-7 text-white/45">
            Gerencie o catalogo, as mesas e os indicadores do seu restaurante em um so painel.
          </p>
          <div className="mt-8 h-px w-24 bg-gradient-to-r from-orange-300/70 to-transparent" />
        </div>
        <section className="panel mx-auto w-full max-w-xl p-6 sm:p-9">
          <div className="mb-7">
            <p className="text-sm text-orange-200">{isRegister ? "Novo restaurante" : "Acesso administrativo"}</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">
              {isRegister ? "Crie sua conta" : "Entre no MenuGo"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-white/40">
              {isRegister
                ? "Cadastre o responsavel e os dados iniciais do estabelecimento."
                : "Use o identificador do restaurante e suas credenciais."}
            </p>
          </div>
          {error && <Feedback message={error} />}
          <form onSubmit={submit} className="grid gap-4">
            {isRegister ? (
              <>
                <Field label="Nome do restaurante">
                  <TextInput
                    autoComplete="organization"
                    required
                    minLength={2}
                    maxLength={100}
                    value={values.restaurantName}
                    onChange={(event) => update("restaurantName", event.target.value)}
                    placeholder="Ex.: Cantina da Vila"
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Identificador publico" hint="Use letras minusculas, numeros e hifens.">
                    <TextInput
                      autoComplete="username"
                      required
                      minLength={3}
                      maxLength={48}
                      pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                      value={values.slug}
                      onChange={(event) => update("slug", event.target.value.toLowerCase())}
                      placeholder="cantina-da-vila"
                    />
                  </Field>
                  <Field label="Telefone (opcional)">
                    <TextInput
                      autoComplete="tel"
                      maxLength={30}
                      value={values.phone}
                      onChange={(event) => update("phone", event.target.value)}
                      placeholder="(11) 99999-9999"
                    />
                  </Field>
                </div>
                <Field label="Nome do responsavel">
                  <TextInput
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={100}
                    value={values.ownerName}
                    onChange={(event) => update("ownerName", event.target.value)}
                    placeholder="Seu nome"
                  />
                </Field>
              </>
            ) : (
              <Field label="Identificador do restaurante">
                <TextInput
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={48}
                  value={values.slug}
                  onChange={(event) => update("slug", event.target.value.toLowerCase())}
                  placeholder="cantina-da-vila"
                />
              </Field>
            )}
            <Field label="E-mail">
              <TextInput
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                value={values.email}
                onChange={(event) => update("email", event.target.value)}
                placeholder="voce@restaurante.com"
              />
            </Field>
            <Field label="Senha" hint={isRegister ? "Use pelo menos 8 caracteres." : undefined}>
              <TextInput
                type="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                required
                minLength={isRegister ? 8 : 1}
                maxLength={72}
                value={values.password}
                onChange={(event) => update("password", event.target.value)}
                placeholder="••••••••"
              />
            </Field>
            <Button type="submit" disabled={busy} className="mt-2 w-full">
              {busy ? "Aguarde..." : isRegister ? "Criar restaurante" : "Entrar no painel"}
            </Button>
          </form>
          <p className="mt-6 text-center text-sm text-white/40">
            {isRegister ? "Ja possui uma conta?" : "Ainda nao tem uma conta?"}{" "}
            <button
              type="button"
              className="font-medium text-orange-200 hover:text-orange-100"
              onClick={() => onNavigate(isRegister ? "login" : "register")}
            >
              {isRegister ? "Entrar" : "Cadastrar restaurante"}
            </button>
          </p>
        </section>
      </div>
    </main>
  );
}

function DashboardPage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    apiRequest<DashboardData>(`/api/dashboard?date=${encodeURIComponent(date)}`, {
      signal: controller.signal,
    })
      .then(setData)
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) setError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [date]);

  const metrics = data?.metrics;
  const cards = [
    { label: "Pedidos do dia", value: metrics?.ordersToday ?? 0, tone: "orange" },
    { label: "Em andamento", value: metrics?.ordersInProgress ?? 0, tone: "amber" },
    { label: "Prontos", value: metrics?.ordersReady ?? 0, tone: "emerald" },
    { label: "Valor dos pedidos", value: formatCurrency(metrics?.orderValueCents ?? 0), tone: "blue" },
  ];

  return (
    <>
      <PageHeader
        title="Visao geral"
        description="Acompanhe os pedidos e os principais indicadores da operacao."
        action={
          <Field label="Data dos pedidos">
            <TextInput type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </Field>
        }
      />
      {error && <Feedback message={error} />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <article key={card.label} className="panel metric-card">
            <div className={`metric-badge metric-${card.tone}`} aria-hidden="true" />
            <p className="mt-5 text-sm text-white/45">{card.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-white">
              {loading ? "—" : card.value}
            </p>
            <p className="mt-3 text-xs text-white/30">Periodo selecionado</p>
          </article>
        ))}
      </div>
      <div className="mt-6 grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
        <section className="panel min-w-0 p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Pedidos recentes</h2>
              <p className="mt-1 text-sm text-white/40">Movimentacao do periodo selecionado</p>
            </div>
            <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-white/45">
              {data?.recentOrders.length ?? 0} registros
            </span>
          </div>
          {loading ? (
            <LoadingPanel label="Buscando pedidos..." />
          ) : data?.recentOrders.length ? (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Pedido</th>
                    <th>Mesa</th>
                    <th>Horario</th>
                    <th>Status</th>
                    <th className="text-right">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentOrders.map((order) => (
                    <tr key={order.id}>
                      <td className="font-medium text-white/85">#{order.publicNumber}</td>
                      <td>{order.tableName}</td>
                      <td>{formatDateTime(order.createdAt)}</td>
                      <td><StatusPill status={order.status} /></td>
                      <td className="text-right text-white/75">{formatCurrency(order.totalCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="Nenhum pedido neste periodo" description="Os pedidos recebidos aparecerao aqui." />
          )}
        </section>
        <section className="panel p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-orange-200/70">Atalhos</p>
          <h2 className="mt-2 text-lg font-semibold">Acesse sua operacao</h2>
          <p className="mt-1 text-sm leading-6 text-white/40">Va direto para as areas mais usadas do painel.</p>
          <div className="mt-5 grid gap-2">
            <Shortcut route="products" label="Gerenciar produtos" />
            <Shortcut route="tables" label="Ver mesas e QR Codes" />
            <Shortcut route="categories" label="Organizar categorias" />
          </div>
          <div className="mt-6 rounded-2xl border border-orange-300/10 bg-orange-300/[0.045] p-4 text-sm leading-6 text-white/50">
            O valor exibido considera pedidos nao cancelados. Ele nao representa necessariamente receita recebida.
          </div>
        </section>
      </div>
    </>
  );
}

function StatusPill({ status }: { status: string }) {
  const labels: Record<string, string> = {
    RECEIVED: "Recebido",
    PREPARING: "Em preparo",
    READY: "Pronto",
    DELIVERED: "Entregue",
    CANCELLED: "Cancelado",
  };
  const tone =
    status === "READY" || status === "DELIVERED"
      ? "status-pill-green"
      : status === "CANCELLED"
        ? "status-pill-red"
        : status === "PREPARING"
          ? "status-pill-orange"
          : "status-pill-amber";
  return <span className={`status-pill ${tone}`}>{labels[status] ?? status}</span>;
}

function Shortcut({ route, label }: { route: Exclude<AdminRoute, "home" | "login" | "register">; label: string }) {
  return (
    <button type="button" onClick={() => navigate(route)} className="shortcut-link">
      <span>{label}</span>
      <span className="text-lg text-orange-200" aria-hidden="true">→</span>
    </button>
  );
}

function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<Category | null>(null);
  const [editName, setEditName] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadCategories() {
    const result = await apiRequest<Category[]>("/api/categories");
    setCategories(result);
  }

  useEffect(() => {
    loadCategories()
      .catch((loadError: unknown) => setError(getErrorMessage(loadError)))
      .finally(() => setLoading(false));
  }, []);

  async function createCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest<Category>("/api/categories", {
        method: "POST",
        body: jsonBody({ name: name.trim() }),
      });
      setName("");
      await loadCategories();
      setSuccess("Categoria adicionada.");
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setBusy(false);
    }
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest<Category>(`/api/categories/${editing.id}`, {
        method: "PATCH",
        body: jsonBody({ name: editName.trim() }),
      });
      setEditing(null);
      await loadCategories();
      setSuccess("Categoria atualizada.");
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setBusy(false);
    }
  }

  async function toggleCategory(category: Category) {
    if (category.active && !window.confirm(`Desativar a categoria "${category.name}"?`)) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest<Category>(`/api/categories/${category.id}`, {
        method: "PATCH",
        body: jsonBody({ active: !category.active }),
      });
      await loadCategories();
      setSuccess(category.active ? "Categoria desativada." : "Categoria ativada.");
    } catch (updateError) {
      setError(getErrorMessage(updateError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Categorias"
        description="Organize o catalogo e controle quais categorias ficam visiveis para os clientes."
      />
      {error && <Feedback message={error} />}
      {success && <Feedback message={success} kind="success" />}
      <section className="panel mb-6 p-5 sm:p-6">
        <h2 className="text-base font-semibold">Adicionar categoria</h2>
        <form onSubmit={createCategory} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <TextInput
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ex.: Pratos principais"
            aria-label="Nome da nova categoria"
          />
          <Button type="submit" disabled={busy || !name.trim()} className="shrink-0">
            Adicionar
          </Button>
        </form>
      </section>
      <section className="panel p-5 sm:p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Suas categorias</h2>
          <span className="text-xs text-white/35">{categories.length} no total</span>
        </div>
        {loading ? (
          <LoadingPanel />
        ) : categories.length === 0 ? (
          <EmptyState title="Seu catalogo comeca aqui" description="Adicione uma categoria para organizar os produtos do restaurante." />
        ) : (
          <div className="grid gap-2">
            {categories.map((category) => (
              <div key={category.id} className="list-row">
                {editing?.id === category.id ? (
                  <form onSubmit={saveCategory} className="flex w-full flex-wrap gap-2">
                    <TextInput
                      autoFocus
                      required
                      maxLength={80}
                      value={editName}
                      onChange={(event) => setEditName(event.target.value)}
                    />
                    <Button type="submit" disabled={busy}>Salvar</Button>
                    <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button>
                  </form>
                ) : (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-white/85">{category.name}</span>
                      <span className="mt-1 block text-xs text-white/35">
                        {category.active ? "Visivel no catalogo" : "Categoria desativada"}
                      </span>
                    </span>
                    <span className={`state-dot ${category.active ? "state-dot-on" : ""}`} aria-label={category.active ? "Ativa" : "Inativa"} />
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        setEditing(category);
                        setEditName(category.name);
                      }}
                    >
                      Editar
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void toggleCategory(category)}
                    >
                      {category.active ? "Desativar" : "Ativar"}
                    </Button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

interface ProductDraft {
  categoryId: string;
  name: string;
  description: string;
  price: string;
  imageUrl: string;
  available: boolean;
}

const emptyProductDraft: ProductDraft = {
  categoryId: "",
  name: "",
  description: "",
  price: "",
  imageUrl: "",
  available: true,
};

function ProductsPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [draft, setDraft] = useState<ProductDraft>(emptyProductDraft);
  const [editing, setEditing] = useState<Product | null>(null);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadData() {
    const [categoryData, productData] = await Promise.all([
      apiRequest<Category[]>("/api/categories"),
      apiRequest<Product[]>("/api/products"),
    ]);
    setCategories(categoryData);
    setProducts(productData);
  }

  useEffect(() => {
    loadData()
      .catch((loadError: unknown) => setError(getErrorMessage(loadError)))
      .finally(() => setLoading(false));
  }, []);

  function beginCreate() {
    setEditing(null);
    setDraft({ ...emptyProductDraft, categoryId: categories[0]?.id ?? "" });
    setShowForm(true);
    setError("");
    setSuccess("");
  }

  function beginEdit(product: Product) {
    setEditing(product);
    setDraft({
      categoryId: product.category?.id ?? "",
      name: product.name,
      description: product.description ?? "",
      price: (product.priceCents / 100).toFixed(2).replace(".", ","),
      imageUrl: product.imageUrl ?? "",
      available: product.available,
    });
    setShowForm(true);
    setError("");
    setSuccess("");
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const priceValue = Number(draft.price.replace(",", "."));
    const priceCents = Math.round(priceValue * 100);
    if (!Number.isFinite(priceValue) || priceCents < 0 || priceCents > 100_000_000) {
      setError("Informe um preco valido.");
      return;
    }
    if (!Number.isSafeInteger(priceCents)) {
      setError("O preco deve ter no maximo duas casas decimais.");
      return;
    }

    setBusy(true);
    setError("");
    setSuccess("");
    const payload = {
      categoryId: draft.categoryId,
      name: draft.name.trim(),
      description: draft.description.trim() || null,
      priceCents,
      imageUrl: draft.imageUrl.trim() || null,
      available: draft.available,
    };
    try {
      await apiRequest<Product>(
        editing ? `/api/products/${editing.id}` : "/api/products",
        {
          method: editing ? "PATCH" : "POST",
          body: jsonBody(payload),
        },
      );
      await loadData();
      setShowForm(false);
      setEditing(null);
      setDraft(emptyProductDraft);
      setSuccess(editing ? "Produto atualizado." : "Produto adicionado.");
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setBusy(false);
    }
  }

  async function toggleProduct(product: Product) {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest<Product>(`/api/products/${product.id}`, {
        method: "PATCH",
        body: jsonBody({ available: !product.available }),
      });
      await loadData();
      setSuccess(product.available ? "Produto marcado como indisponivel." : "Produto disponivel.");
    } catch (updateError) {
      setError(getErrorMessage(updateError));
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(product: Product) {
    if (product.active && !window.confirm(`Desativar o produto "${product.name}"?`)) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest<Product>(`/api/products/${product.id}`, {
        method: "PATCH",
        body: jsonBody({ active: !product.active }),
      });
      await loadData();
      setSuccess(product.active ? "Produto desativado." : "Produto reativado.");
    } catch (updateError) {
      setError(getErrorMessage(updateError));
    } finally {
      setBusy(false);
    }
  }

  const filteredProducts = products.filter((product) => {
    const matchesText = `${product.name} ${product.description ?? ""}`.toLowerCase().includes(query.toLowerCase());
    const matchesCategory = categoryFilter === "all" || product.category?.id === categoryFilter;
    return matchesText && matchesCategory;
  });

  return (
    <>
      <PageHeader
        title="Produtos"
        description="Mantenha o catalogo atualizado com precos, categorias e disponibilidade."
        action={<Button onClick={beginCreate} disabled={!categories.some((category) => category.active)}>Novo produto</Button>}
      />
      {error && <Feedback message={error} />}
      {success && <Feedback message={success} kind="success" />}
      {showForm && (
        <section className="panel mb-6 p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{editing ? "Editar produto" : "Novo produto"}</h2>
              <p className="mt-1 text-sm text-white/40">Campos com * sao obrigatorios.</p>
            </div>
            <Button variant="ghost" onClick={() => setShowForm(false)}>Fechar</Button>
          </div>
          {categories.every((category) => !category.active) ? (
            <Feedback message="Crie ou ative uma categoria antes de cadastrar produtos." />
          ) : (
            <form onSubmit={saveProduct} className="grid gap-4 md:grid-cols-2">
              <Field label="Nome *">
                <TextInput required minLength={1} maxLength={120} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
              </Field>
              <Field label="Categoria *">
                <select
                  required
                  className="form-control"
                  value={draft.categoryId}
                  onChange={(event) => setDraft({ ...draft, categoryId: event.target.value })}
                >
                  <option value="">Selecione</option>
                  {categories.filter((category) => category.active).map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Preco (R$) *">
                <TextInput
                  required
                  inputMode="decimal"
                  value={draft.price}
                  onChange={(event) => setDraft({ ...draft, price: event.target.value })}
                  placeholder="29,90"
                />
              </Field>
              <Field label="URL da foto (opcional)">
                <TextInput type="url" maxLength={2048} value={draft.imageUrl} onChange={(event) => setDraft({ ...draft, imageUrl: event.target.value })} placeholder="https://..." />
              </Field>
              <Field label="Descricao (opcional)">
                <TextArea maxLength={1000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
              </Field>
              <label className="flex items-center gap-3 self-center rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-sm text-white/70">
                <input type="checkbox" checked={draft.available} onChange={(event) => setDraft({ ...draft, available: event.target.checked })} />
                Disponivel para pedidos
              </label>
              <div className="flex flex-wrap gap-2 md:col-span-2">
                <Button type="submit" disabled={busy}>{busy ? "Salvando..." : "Salvar produto"}</Button>
                <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>Cancelar</Button>
              </div>
            </form>
          )}
        </section>
      )}
      <section className="panel p-5 sm:p-6">
        <div className="mb-5 grid gap-3 md:grid-cols-[1fr_240px]">
          <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nome ou descricao" aria-label="Buscar produtos" />
          <select className="form-control" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} aria-label="Filtrar por categoria">
            <option value="all">Todas as categorias</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </div>
        {loading ? (
          <LoadingPanel />
        ) : categories.length === 0 ? (
          <EmptyState title="Adicione uma categoria primeiro" description="Os produtos precisam estar vinculados a uma categoria." />
        ) : filteredProducts.length === 0 ? (
          <EmptyState title="Nenhum produto encontrado" description="Cadastre um produto ou ajuste os filtros de busca." />
        ) : (
          <div className="grid gap-3">
            {filteredProducts.map((product) => (
              <article key={product.id} className="list-row">
                {product.imageUrl ? (
                  <img className="product-thumb" src={product.imageUrl} alt="" loading="lazy" />
                ) : (
                  <span className="product-thumb product-thumb-empty" aria-hidden="true">M</span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 font-medium text-white/85">
                    {product.name}
                    {!product.active && <span className="status-pill status-pill-red">Desativado</span>}
                  </span>
                  <span className="mt-1 block truncate text-xs text-white/40">
                    {product.category?.name ?? "Sem categoria"} · {product.available ? "Disponivel" : "Indisponivel"}
                  </span>
                </span>
                <span className="hidden text-sm font-semibold text-white/75 sm:block">{formatCurrency(product.priceCents)}</span>
                <Button variant="ghost" disabled={busy} onClick={() => beginEdit(product)}>Editar</Button>
                <Button variant="secondary" disabled={busy} onClick={() => void toggleProduct(product)}>
                  {product.available ? "Indisponibilizar" : "Disponibilizar"}
                </Button>
                <Button variant="ghost" disabled={busy} onClick={() => void toggleActive(product)}>
                  {product.active ? "Desativar" : "Reativar"}
                </Button>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function TablesPage({ restaurantSlug }: { restaurantSlug: string }) {
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<DiningTable | null>(null);
  const [editName, setEditName] = useState("");
  const [qrTable, setQrTable] = useState<DiningTable | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadTables() {
    setTables(await apiRequest<DiningTable[]>("/api/tables"));
  }

  useEffect(() => {
    loadTables()
      .catch((loadError: unknown) => setError(getErrorMessage(loadError)))
      .finally(() => setLoading(false));
  }, []);

  async function createTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest<DiningTable>("/api/tables", {
        method: "POST",
        body: jsonBody({ name: name.trim() }),
      });
      setName("");
      await loadTables();
      setSuccess("Mesa adicionada.");
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setBusy(false);
    }
  }

  async function toggleTable(table: DiningTable) {
    if (table.active && !window.confirm(`Desativar "${table.name}"? Novos pedidos para esta mesa serao bloqueados.`)) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest<DiningTable>(`/api/tables/${table.id}`, {
        method: "PATCH",
        body: jsonBody({ active: !table.active }),
      });
      await loadTables();
      setSuccess(table.active ? "Mesa desativada." : "Mesa ativada.");
    } catch (updateError) {
      setError(getErrorMessage(updateError));
    } finally {
      setBusy(false);
    }
  }

  async function saveTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest<DiningTable>(`/api/tables/${editing.id}`, {
        method: "PATCH",
        body: jsonBody({ name: editName.trim() }),
      });
      setEditing(null);
      await loadTables();
      setSuccess("Mesa atualizada.");
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setBusy(false);
    }
  }

  function tableUrl(table: DiningTable) {
    return `${window.location.origin}/#/menu/${encodeURIComponent(restaurantSlug)}/${table.id}`;
  }

  return (
    <>
      <PageHeader
        title="Mesas e QR Codes"
        description="Cadastre as mesas e gere um QR Code exclusivo para cada uma."
      />
      {error && <Feedback message={error} />}
      {success && <Feedback message={success} kind="success" />}
      <section className="panel mb-6 p-5 sm:p-6">
        <h2 className="text-base font-semibold">Adicionar mesa</h2>
        <form onSubmit={createTable} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <TextInput required maxLength={40} value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Mesa 01" aria-label="Nome da mesa" />
          <Button type="submit" disabled={busy || !name.trim()} className="shrink-0">Adicionar mesa</Button>
        </form>
      </section>
      <section className="panel p-5 sm:p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Mesas cadastradas</h2>
          <span className="text-xs text-white/35">{tables.length} no total</span>
        </div>
        {loading ? (
          <LoadingPanel />
        ) : tables.length === 0 ? (
          <EmptyState title="Nenhuma mesa cadastrada" description="Adicione uma mesa para gerar o primeiro QR Code." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {tables.map((table) => (
              <article key={table.id} className="table-card">
                {editing?.id === table.id ? (
                  <form onSubmit={saveTable} className="grid gap-3">
                    <Field label="Nome da mesa">
                      <TextInput autoFocus required maxLength={40} value={editName} onChange={(event) => setEditName(event.target.value)} />
                    </Field>
                    <div className="flex gap-2">
                      <Button type="submit" disabled={busy}>Salvar</Button>
                      <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-white/85">{table.name}</h3>
                        <p className="mt-1 text-xs text-white/35">{table.active ? "Ativa para novos pedidos" : "Desativada"}</p>
                      </div>
                      <span className={`state-dot ${table.active ? "state-dot-on" : ""}`} />
                    </div>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <Button variant="secondary" onClick={() => setQrTable(table)}>Ver QR Code</Button>
                      <Button variant="ghost" disabled={busy} onClick={() => {
                        setEditing(table);
                        setEditName(table.name);
                      }}>Editar</Button>
                      <Button variant="ghost" disabled={busy} onClick={() => void toggleTable(table)}>
                        {table.active ? "Desativar" : "Ativar"}
                      </Button>
                    </div>
                  </>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
      {qrTable && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setQrTable(null);
        }}>
          <section className="print-area panel w-full max-w-md p-6 text-center" role="dialog" aria-modal="true" aria-labelledby="qr-title">
            <div className="flex justify-end no-print">
              <Button variant="ghost" aria-label="Fechar QR Code" onClick={() => setQrTable(null)}>Fechar</Button>
            </div>
            <p className="mb-1 text-sm text-orange-200">MenuGo</p>
            <h2 id="qr-title" className="mb-5 text-2xl font-semibold">{qrTable.name}</h2>
            <div className="mx-auto grid w-fit place-items-center rounded-2xl bg-white p-4">
              <QRCodeSVG value={tableUrl(qrTable)} size={220} level="M" includeMargin />
            </div>
            <p className="mx-auto mt-4 max-w-xs break-all text-xs leading-5 text-white/40">{tableUrl(qrTable)}</p>
            {!qrTable.active && <p className="mt-3 text-sm text-amber-200">Esta mesa esta desativada.</p>}
            <Button className="mt-6 no-print" onClick={() => window.print()}>Imprimir QR Code</Button>
          </section>
        </div>
      )}
    </>
  );
}

function SettingsPage({
  onRestaurantUpdated,
}: {
  onRestaurantUpdated: (restaurant: RestaurantSettings) => void;
}) {
  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    apiRequest<RestaurantSettings>("/api/restaurant")
      .then(setSettings)
      .catch((loadError: unknown) => setError(getErrorMessage(loadError)))
      .finally(() => setLoading(false));
  }, []);

  function update<K extends keyof RestaurantSettings>(field: K, value: RestaurantSettings[K]) {
    setSettings((current) => current ? { ...current, [field]: value } : current);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const saved = await apiRequest<RestaurantSettings>("/api/restaurant", {
        method: "PATCH",
        body: jsonBody({
          name: settings.name.trim(),
          description: settings.description?.trim() || null,
          logoUrl: settings.logoUrl?.trim() || null,
          phone: settings.phone?.trim() || null,
          email: settings.email?.trim() || null,
          receivingOrders: settings.receivingOrders,
          menuMessage: settings.menuMessage?.trim() || null,
        }),
      });
      setSettings(saved);
      onRestaurantUpdated(saved);
      setSuccess("Configuracoes salvas.");
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingPanel />;
  if (!settings) {
    return (
      <>
        <PageHeader title="Restaurante" description="Atualize as informacoes publicas do estabelecimento." />
        {error && <Feedback message={error} />}
      </>
    );
  }

  return (
    <>
      <PageHeader title="Restaurante" description="Gerencie o perfil publico e as configuracoes da operacao." />
      {error && <Feedback message={error} />}
      {success && <Feedback message={success} kind="success" />}
      <form onSubmit={save} className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <section className="panel grid gap-5 p-5 sm:p-7">
          <div>
            <h2 className="text-lg font-semibold">Informacoes do estabelecimento</h2>
            <p className="mt-1 text-sm text-white/40">Esses dados podem aparecer no cardapio publico.</p>
          </div>
          <Field label="Nome do restaurante">
            <TextInput required minLength={2} maxLength={100} value={settings.name} onChange={(event) => update("name", event.target.value)} />
          </Field>
          <Field label="Descricao">
            <TextArea maxLength={2000} value={settings.description ?? ""} onChange={(event) => update("description", event.target.value)} placeholder="Conte um pouco sobre o restaurante." />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Telefone">
              <TextInput type="tel" maxLength={30} value={settings.phone ?? ""} onChange={(event) => update("phone", event.target.value)} />
            </Field>
            <Field label="E-mail de contato">
              <TextInput type="email" maxLength={254} value={settings.email ?? ""} onChange={(event) => update("email", event.target.value)} />
            </Field>
          </div>
          <Field label="URL do logotipo (opcional)">
            <TextInput type="url" maxLength={2048} value={settings.logoUrl ?? ""} onChange={(event) => update("logoUrl", event.target.value)} placeholder="https://..." />
          </Field>
          <Field label="Mensagem do cardapio" hint="A mensagem sera exibida no cardapio do cliente.">
            <TextArea maxLength={500} value={settings.menuMessage ?? ""} onChange={(event) => update("menuMessage", event.target.value)} placeholder="Ex.: Seja bem-vindo! Consulte nossa equipe para informacoes sobre alergênicos." />
          </Field>
          <Button type="submit" disabled={busy} className="w-fit">{busy ? "Salvando..." : "Salvar alteracoes"}</Button>
        </section>
        <aside className="grid content-start gap-5">
          <section className="panel p-5 sm:p-6">
            <h2 className="font-semibold">Recebimento de pedidos</h2>
            <p className="mt-2 text-sm leading-6 text-white/40">
              Controle se o restaurante esta aberto para receber novos pedidos.
            </p>
            <label className="mt-5 flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-white/[0.025] p-4">
              <span>
                <span className="block text-sm font-medium">{settings.receivingOrders ? "Recebendo pedidos" : "Pedidos pausados"}</span>
                <span className="mt-1 block text-xs text-white/35">
                  {settings.receivingOrders ? "Novos pedidos podem ser enviados." : "Novos pedidos ficam bloqueados."}
                </span>
              </span>
              <input
                type="checkbox"
                checked={settings.receivingOrders}
                onChange={(event) => update("receivingOrders", event.target.checked)}
                aria-label="Receber novos pedidos"
              />
            </label>
          </section>
          <section className="panel p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/35">Identificador publico</p>
            <p className="mt-2 text-lg font-semibold">@{settings.slug}</p>
            <p className="mt-2 text-sm leading-6 text-white/40">
              Este identificador e usado para diferenciar seu restaurante nos links publicos.
            </p>
          </section>
        </aside>
      </form>
    </>
  );
}

type MenuProduct = PublicMenu["categories"][number]["products"][number];
type CartItem = {
  key: string;
  product: MenuProduct;
  quantity: number;
  note: string;
  unavailable?: boolean;
};

function CustomerMenuPage({ mode }: { mode: "menu" | "cart" }) {
  const parts = hashParts();
  const slug = parts[1] ?? "";
  const tableId = parts[2] ?? "";
  const [menu, setMenu] = useState<PublicMenu | null>(null);
  const [menuRefresh, setMenuRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<MenuProduct | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const idempotencyKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    apiRequest<PublicMenu>(
      `/api/public/menu/${encodeURIComponent(slug)}/${encodeURIComponent(tableId)}`,
      { signal: controller.signal },
    )
      .then((result) => {
        setMenu(result);
        const availableProducts = new Map(
          result.categories.flatMap((category) =>
            category.products.map((product) => [product.id, product] as const),
          ),
        );
        setCart((current) =>
          current.map((item) => {
            const latestProduct = availableProducts.get(item.product.id);
            return latestProduct
              ? { ...item, product: latestProduct, unavailable: false }
              : { ...item, unavailable: true };
          }),
        );
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) setError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [slug, tableId, menuRefresh]);

  const itemCount = cart.reduce((total, item) => total + item.quantity, 0);
  const subtotalCents = cart.reduce(
    (total, item) => total + item.product.priceCents * item.quantity,
    0,
  );

  function changeQuantity(itemKey: string, nextQuantity: number) {
    idempotencyKeyRef.current = null;
    setCart((current) =>
      nextQuantity <= 0
        ? current.filter((item) => item.key !== itemKey)
        : current.map((item) =>
            item.key === itemKey ? { ...item, quantity: nextQuantity } : item,
          ),
    );
    setFeedback("");
  }

  function addProduct() {
    if (!selectedProduct) return;
    const existing = cart.find(
      (item) => item.product.id === selectedProduct.id && item.note === note.trim(),
    );
    if (!existing && cart.length >= 50) {
      setError("O carrinho atingiu o limite de 50 itens diferentes.");
      return;
    }
    idempotencyKeyRef.current = null;
    setCart((current) => {
      if (existing) {
        return current.map((item) =>
          item.key === existing.key
            ? { ...item, quantity: Math.min(99, item.quantity + quantity) }
            : item,
        );
      }
      return [...current, { key: crypto.randomUUID(), product: selectedProduct, quantity, note: note.trim() }];
    });
    setSelectedProduct(null);
    setQuantity(1);
    setNote("");
    setFeedback("Adicionado ao carrinho.");
  }

  async function submitOrder() {
    if (!menu || !cart.length || busy) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const order = await apiRequest<PublicOrder>("/api/public/orders", {
        method: "POST",
        headers: {
          "Idempotency-Key": idempotencyKeyRef.current ??= crypto.randomUUID(),
        },
        body: jsonBody({
          tableId: menu.table.id,
          items: cart.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
            note: item.note || undefined,
            expectedPriceCents: item.product.priceCents,
          })),
        }),
      });
      idempotencyKeyRef.current = null;
      setCart([]);
      navigateToPath(`order-success/${encodeURIComponent(order.trackingToken)}`);
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#171311] px-4 pb-12 text-white sm:px-7">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between border-b border-white/[0.08] py-5">
        <a href="#/" className="flex items-center gap-3 text-white no-underline">
          <Brand />
        </a>
        <button
          type="button"
          onClick={() =>
            navigateToPath(
              `${mode === "cart" ? "menu" : "cart"}/${encodeURIComponent(slug)}/${encodeURIComponent(tableId)}`,
            )
          }
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-orange-200/20 bg-orange-200/10 px-4 text-sm font-semibold text-orange-100 hover:bg-orange-200/15"
        >
          {mode === "cart" ? "Voltar ao cardapio" : `Carrinho (${itemCount})`}
        </button>
      </header>

      <div className="mx-auto max-w-5xl">
        {loading ? (
          <div className="mt-10"><LoadingPanel label="Abrindo o cardapio..." /></div>
        ) : error && !menu ? (
          <section className="panel mt-10 p-6"><Feedback message={error} /></section>
        ) : menu ? (
          <>
            <section className="py-9">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-200/70">
                {menu.table.name}
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{menu.restaurant.name}</h1>
              {menu.restaurant.description && (
                <p className="mt-3 max-w-2xl text-sm leading-6 text-white/55">{menu.restaurant.description}</p>
              )}
              {menu.restaurant.menuMessage && (
                <div className="mt-5 rounded-2xl border border-orange-200/15 bg-orange-200/[0.06] px-4 py-3 text-sm text-orange-100/85">
                  {menu.restaurant.menuMessage}
                </div>
              )}
              {!menu.restaurant.receivingOrders && (
                <div className="mt-4"><Feedback message="Este restaurante esta temporariamente sem receber pedidos." /></div>
              )}
            </section>

            {mode === "menu" ? (
              <>
                {feedback && <Feedback message={feedback} kind="success" />}
                {error && <Feedback message={error} />}
                <nav className="sticky top-0 z-10 -mx-4 mb-7 flex gap-2 overflow-x-auto border-y border-white/[0.08] bg-[#171311]/95 px-4 py-3 backdrop-blur sm:-mx-7 sm:px-7" aria-label="Categorias do cardapio">
                  {menu.categories.map((category) => (
                    <a
                      key={category.id}
                      href={`#category-${category.id}`}
                      className="shrink-0 rounded-full border border-white/10 px-4 py-2 text-sm text-white/70 hover:border-orange-200/30 hover:text-orange-100"
                    >
                      {category.name}
                    </a>
                  ))}
                </nav>
                {menu.categories.length === 0 ? (
                  <EmptyState title="Cardapio em preparacao" description="Este restaurante ainda nao publicou categorias." />
                ) : (
                  <div className="grid gap-9">
                    {menu.categories.map((category) => (
                      <section key={category.id} id={`category-${category.id}`} className="scroll-mt-24">
                        <h2 className="mb-4 text-xl font-semibold">{category.name}</h2>
                        {category.products.length === 0 ? (
                          <p className="text-sm text-white/40">Nenhum item disponivel nesta categoria.</p>
                        ) : (
                          <div className="grid gap-3 sm:grid-cols-2">
                            {category.products.map((product) => (
                              <button
                                key={product.id}
                                type="button"
                                onClick={() => {
                                  setSelectedProduct(product);
                                  setQuantity(1);
                                  setNote("");
                                }}
                                className="flex min-h-28 gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 text-left transition hover:border-orange-200/25 hover:bg-white/[0.045]"
                              >
                                {product.imageUrl && (
                                  <img src={product.imageUrl} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" />
                                )}
                                <span className="min-w-0 flex-1">
                                  <span className="block font-semibold text-white/90">{product.name}</span>
                                  {product.description && <span className="mt-1 line-clamp-2 block text-sm leading-5 text-white/45">{product.description}</span>}
                                  <span className="mt-3 block text-sm font-semibold text-orange-200">{formatCurrency(product.priceCents)}</span>
                                </span>
                                <span aria-hidden="true" className="self-center text-xl text-orange-200">+</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </section>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <section className="panel p-5 sm:p-7">
                <h2 className="text-2xl font-semibold">Seu carrinho</h2>
                <p className="mt-2 text-sm text-white/45">Pedido para {menu.table.name}</p>
                {error && <div className="mt-5"><Feedback message={error} /></div>}
                {cart.length === 0 ? (
                  <div className="py-10 text-center">
                    <p className="text-white/60">Seu carrinho esta vazio.</p>
                    <Button className="mt-5" onClick={() => navigateToPath(`menu/${encodeURIComponent(slug)}/${encodeURIComponent(tableId)}`)}>Ver cardapio</Button>
                  </div>
                ) : (
                  <>
                    {cart.some((item) => item.unavailable) && (
                      <Feedback message="Alguns itens deixaram de estar disponiveis. Remova-os para continuar." />
                    )}
                    <div className="mt-6 divide-y divide-white/[0.08]">
                      {cart.map((item) => (
                        <article key={item.key} className="flex flex-wrap items-center justify-between gap-4 py-4">
                          <div className="min-w-0 flex-1">
                            <h3 className="font-medium">{item.product.name}</h3>
                            {item.unavailable && <p className="mt-1 text-xs text-rose-200">Indisponivel — remova do carrinho</p>}
                            {item.note && <p className="mt-1 text-xs text-white/40">Observacao: {item.note}</p>}
                            <p className="mt-1 text-sm text-orange-200">{formatCurrency(item.product.priceCents * item.quantity)}</p>
                          </div>
                          <div className="flex items-center gap-3">
                            <button type="button" className="quantity-button" aria-label={`Diminuir ${item.product.name}`} onClick={() => changeQuantity(item.key, item.quantity - 1)}>-</button>
                            <span className="min-w-5 text-center">{item.quantity}</span>
                            <button type="button" className="quantity-button" aria-label={`Aumentar ${item.product.name}`} onClick={() => changeQuantity(item.key, Math.min(99, item.quantity + 1))}>+</button>
                          </div>
                        </article>
                      ))}
                    </div>
                    <div className="mt-4 flex justify-between border-t border-white/[0.08] pt-5 text-lg font-semibold">
                      <span>Subtotal</span><span>{formatCurrency(subtotalCents)}</span>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-white/35">O valor final sera confirmado pelo servidor ao enviar o pedido.</p>
                    <Button className="mt-6 w-full" disabled={busy || !menu.restaurant.receivingOrders || cart.some((item) => item.unavailable)} onClick={() => void submitOrder()}>
                      {busy ? "Enviando pedido..." : "Confirmar pedido"}
                    </Button>
                    {error && (
                      <Button variant="secondary" className="mt-3 w-full" onClick={() => setMenuRefresh((value) => value + 1)}>
                        Atualizar cardapio e precos
                      </Button>
                    )}
                  </>
                )}
              </section>
            )}
          </>
        ) : null}
      </div>

      {selectedProduct && (
        <div className="fixed inset-0 z-30 grid place-items-end bg-black/70 p-0 backdrop-blur-sm sm:place-items-center sm:p-4" role="presentation" onClick={(event) => {
          if (event.target === event.currentTarget) setSelectedProduct(null);
        }}>
          <section role="dialog" aria-modal="true" aria-labelledby="product-title" className="panel w-full max-w-lg rounded-b-none p-5 sm:rounded-2xl sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div><h2 id="product-title" className="text-xl font-semibold">{selectedProduct.name}</h2><p className="mt-2 text-sm leading-6 text-white/50">{selectedProduct.description}</p></div>
              <button type="button" onClick={() => setSelectedProduct(null)} className="text-xl text-white/50" aria-label="Fechar">×</button>
            </div>
            <p className="mt-5 font-semibold text-orange-200">{formatCurrency(selectedProduct.priceCents)}</p>
            <Field label="Observacao para a cozinha">
              <TextArea maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Ex.: sem cebola" />
            </Field>
            <div className="mt-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button type="button" className="quantity-button" aria-label="Diminuir quantidade" onClick={() => setQuantity((current) => Math.max(1, current - 1))}>-</button>
                <span className="min-w-5 text-center">{quantity}</span>
                <button type="button" className="quantity-button" aria-label="Aumentar quantidade" onClick={() => setQuantity((current) => Math.min(99, current + 1))}>+</button>
              </div>
              <Button onClick={addProduct}>Adicionar · {formatCurrency(selectedProduct.priceCents * quantity)}</Button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

const orderStatusLabels: Record<string, string> = {
  RECEIVED: "Recebido",
  PREPARING: "Em preparo",
  READY: "Pronto",
  DELIVERED: "Entregue",
  CANCELLED: "Cancelado",
};

function OrderStatusPage({ token, success }: { token: string; success: boolean }) {
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let loading = false;
    const loadOrder = async () => {
      if (loading) return;
      loading = true;
      try {
        const result = await apiRequest<TrackedOrder>(
          `/api/public/orders/${encodeURIComponent(token)}`,
          { signal: controller.signal },
        );
        if (active) {
          setOrder(result);
          setError("");
        }
      } catch (requestError) {
        if (active && !controller.signal.aborted) setError(getErrorMessage(requestError));
      } finally {
        loading = false;
      }
    };
    void loadOrder();
    const timer = window.setInterval(() => void loadOrder(), 15000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [token, refresh]);

  return (
    <main className="min-h-screen bg-[#171311] px-4 py-8 text-white sm:px-7">
      <div className="mx-auto max-w-2xl">
        <a href="#/" className="inline-flex"><Brand /></a>
        <section className="panel mt-8 p-5 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-200/70">
            {success ? "Pedido enviado" : "Acompanhamento do pedido"}
          </p>
          {error && <div className="mt-5"><Feedback message={error} /></div>}
          {!order ? (
            <div className="mt-5">
              {!error && <LoadingPanel label="Carregando seu pedido..." />}
              {error && <Button variant="secondary" onClick={() => setRefresh((value) => value + 1)}>Tentar novamente</Button>}
            </div>
          ) : (
            <>
              <h1 className="mt-3 text-3xl font-semibold">
                {success ? "Obrigado pelo pedido!" : `Pedido #${order.publicNumber}`}
              </h1>
              <p className="mt-2 text-sm text-white/50">
                Pedido #{order.publicNumber} · {order.table.name} · {formatDateTime(order.createdAt)}
              </p>
              <div className="mt-6 rounded-xl border border-orange-200/15 bg-orange-200/[0.06] p-4">
                <p className="text-sm text-white/50">Status atual</p>
                <p className="mt-1 text-lg font-semibold text-orange-100">{orderStatusLabels[order.status] ?? order.status}</p>
              </div>
              <h2 className="mt-7 font-semibold">Itens do pedido</h2>
              <div className="mt-3 divide-y divide-white/[0.08]">
                {order.items.map((item, index) => (
                  <div key={`${item.productName}-${index}`} className="flex justify-between gap-4 py-3 text-sm">
                    <span className="text-white/75">{item.quantity} × {item.productName}{item.note && <span className="mt-1 block text-xs text-white/35">{item.note}</span>}</span>
                    <span className="shrink-0 text-white/70">{formatCurrency(item.unitPriceCents * item.quantity)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex justify-between border-t border-white/[0.08] pt-4 font-semibold">
                <span>Total</span><span>{formatCurrency(order.totalCents)}</span>
              </div>
              <h2 className="mt-8 font-semibold">Acompanhe o preparo</h2>
              <ol className="mt-4 grid gap-3">
                {order.statusHistory.map((entry, index) => (
                  <li key={`${entry.status}-${entry.createdAt}-${index}`} className="flex items-center gap-3 text-sm">
                    <span className="h-2.5 w-2.5 rounded-full bg-orange-300" />
                    <span className="flex-1 text-white/75">{orderStatusLabels[entry.status] ?? entry.status}</span>
                    <time className="text-xs text-white/35">{formatDateTime(entry.createdAt)}</time>
                  </li>
                ))}
              </ol>
              {success && (
                <a
                  href={`#/track/${encodeURIComponent(token)}`}
                  className="mt-7 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-orange-300 px-4 text-sm font-semibold text-[#24130c] hover:bg-orange-200"
                >
                  Acompanhar pedido
                </a>
              )}
              <p className="mt-5 text-xs leading-5 text-white/35">Esta pagina atualiza automaticamente. Salve este link para voltar ao acompanhamento.</p>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

export default function App() {
  const [route, setRoute] = useState<Route>(readRoute);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [globalError, setGlobalError] = useState("");

  useEffect(() => {
    const handleHashChange = () => setRoute(readRoute());
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<AuthSession>("/api/auth/me")
      .then((currentSession) => {
        if (active) setSession(currentSession);
      })
      .catch(() => {
        if (active) setSession(null);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (session && (route === "login" || route === "register" || route === "home")) {
      navigate("dashboard");
      return;
    }
    if (!session && isProtectedRoute(route)) navigate("login");
  }, [authLoading, route, session]);

  async function logout() {
    setGlobalError("");
    try {
      await apiRequest<void>("/api/auth/logout", { method: "POST" });
      setSession(null);
      navigate("login");
    } catch (logoutError) {
      setGlobalError(getErrorMessage(logoutError));
    }
  }

  if (authLoading) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#101116] text-white">
        <LoadingPanel label="Verificando sua sessao..." />
      </main>
    );
  }

  if (session && isProtectedRoute(route)) {
    let page: ReactNode;
    switch (route) {
      case "categories":
        page = <CategoriesPage />;
        break;
      case "products":
        page = <ProductsPage />;
        break;
      case "tables":
        page = <TablesPage restaurantSlug={session.restaurant.slug} />;
        break;
      case "settings":
        page = (
          <SettingsPage
            onRestaurantUpdated={(restaurant) => {
              setSession((current) =>
                current
                  ? {
                      ...current,
                      restaurant: {
                        ...current.restaurant,
                        name: restaurant.name,
                        slug: restaurant.slug,
                      },
                    }
                  : current,
              );
            }}
          />
        );
        break;
      default:
        page = <DashboardPage />;
    }

    return (
      <AdminLayout
        route={route}
        session={session}
        onNavigate={navigate}
        onLogout={() => void logout()}
      >
        {globalError && <Feedback message={globalError} />}
        {page}
      </AdminLayout>
    );
  }

  if (route === "login" || route === "register") {
    return (
      <AuthPage
        mode={route}
        onNavigate={navigate}
        onSuccess={(newSession) => {
          setSession(newSession);
          navigate("dashboard");
        }}
      />
    );
  }

  if (route === "menu" || route === "cart") {
    return <CustomerMenuPage mode={route} />;
  }

  if (route === "order-success" || route === "track") {
    return (
      <OrderStatusPage
        token={hashParts()[1] ?? ""}
        success={route === "order-success"}
      />
    );
  }

  return <HomePage onNavigate={navigate} />;
}
