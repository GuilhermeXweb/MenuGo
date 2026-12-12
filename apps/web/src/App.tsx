import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  apiRequest,
  type AccountClosure,
  type AuthSession,
  type Category,
  type DashboardData,
  type DiningTable,
  type KitchenOrder,
  type KitchenOrderDetails,
  type KitchenOrderFilter,
  type OrderStatus,
  type PublicMenu,
  type PublicOrder,
  type Product,
  type RestaurantSettings,
  type TableAccount,
  type TableMergeRequest,
  type TrackedOrder,
} from "./api";

type AdminRoute =
  | "home"
  | "login"
  | "register"
  | "dashboard"
  | "kitchen"
  | "categories"
  | "products"
  | "tables"
  | "accounts"
  | "settings";

type Route = AdminRoute | "menu" | "cart" | "order-success" | "track";
type ProtectedAdminRoute = Exclude<AdminRoute, "home" | "login" | "register">;

const routeLabels: Record<ProtectedAdminRoute, string> = {
  dashboard: "Visão geral",
  kitchen: "Cozinha",
  categories: "Categorias",
  products: "Produtos",
  tables: "Mesas e QR Codes",
  accounts: "Comandas",
  settings: "Restaurante",
};

const protectedRoutes: ProtectedAdminRoute[] = [
  "dashboard",
  "kitchen",
  "categories",
  "products",
  "tables",
  "accounts",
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
    "kitchen",
    "categories",
    "products",
    "tables",
    "accounts",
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

function isProtectedRoute(route: Route): route is ProtectedAdminRoute {
  return protectedRoutes.includes(route as ProtectedAdminRoute);
}

function canAccessRoute(role: string, route: ProtectedAdminRoute): boolean {
  if (route === "kitchen") {
    return ["OWNER", "MANAGER", "KITCHEN", "SERVER"].includes(role);
  }
  if (route === "accounts") {
    return ["OWNER", "MANAGER", "SERVER"].includes(role);
  }
  return role === "OWNER" || role === "MANAGER";
}

function defaultAdminRoute(role: string): "dashboard" | "kitchen" {
  return role === "KITCHEN" || role === "SERVER" ? "kitchen" : "dashboard";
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

function createClientId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <span className="brand-mark" aria-hidden="true">M</span>
      {!compact && (
        <span className="text-xl font-semibold tracking-tight" aria-label="MenuGo">
          Menu<span className="text-orange-200">Go</span>
        </span>
      )}
    </span>
  );
}

function PublicNavigation({
  onNavigate,
  action,
  showBack = true,
  onBack,
}: {
  onNavigate: (route: AdminRoute) => void;
  action: ReactNode;
  showBack?: boolean;
  onBack?: () => void;
}) {
  function goBack() {
    if (window.history.length > 1) window.history.back();
    else onNavigate("home");
  }

  return (
    <nav className="public-nav" aria-label="Navegação principal">
      <button type="button" className="text-left" onClick={() => onNavigate("home")} aria-label="Ir para o início">
        <Brand />
      </button>
      <div className="flex items-center gap-2">
        {showBack && (
          <Button type="button" variant="ghost" onClick={onBack ?? goBack} aria-label="Voltar para a página anterior">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6M9 12h12" />
            </svg>
            <span className="hidden sm:inline">Voltar</span>
          </Button>
        )}
        {action}
      </div>
    </nav>
  );
}

function CategoryIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M9 6h11M9 12h11M9 18h11" />
      <circle cx="4.5" cy="6" r="1" />
      <circle cx="4.5" cy="12" r="1" />
      <circle cx="4.5" cy="18" r="1" />
    </svg>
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
    danger: "border border-rose-300/20 bg-rose-300/10 text-rose-200 hover:border-red-600/70 hover:bg-red-800 hover:text-white",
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

function FilterDropdown<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  optionIcon,
  required = false,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  optionIcon?: ReactNode;
  required?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const optionsId = useId();
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));

  useEffect(() => {
    if (isOpen) optionRefs.current[activeIndex]?.focus();
  }, [activeIndex, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [isOpen]);

  function openMenu() {
    setActiveIndex(selectedIndex);
    setIsOpen(true);
  }

  function selectOption(optionValue: T) {
    onChange(optionValue);
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div ref={containerRef} className="filter-dropdown">
      <button
        ref={triggerRef}
        type="button"
        className="filter-dropdown-trigger"
        aria-label={ariaLabel}
        aria-required={required || undefined}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={optionsId}
        onClick={() => (isOpen ? setIsOpen(false) : openMenu())}
        onKeyDown={(event) => {
          if (!isOpen && ["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
            event.preventDefault();
            openMenu();
          }
        }}
      >
          <span className="filter-dropdown-value">
            {optionIcon && <span className="filter-dropdown-leading-icon">{optionIcon}</span>}
            <span className="filter-dropdown-label">{options[selectedIndex].label}</span>
          </span>
        <span
          className={`filter-dropdown-chevron ${isOpen ? "filter-dropdown-chevron-open" : ""}`}
          aria-hidden="true"
        />
      </button>
      {isOpen && (
        <div
          id={optionsId}
          className="filter-dropdown-menu"
          role="listbox"
          aria-label={ariaLabel}
        >
          {options.map((option, index) => (
            <button
              key={option.value}
              ref={(element) => { optionRefs.current[index] = element; }}
              type="button"
              role="option"
              aria-selected={value === option.value}
              tabIndex={activeIndex === index ? 0 : -1}
              className={`filter-dropdown-option ${value === option.value ? "filter-dropdown-option-selected" : ""}`}
              onFocus={() => setActiveIndex(index)}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  const direction = event.key === "ArrowDown" ? 1 : -1;
                  setActiveIndex((index + direction + options.length) % options.length);
                } else if (event.key === "Home" || event.key === "End") {
                  event.preventDefault();
                  setActiveIndex(event.key === "Home" ? 0 : options.length - 1);
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  setIsOpen(false);
                  triggerRef.current?.focus();
                }
              }}
              onClick={() => selectOption(option.value)}
            >
              {optionIcon && <span className="filter-dropdown-leading-icon">{optionIcon}</span>}
              <span className="filter-dropdown-label">{option.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ConfirmationDialog({
  title,
  description,
  itemName,
  imageUrl,
  confirmLabel,
  busyLabel,
  eyebrow,
  tone = "danger",
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  title: string;
  description: string;
  itemName: string;
  imageUrl?: string | null;
  confirmLabel: string;
  busyLabel: string;
  eyebrow?: string;
  tone?: "danger" | "warning";
  busy: boolean;
  error: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !busy) onCancel();
      }}
    >
      <section
        className={`confirmation-dialog panel confirmation-dialog-${tone}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirmation-title"
        aria-describedby="confirmation-description"
      >
        <div className="flex items-start gap-4">
          <span className={`confirmation-icon confirmation-icon-${tone}`} aria-hidden="true">
            {tone === "danger" ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" />
                <path d="M7.5 12h9" />
              </svg>
            )}
          </span>
          <div className="min-w-0">
            <p className={`confirmation-eyebrow confirmation-eyebrow-${tone}`}>
              {eyebrow ?? (tone === "danger" ? "Confirmar exclusão" : "Confirmar indisponibilidade")}
            </p>
            <h2 id="confirmation-title" className="mt-1 text-xl font-semibold text-white">
              {title}
            </h2>
          </div>
        </div>
        <div className="confirmation-item">
          {imageUrl ? (
            <img src={imageUrl} alt="" />
          ) : (
            <span className="confirmation-item-placeholder" aria-hidden="true">M</span>
          )}
          <span className="min-w-0 break-words font-medium text-white/85">{itemName}</span>
        </div>
        <p id="confirmation-description" className="text-sm leading-6 text-white/55">
          {description}
        </p>
        {error && <Feedback message={error} />}
        <div className="confirmation-actions">
          <Button type="button" variant="secondary" autoFocus disabled={busy} onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="button" variant="primary" disabled={busy} onClick={onConfirm}>
            {busy ? busyLabel : confirmLabel}
          </Button>
        </div>
      </section>
    </div>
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
          MenuGo · Operação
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

function RouteIcon({ route }: { route: ProtectedAdminRoute }) {
  const icons: Record<ProtectedAdminRoute, ReactNode> = {
    dashboard: (
      <>
        <rect x="3" y="3" width="8" height="8" rx="1.5" />
        <rect x="13" y="3" width="8" height="5" rx="1.5" />
        <rect x="13" y="10" width="8" height="11" rx="1.5" />
        <rect x="3" y="13" width="8" height="8" rx="1.5" />
      </>
    ),
    kitchen: (
      <>
        <path d="M4 13a8 8 0 0 1 16 0" />
        <path d="M3 13h18l-2 7H5l-2-7Z" />
        <path d="M12 5V3M5 7 3.5 5.5M19 7l1.5-1.5" />
      </>
    ),
    categories: (
      <>
        <path d="M9 6h11M9 12h11M9 18h11" />
        <circle cx="4.5" cy="6" r="1" />
        <circle cx="4.5" cy="12" r="1" />
        <circle cx="4.5" cy="18" r="1" />
      </>
    ),
    products: (
      <>
        <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
        <path d="m12 12 8-4.5M12 12v9M12 12 4 7.5" />
      </>
    ),
    tables: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M9 4v16M15 4v16M3 10h18" />
      </>
    ),
    accounts: (
      <>
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
        <path d="M9 8h6M9 12h6M9 16h3" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 1.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5v.1h-2.6v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1-1.8-1.8.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H6.4v-2.6h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1 1.8-1.8.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.5v-.1H15v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1 1.8 1.8-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.1V14h-.1a1.7 1.7 0 0 0-1.5 1Z" />
      </>
    ),
  };

  return (
    <svg
      className="nav-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {icons[route]}
    </svg>
  );
}

function AdminLayout({
  route,
  session,
  onNavigate,
  onLogout,
  children,
}: {
  route: ProtectedAdminRoute;
  session: AuthSession;
  onNavigate: (route: AdminRoute) => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const userInitial = session.user.name.trim().charAt(0).toUpperCase() || "U";
  const backRoute = defaultAdminRoute(session.user.role);

  function navItems() {
    return (Object.entries(routeLabels) as Array<[ProtectedAdminRoute, string]>)
      .filter(([path]) => canAccessRoute(session.user.role, path))
      .map(([path, label]) => (
        <button
          key={path}
          type="button"
          onClick={() => {
            onNavigate(path);
            setMenuOpen(false);
          }}
          className={`nav-link ${route === path ? "nav-link-active" : ""}`}
        >
          <RouteIcon route={path} />
          {label}
        </button>
      ));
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
        </div>
        <nav className="grid gap-1 px-3" aria-label="Navegação administrativa">
          {navItems()}
        </nav>
        <div className="admin-sidebar-footer mt-auto border-t border-white/[0.07] p-4">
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
          aria-label="Fechar navegação"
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
          {route !== backRoute && (
            <button
              type="button"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 text-xs font-medium text-white/75 transition hover:bg-white/[0.08] sm:px-3 lg:hidden"
              aria-label={`Voltar para ${routeLabels[backRoute]}`}
              onClick={() => onNavigate(backRoute)}
            >
              <svg
                className="h-4 w-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m15 18-6-6 6-6M9 12h12" />
              </svg>
              <span className="hidden sm:inline">Voltar</span>
            </button>
          )}
          <div className="hidden text-sm text-white/40 sm:block">
            Painel <span className="px-2 text-white/20">/</span>
            <span className="text-white/75">{routeLabels[route as keyof typeof routeLabels]}</span>
          </div>
          <span className="min-w-0 truncate text-sm text-white/75 sm:hidden">
            {routeLabels[route]}
          </span>
          <span className="ml-auto hidden items-center gap-2 text-xs text-white/45 sm:inline-flex">
            <span className={`status-dot ${session ? "status-online" : ""}`} />
            Ambiente de operação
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
        <PublicNavigation
          onNavigate={onNavigate}
          showBack={false}
          action={<Button className="home-header-action" variant="secondary" onClick={() => onNavigate("login")}>Acesso da equipe</Button>}
        />
        <section className="grid flex-1 items-center gap-12 py-14 lg:grid-cols-[1fr_0.9fr] lg:gap-16">
          <div className="max-w-2xl">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-orange-300/20 bg-orange-300/[0.08] px-3.5 py-2 text-sm text-orange-100">
              <span className="h-1.5 w-1.5 rounded-full bg-orange-300" />
              DA COZINHA À MESA
            </div>
            <h1 className="text-5xl font-semibold leading-[1.08] tracking-[-0.055em] sm:text-6xl lg:text-7xl">
              Sua cozinha,
              <br />
              <span className="headline-gradient">no ritmo certo.</span>
            </h1>
            <p className="mt-7 max-w-lg text-base leading-7 text-white/55 sm:text-lg sm:leading-8">
              Receba pedidos com mais organização e deixe sua equipe livre para
              fazer o que sabe fazer melhor: servir bem.
            </p>
            <div className="home-actions mt-10 flex flex-wrap items-center gap-3">
              <Button onClick={() => onNavigate("register")}>Começar agora</Button>
              <Button variant="ghost" onClick={() => onNavigate("login")}>Entrar na área da equipe</Button>
            </div>
          </div>
          <div className="kitchen-message" role="note">
            <div className="kitchen-illustration" aria-hidden="true">
              <span className="steam steam-one" />
              <span className="steam steam-two" />
              <span className="steam steam-three" />
              <svg viewBox="0 0 220 150" fill="none">
                <path className="kitchen-cloche" d="M53 91h114M67 91c0-30 18-51 43-51s43 21 43 51M104 29h12" />
                <path className="kitchen-cloche-handle" d="M102 28c0-7 4-11 8-11s8 4 8 11" />
                <path className="kitchen-plate" d="M35 98c8 25 34 37 75 37s67-12 75-37H35Z" />
                <path className="kitchen-plate-line" d="M48 111h124" />
                <circle className="kitchen-spark" cx="34" cy="53" r="3" />
                <circle className="kitchen-spark" cx="188" cy="68" r="3" />
              </svg>
            </div>
            <span className="ticket-mark" aria-hidden="true">✓</span>
            <span>
              <span className="block text-xs font-semibold uppercase tracking-[0.16em] text-white/50">Feito para servir</span>
              <span className="mt-2 block text-xl font-semibold text-white/90">Com carinho, sempre.</span>
            </span>
          </div>
        </section>
        <footer className="flex flex-col gap-2 border-t border-white/[0.07] py-5 text-xs text-white/35 sm:flex-row sm:items-center sm:justify-between">
          <span>MenuGo — pedidos organizados, serviço mais leve.</span>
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
                ownerName: values.ownerName,
                email: values.email,
                password: values.password,
                phone: values.phone || undefined,
              }
            : {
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
      <div className="mx-auto w-full max-w-6xl">
        <PublicNavigation
          onNavigate={onNavigate}
          onBack={() => onNavigate("home")}
          action={<Button variant="ghost" onClick={() => onNavigate(isRegister ? "login" : "register")}>
            {isRegister ? "Já tenho uma conta" : "Criar conta"}
          </Button>}
        />
      </div>
      <div className="hidden mx-auto flex w-full max-w-6xl items-center justify-between">
        <button type="button" className="text-left" onClick={() => onNavigate("home")} aria-label="Voltar ao início">
          <Brand />
        </button>
        <Button variant="ghost" onClick={() => onNavigate(isRegister ? "login" : "register")}>
          {isRegister ? "Já tenho uma conta" : "Criar conta"}
        </Button>
      </div>
      <div className="mx-auto grid min-h-[calc(100vh-7rem)] w-full max-w-6xl items-center gap-12 py-10 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="hidden max-w-md lg:block">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-orange-200/70">
            {isRegister ? "Comece por aqui" : "Bem-vindo de volta"}
          </p>
          <h1 className="text-5xl font-semibold leading-tight tracking-tight">
            {isRegister ? "Seu restaurante, mais conectado." : "Sua operação em boas mãos."}
          </h1>
          <p className="mt-5 text-base leading-7 text-white/45">
            Gerencie o catálogo, as mesas e os indicadores do seu restaurante em um só painel.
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
                ? "Cadastre o responsável e os dados iniciais do estabelecimento."
                : "Entre com seu e-mail e senha."}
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
                <Field label="Telefone (opcional)">
                  <TextInput
                    autoComplete="tel"
                    maxLength={30}
                    value={values.phone}
                    onChange={(event) => update("phone", event.target.value)}
                    placeholder="(11) 99999-9999"
                  />
                </Field>
                <Field label="Nome do responsável">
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
            ) : null}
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
            {isRegister ? "Já possui uma conta?" : "Ainda não tem uma conta?"}{" "}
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
  const [exportStatus, setExportStatus] = useState("");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let fetching = false;
    setLoading(true);
    const loadDashboard = async () => {
      if (fetching) return;
      fetching = true;
      try {
        const result = await apiRequest<DashboardData>(
          `/api/dashboard?date=${encodeURIComponent(date)}`,
          { signal: controller.signal },
        );
        if (active) {
          setData(result);
          setError("");
        }
      } catch (requestError) {
        if (active && !controller.signal.aborted) setError(getErrorMessage(requestError));
      } finally {
        fetching = false;
        if (active) setLoading(false);
      }
    };
    void loadDashboard();
    const timer = window.setInterval(() => void loadDashboard(), 5000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
    };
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
        title="Visão geral"
        description="Acompanhe os pedidos e os principais indicadores da operação."
        action={
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Data dos pedidos">
              <TextInput type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </Field>
            <Field label="Status para exportação">
              <FilterDropdown
                ariaLabel="Filtrar CSV por status"
                options={[
                  { value: "", label: "Todos os status" },
                  ...allOrderStatuses.map((status) => ({ value: status, label: orderStatusLabels[status] })),
                ]}
                value={exportStatus}
                onChange={setExportStatus}
              />
            </Field>
            <a
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-orange-300 px-4 py-2 text-sm font-semibold text-[#24130c] transition hover:bg-orange-200"
              href={`/api/dashboard/orders.csv?date=${encodeURIComponent(date)}${exportStatus ? `&status=${encodeURIComponent(exportStatus)}` : ""}`}
            >
              Exportar CSV
            </a>
          </div>
        }
      />
      {error && <Feedback message={error} />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <article key={card.label} className="panel metric-card">
            <div className="metric-label flex items-center gap-2">
              <span className={`metric-badge metric-${card.tone}`} aria-hidden="true" />
              <p className="text-sm text-white/45">{card.label}</p>
            </div>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-white">
              {loading ? "—" : card.value}
            </p>
            <p className="mt-3 text-xs text-white/30">Período selecionado</p>
          </article>
        ))}
      </div>
      <div className="mt-6 grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
        <section className="panel min-w-0 p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Pedidos recentes</h2>
              <p className="mt-1 text-sm text-white/40">Movimentação do período selecionado</p>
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
                    <th>Horário</th>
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
            <EmptyState title="Nenhum pedido neste período" description="Os pedidos recebidos aparecerão aqui." />
          )}
        </section>
        <section className="panel p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-orange-200/70">Atalhos</p>
          <h2 className="mt-2 text-lg font-semibold">Acesse sua operação</h2>
          <p className="mt-1 text-sm leading-6 text-white/40">Va direto para as areas mais usadas do painel.</p>
          <div className="mt-5 grid gap-2">
            <Shortcut route="kitchen" label="Acessar cozinha" />
            <Shortcut route="products" label="Gerenciar produtos" />
            <Shortcut route="tables" label="Ver mesas e QR Codes" />
            <Shortcut route="categories" label="Organizar categorias" />
          </div>
          <div className="mt-6 rounded-2xl border border-orange-300/10 bg-orange-300/[0.045] p-4 text-sm leading-6 text-white/50">
            O valor exibido considera pedidos não cancelados. Ele não representa necessariamente receita recebida.
          </div>
        </section>
      </div>
    </>
  );
}

const activeOrderStatuses: OrderStatus[] = ["RECEIVED", "PREPARING", "READY"];
const allOrderStatuses: OrderStatus[] = [
  "RECEIVED",
  "PREPARING",
  "READY",
  "DELIVERED",
  "CANCELLED",
];
const kitchenOrderFilters: Array<{ value: KitchenOrderFilter; label: string }> = [
  { value: "active", label: "Em andamento" },
  { value: "all", label: "Todos os pedidos" },
  { value: "RECEIVED", label: "Recebidos" },
  { value: "PREPARING", label: "Em preparo" },
  { value: "READY", label: "Prontos" },
  { value: "DELIVERED", label: "Entregues" },
  { value: "CANCELLED", label: "Cancelados" },
];

function nextKitchenAction(
  status: OrderStatus,
  role: string,
): { status: OrderStatus; label: string } | null {
  const isManager = role === "OWNER" || role === "MANAGER";
  if (status === "RECEIVED" && (isManager || role === "KITCHEN")) {
    return { status: "PREPARING", label: "Iniciar preparo" };
  }
  if (status === "PREPARING" && (isManager || role === "KITCHEN")) {
    return { status: "READY", label: "Marcar pronto" };
  }
  if (status === "READY" && (isManager || role === "SERVER")) {
    return { status: "DELIVERED", label: "Marcar entregue" };
  }
  return null;
}

function formatElapsed(createdAt: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(createdAt).getTime()) / 60_000));
  return minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function KitchenPage({ role }: { role: string }) {
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [tableAccounts, setTableAccounts] = useState<TableAccount[]>([]);
  const [selectedKitchenGroups, setSelectedKitchenGroups] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<KitchenOrderFilter>("active");
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<KitchenOrderDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [cancellingOrder, setCancellingOrder] = useState<KitchenOrder | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [newOrderCount, setNewOrderCount] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundNotice, setSoundNotice] = useState("");
  const [mergingTables, setMergingTables] = useState(false);
  const [pendingKitchenMerge, setPendingKitchenMerge] = useState<{ tableIds: string[]; tableNames: string[] } | null>(null);
  const [draggedOrderId, setDraggedOrderId] = useState("");
  const [dragOverStatus, setDragOverStatus] = useState<OrderStatus | "">("");
  const knownReceivedOrders = useRef<{ date: string; ids: Set<string> } | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const draggingRef = useRef(false);

  async function toggleSound() {
    if (soundEnabled) {
      setSoundEnabled(false);
      return;
    }
    try {
      const context = audioContext.current ?? new window.AudioContext();
      audioContext.current = context;
      await context.resume();
      setSoundEnabled(true);
      setSoundNotice("");
    } catch {
      setSoundEnabled(false);
      setSoundNotice("O navegador bloqueou o áudio. Os alertas visuais continuam ativos.");
    }
  }

  function playNewOrderSound() {
    const context = audioContext.current;
    if (!soundEnabled || !context) return;
    try {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = 880;
      gain.gain.setValueAtTime(0.12, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.35);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.35);
    } catch {
      setSoundEnabled(false);
      setSoundNotice("O áudio não está disponível. Os alertas visuais continuam ativos.");
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let fetching = false;
    setLoading(true);
    const loadOrders = async () => {
      if (fetching || draggingRef.current) return;
      fetching = true;
      const query = new URLSearchParams({ status: statusFilter });
      if (date) query.set("date", date);
      try {
        const result = await apiRequest<KitchenOrder[]>(
          `/api/kitchen/orders?${query.toString()}`,
          { signal: controller.signal },
        );
        let receivedOrders = result.filter((order) => order.status === "RECEIVED");
        if (statusFilter !== "active" && statusFilter !== "all" && statusFilter !== "RECEIVED") {
          const receivedQuery = new URLSearchParams({ status: "RECEIVED" });
          if (date) receivedQuery.set("date", date);
          receivedOrders = await apiRequest<KitchenOrder[]>(
            `/api/kitchen/orders?${receivedQuery.toString()}`,
            { signal: controller.signal },
          );
        }
        if (active) {
          setOrders(result);
          setError("");
          const receivedIds = new Set(receivedOrders.map((order) => order.id));
          const known = knownReceivedOrders.current;
          if (known?.date === date) {
            const addedCount = receivedOrders.filter((order) => !known.ids.has(order.id)).length;
            if (addedCount > 0) {
              setNewOrderCount((current) => current + addedCount);
              playNewOrderSound();
            }
          }
          knownReceivedOrders.current = { date, ids: receivedIds };
        }
      } catch (loadError) {
        if (active && !controller.signal.aborted) setError(getErrorMessage(loadError));
      } finally {
        fetching = false;
        if (active) setLoading(false);
      }
    };
    void loadOrders();
    const timer = window.setInterval(() => void loadOrders(), 5000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [date, soundEnabled, statusFilter]);

  useEffect(() => {
    let active = true;
    const loadTableAccounts = async () => {
      try {
        const result = await apiRequest<TableAccount[]>("/api/tables/accounts");
        if (active) setTableAccounts(result);
      } catch (loadError) {
        if (active) setError(getErrorMessage(loadError));
      }
    };
    void loadTableAccounts();
    const timer = window.setInterval(() => void loadTableAccounts(), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  async function showDetails(order: KitchenOrder) {
    setDetailsLoading(true);
    setError("");
    try {
      setSelectedOrder(
        await apiRequest<KitchenOrderDetails>(`/api/kitchen/orders/${order.id}`),
      );
    } catch (detailsError) {
      setError(getErrorMessage(detailsError));
    } finally {
      setDetailsLoading(false);
    }
  }

  async function changeStatus(order: KitchenOrder, status: OrderStatus, reason?: string) {
    setBusyOrderId(order.id);
    setError("");
    try {
      const updated = await apiRequest<KitchenOrderDetails>(
        `/api/kitchen/orders/${order.id}/status`,
        {
          method: "PATCH",
          body: jsonBody({ status, reason }),
        },
      );
      const remainsVisible =
        statusFilter === "all" ||
        statusFilter === updated.status ||
        (statusFilter === "active" && activeOrderStatuses.includes(updated.status));
      setOrders((current) =>
        remainsVisible
          ? current.map((item) => item.id === updated.id ? updated : item)
          : current.filter((item) => item.id !== updated.id),
      );
      setSelectedOrder((current) => current?.id === updated.id ? updated : current);
      if (status === "CANCELLED") {
        setCancellingOrder(null);
        setCancelReason("");
      }
      setDraggedOrderId("");
      setDragOverStatus("");
    } catch (updateError) {
      setError(getErrorMessage(updateError));
    } finally {
      setBusyOrderId("");
    }
  }

  async function submitCancellation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cancellingOrder || !cancelReason.trim()) return;
    await changeStatus(cancellingOrder, "CANCELLED", cancelReason.trim());
  }

  function requestKitchenTableMerge() {
    const selectedAccounts = tableAccounts.filter((account) => selectedKitchenGroups.includes(account.groupId));
    const tableIds = selectedAccounts.flatMap((account) => account.tableIds);
    const tableNames = selectedAccounts.flatMap((account) => account.tableNames);
    if (selectedAccounts.length < 2 || tableIds.length < 2) return;
    setError("");
    setPendingKitchenMerge({ tableIds, tableNames });
  }

  async function mergeKitchenTables() {
    if (!pendingKitchenMerge) return;
    setMergingTables(true);
    setError("");
    try {
      await apiRequest("/api/tables/merge", {
        method: "POST",
        body: jsonBody({ tableIds: pendingKitchenMerge.tableIds }),
      });
      setSelectedKitchenGroups([]);
      setPendingKitchenMerge(null);
      setTableAccounts(await apiRequest<TableAccount[]>("/api/tables/accounts"));
      setSuccess(`Mesas ${pendingKitchenMerge.tableNames.join(" + ")} juntadas em uma única comanda. A fila foi atualizada.`);
    } catch (mergeError) {
      setError(getErrorMessage(mergeError));
    } finally {
      setMergingTables(false);
    }
  }

  const visibleStatuses = statusFilter === "active"
    ? activeOrderStatuses
    : statusFilter === "all"
      ? allOrderStatuses
      : [statusFilter];
  const isManager = role === "OWNER" || role === "MANAGER";

  function canDropOrder(order: KitchenOrder, targetStatus: OrderStatus) {
    return nextKitchenAction(order.status, role)?.status === targetStatus;
  }

  return (
    <>
      <PageHeader
        title="Cozinha"
        description="Acompanhe a fila de pedidos e atualize cada etapa da operação."
        action={
          <div className="flex flex-wrap items-end gap-3">
            <Button
              type="button"
              variant={soundEnabled ? "primary" : "secondary"}
              aria-pressed={soundEnabled}
              onClick={() => void toggleSound()}
            >
              {soundEnabled ? "Desativar som" : "Ativar som"}
            </Button>
            <div className="w-48 max-w-full shrink-0">
              <Field label="Status">
                <FilterDropdown
                  ariaLabel="Filtrar por status"
                  options={kitchenOrderFilters}
                  value={statusFilter}
                  onChange={setStatusFilter}
                />
              </Field>
            </div>
            <div className="w-48 max-w-full shrink-0">
              <Field label="Data">
                <TextInput type="date" value={date} onChange={(event) => setDate(event.target.value)} />
              </Field>
            </div>
            {selectedKitchenGroups.length >= 2 && (
              <Button type="button" disabled={mergingTables} onClick={requestKitchenTableMerge}>
                {mergingTables ? "Juntando..." : "Juntar mesas selecionadas"}
              </Button>
            )}
          </div>
        }
      />
      {error && <Feedback message={error} />}
      {success && <Feedback message={success} kind="success" />}
      {soundNotice && <Feedback message={soundNotice} />}
      {newOrderCount > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-200/30 bg-orange-300/10 px-4 py-3 text-sm text-orange-100" role="alert" aria-live="assertive">
          <span>{newOrderCount} novo(s) pedido(s) recebido(s).</span>
          <Button type="button" variant="ghost" onClick={() => setNewOrderCount(0)}>Dispensar alerta</Button>
        </div>
      )}
      <p className="mb-5 text-xs text-white/35">
        Atualização automática a cada 5 segundos. O alerta sonoro é opcional; a fila continua visível se o áudio estiver bloqueado.
      </p>
      {tableAccounts.length > 0 && (
        <section className="panel mb-5 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Mesas e comandas</h2>
              <p className="mt-1 text-xs text-white/40">Selecione duas ou mais mesas para juntar os pedidos na mesma comanda.</p>
            </div>
            <span className="text-xs text-white/40">{selectedKitchenGroups.length} selecionada(s)</span>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {tableAccounts.map((account) => (
              <div key={account.groupId} className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 text-sm transition hover:border-orange-200/25">
                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={selectedKitchenGroups.includes(account.groupId)}
                    disabled={mergingTables}
                    onChange={() => setSelectedKitchenGroups((current) => current.includes(account.groupId)
                      ? current.filter((id) => id !== account.groupId)
                      : [...current, account.groupId])}
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-white/85">{account.tableName}</span>
                    <span className="mt-1 block text-xs text-white/40">{account.orderCount} pedido(s) · {formatCurrency(account.totalCents)}</span>
                  </span>
                </label>
                {account.orders.length > 0 && (
                  <div className="mt-3 grid gap-2 border-t border-white/[0.07] pt-3">
                    {account.orders.map((order) => (
                      <div key={order.id} className="rounded-lg border border-white/[0.06] bg-black/10 p-2.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-white/75">Pedido #{order.publicNumber} · {order.tableName}</span>
                          <span className="font-semibold text-orange-200">{formatCurrency(order.totalCents)}</span>
                        </div>
                        <ul className="mt-2 grid gap-1 text-xs text-white/55">
                          {order.items.map((item, index) => (
                            <li key={`${order.id}-${item.productName}-${index}`} className="flex justify-between gap-2">
                              <span>{item.quantity} × {item.productName}</span>
                              <span>{formatCurrency(item.unitPriceCents * item.quantity)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
      {loading ? (
        <LoadingPanel label="Buscando pedidos..." />
      ) : orders.length === 0 ? (
        <EmptyState
          title={statusFilter === "active" ? "Nenhum pedido em andamento" : "Nenhum pedido encontrado"}
          description="Pedidos desta operação aparecerão aqui quando estiverem disponíveis."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {visibleStatuses.map((status) => {
            const statusOrders = orders.filter((order) => order.status === status);
            return (
              <section
                key={status}
                className={`panel min-w-0 p-4 sm:p-5 kitchen-status-column ${dragOverStatus === status ? "kitchen-status-column-drag-over" : ""}`}
                onDragOver={(event) => {
                  if (orders.some((order) => order.id === draggedOrderId && canDropOrder(order, status))) {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    setDragOverStatus(status);
                  }
                }}
                onDragLeave={(event) => {
                  if (event.currentTarget === event.target) setDragOverStatus("");
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const order = orders.find((item) => item.id === draggedOrderId);
                  setDragOverStatus("");
                  if (order && canDropOrder(order, status)) void changeStatus(order, status);
                }}
              >
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="font-semibold">{orderStatusLabels[status]}</h2>
                  <span className="text-xs text-white/40">{statusOrders.length}</span>
                </div>
                {statusOrders.length === 0 ? (
                  <p className="py-5 text-center text-sm text-white/35">Nenhum pedido.</p>
                ) : (
                  <div className="grid gap-3">
                    {statusOrders.map((order) => {
                      const action = nextKitchenAction(order.status, role);
                      return (
                        <article
                          key={order.id}
                          draggable={Boolean(action)}
                          className={`kitchen-order-card rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 ${draggedOrderId === order.id ? "kitchen-order-card-dragging" : ""}`}
                          onDragStart={(event) => {
                            if (!action) return;
                            draggingRef.current = true;
                            setDraggedOrderId(order.id);
                            event.dataTransfer.effectAllowed = "move";
                            event.dataTransfer.setData("text/plain", order.id);
                          }}
                          onDragEnd={() => {
                            draggingRef.current = false;
                            setDraggedOrderId("");
                            setDragOverStatus("");
                          }}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h3 className="font-semibold">Pedido #{order.publicNumber}</h3>
                              <p className="mt-1 text-xs text-white/45">
                                {order.tableName} · {formatDateTime(order.createdAt)} · {formatElapsed(order.createdAt)}
                              </p>
                            </div>
                            <StatusPill status={order.status} />
                          </div>
                          <ul className="mt-4 grid gap-2 text-sm">
                            {order.items.map((item, index) => (
                              <li key={`${item.productName}-${index}`} className="border-t border-white/[0.06] pt-2">
                                <span className="text-white/80">{item.quantity} × {item.productName}</span>
                                {item.note && <span className="mt-1 block text-xs text-orange-100/70">Obs.: {item.note}</span>}
                              </li>
                            ))}
                          </ul>
                          <div className="mt-4 flex items-center justify-between border-t border-white/[0.08] pt-3">
                            <span className="text-sm font-semibold text-white/75">{formatCurrency(order.totalCents)}</span>
                            <Button variant="ghost" onClick={() => void showDetails(order)}>
                              {detailsLoading && selectedOrder?.id === order.id ? "Carregando..." : "Detalhes"}
                            </Button>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {action && (
                              <Button
                                disabled={busyOrderId === order.id}
                                onClick={() => void changeStatus(order, action.status)}
                              >
                                {busyOrderId === order.id ? "Salvando..." : action.label}
                              </Button>
                            )}
                            {isManager && (
                              <Button
                                variant="danger"
                                disabled={busyOrderId === order.id}
                                onClick={() => {
                                  setCancellingOrder(order);
                                  setCancelReason("");
                                }}
                              >
                                Cancelar pedido
                              </Button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {selectedOrder && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedOrder(null);
        }}>
          <section className="panel w-full max-w-2xl p-5 sm:p-7" role="dialog" aria-modal="true" aria-labelledby="kitchen-order-title">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-orange-200/70">Detalhe do pedido</p>
                <h2 id="kitchen-order-title" className="mt-2 text-2xl font-semibold">#{selectedOrder.publicNumber} · {selectedOrder.tableName}</h2>
                <p className="mt-1 text-sm text-white/45">{formatDateTime(selectedOrder.createdAt)} · {formatCurrency(selectedOrder.totalCents)}</p>
              </div>
              <Button variant="ghost" aria-label="Fechar detalhes" onClick={() => setSelectedOrder(null)}>Fechar</Button>
            </div>
            <h3 className="mt-6 font-semibold">Itens</h3>
            <ul className="mt-3 grid gap-2">
              {selectedOrder.items.map((item, index) => (
                <li key={`${item.productName}-${index}`} className="rounded-xl border border-white/[0.07] p-3 text-sm">
                  {item.quantity} × {item.productName} · {formatCurrency(item.unitPriceCents * item.quantity)}
                  {item.note && <p className="mt-1 text-xs text-orange-100/70">Obs.: {item.note}</p>}
                </li>
              ))}
            </ul>
            <h3 className="mt-6 font-semibold">Histórico de status</h3>
            <ol className="mt-3 grid gap-3">
              {selectedOrder.statusHistory.map((entry, index) => (
                <li key={`${entry.status}-${entry.createdAt}-${index}`} className="rounded-xl border border-white/[0.07] p-3 text-sm">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-medium">{orderStatusLabels[entry.status]}</span>
                    <time className="text-xs text-white/40">{formatDateTime(entry.createdAt)}</time>
                  </div>
                  <p className="mt-1 text-xs text-white/45">{entry.actorName ?? "Pedido recebido pelo sistema"}</p>
                  {entry.reason && <p className="mt-1 text-xs text-rose-200">Motivo: {entry.reason}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}

      {cancellingOrder && (
        <div className="modal-backdrop" role="presentation">
          <form
            className="panel w-full max-w-lg p-5 sm:p-7"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-order-title"
            onSubmit={(event) => void submitCancellation(event)}
          >
            <h2 id="cancel-order-title" className="text-xl font-semibold">Cancelar pedido #{cancellingOrder.publicNumber}</h2>
            <p className="mt-2 text-sm text-white/45">Informe o motivo para registrar no histórico do pedido.</p>
            <Field label="Motivo do cancelamento">
              <TextArea required maxLength={500} value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} />
            </Field>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="ghost" disabled={busyOrderId === cancellingOrder.id} onClick={() => setCancellingOrder(null)}>Voltar</Button>
              <Button type="submit" variant="danger" disabled={busyOrderId === cancellingOrder.id || !cancelReason.trim()}>
                {busyOrderId === cancellingOrder.id ? "Cancelando..." : "Confirmar cancelamento"}
              </Button>
            </div>
          </form>
        </div>
      )}
      {pendingKitchenMerge && (
        <ConfirmationDialog
          title="Confirmar junção das mesas?"
          eyebrow="Confirmar junção"
          itemName={pendingKitchenMerge.tableNames.join(" + ")}
          description="Os pedidos das mesas selecionadas passarão a fazer parte da mesma comanda. Essa ação vale para o atendimento atual."
          confirmLabel="Confirmar junção"
          busyLabel="Juntando mesas..."
          tone="warning"
          busy={mergingTables}
          error={error}
          onCancel={() => {
            setPendingKitchenMerge(null);
            setError("");
          }}
          onConfirm={() => void mergeKitchenTables()}
        />
      )}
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
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [categoryToDeactivate, setCategoryToDeactivate] = useState<Category | null>(null);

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

  async function toggleCategory(category: Category): Promise<boolean> {
    setBusy(true);
    setError("");
    setSuccess("");
    let updated = false;
    try {
      await apiRequest<Category>(`/api/categories/${category.id}`, {
        method: "PATCH",
        body: jsonBody({ active: !category.active }),
      });
      updated = true;
      await loadCategories();
      setSuccess(category.active ? "Categoria desativada." : "Categoria ativada.");
    } catch (updateError) {
      setError(getErrorMessage(updateError));
    } finally {
      setBusy(false);
    }
    return updated;
  }

  async function confirmCategoryDeactivation() {
    if (!categoryToDeactivate) return;
    if (await toggleCategory(categoryToDeactivate)) {
      setCategoryToDeactivate(null);
    }
  }

  async function deleteCategory() {
    if (!categoryToDelete) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest<void>(`/api/categories/${categoryToDelete.id}`, { method: "DELETE" });
      setCategoryToDelete(null);
      await loadCategories();
      setSuccess("Categoria apagada.");
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
    } finally {
      setBusy(false);
    }
  }

  async function moveCategory(category: Category, direction: -1 | 1) {
    const ordered = [...categories].sort(
      (left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name),
    );
    const currentIndex = ordered.findIndex((item) => item.id === category.id);
    const targetIndex = currentIndex + direction;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= ordered.length) return;
    [ordered[currentIndex], ordered[targetIndex]] = [ordered[targetIndex], ordered[currentIndex]];

    setBusy(true);
    setError("");
    setSuccess("");
    try {
      setCategories(await apiRequest<Category[]>("/api/categories/order", {
        method: "PATCH",
        body: jsonBody({ ids: ordered.map((item) => item.id) }),
      }));
      setSuccess("Ordem das categorias atualizada.");
    } catch (moveError) {
      setError(getErrorMessage(moveError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Categorias"
        description="Organize o catálogo e controle quais categorias ficam visíveis para os clientes."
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
          <EmptyState title="Seu catálogo começa aqui" description="Adicione uma categoria para organizar os produtos do restaurante." />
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
                        {category.active ? "Visível no catálogo" : "Categoria desativada"}
                      </span>
                    </span>
                    <span
                      className={`state-dot ${category.active ? "state-dot-on" : ""}`}
                      role="img"
                      aria-label={category.active ? "Categoria ativa" : "Categoria inativa"}
                    />
                    <Button
                      variant="secondary"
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
                      onClick={() => {
                        if (category.active) {
                          setError("");
                          setCategoryToDeactivate(category);
                        } else {
                          void toggleCategory(category);
                        }
                      }}
                    >
                      {category.active ? "Desativar" : "Ativar"}
                    </Button>
                    <Button
                      variant="danger"
                      disabled={busy}
                      onClick={() => {
                        setError("");
                        setCategoryToDelete(category);
                      }}
                    >
                      Apagar
                    </Button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
      {categoryToDelete && (
        <ConfirmationDialog
          title="Apagar categoria?"
          description="A categoria só pode ser apagada quando não há produtos vinculados. Mova ou apague os produtos antes de continuar."
          itemName={categoryToDelete.name}
          confirmLabel="Apagar categoria"
          busyLabel="Apagando..."
          busy={busy}
          error={error}
          onConfirm={() => void deleteCategory()}
          onCancel={() => {
            setCategoryToDelete(null);
            setError("");
          }}
        />
      )}
      {categoryToDeactivate && (
        <ConfirmationDialog
          title="Desativar categoria?"
          description="A categoria deixará de ficar visível para os clientes no cardápio. Você poderá ativá-la novamente quando quiser."
          itemName={categoryToDeactivate.name}
          confirmLabel="Desativar categoria"
          busyLabel="Atualizando..."
          eyebrow="Confirmar desativação"
          tone="warning"
          busy={busy}
          error={error}
          onConfirm={() => void confirmCategoryDeactivation()}
          onCancel={() => {
            setCategoryToDeactivate(null);
            setError("");
          }}
        />
      )}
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
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [productToMakeUnavailable, setProductToMakeUnavailable] = useState<Product | null>(null);
  const [productToDeactivate, setProductToDeactivate] = useState<Product | null>(null);
  const [openProductActions, setOpenProductActions] = useState<string | null>(null);
  const productActionsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openProductActions) return;

    function closeOnOutsideClick(event: PointerEvent) {
      if (!productActionsRef.current?.contains(event.target as Node)) {
        setOpenProductActions(null);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        productActionsRef.current?.querySelector<HTMLButtonElement>(".product-actions-toggle")?.focus();
        setOpenProductActions(null);
      }
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [openProductActions]);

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
    if (!categories.some((category) => category.active && category.id === draft.categoryId)) {
      setError("Selecione uma categoria.");
      return;
    }
    const priceValue = Number(draft.price.replace(",", "."));
    const priceCents = Math.round(priceValue * 100);
    if (!Number.isFinite(priceValue) || priceCents < 0 || priceCents > 100_000_000) {
      setError("Informe um preço válido.");
      return;
    }
    if (!Number.isSafeInteger(priceCents)) {
      setError("O preço deve ter no máximo duas casas decimais.");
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

  async function toggleProduct(product: Product): Promise<boolean> {
    setBusy(true);
    setError("");
    setSuccess("");
    let updated = false;
    try {
      await apiRequest<Product>(`/api/products/${product.id}`, {
        method: "PATCH",
        body: jsonBody({ available: !product.available }),
      });
      updated = true;
      await loadData();
      setSuccess(product.available ? "Produto marcado como indisponível." : "Produto disponível.");
    } catch (updateError) {
      setError(getErrorMessage(updateError));
    } finally {
      setBusy(false);
    }
    return updated;
  }

  async function confirmProductUnavailable() {
    if (!productToMakeUnavailable) return;
    if (await toggleProduct(productToMakeUnavailable)) {
      setProductToMakeUnavailable(null);
    }
  }

  async function toggleActive(product: Product) {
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

  async function confirmProductDeactivation() {
    if (!productToDeactivate) return;
    await toggleActive(productToDeactivate);
    setProductToDeactivate(null);
  }

  async function deleteProduct() {
    if (!productToDelete) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest<void>(`/api/products/${productToDelete.id}`, { method: "DELETE" });
      setProductToDelete(null);
      await loadData();
      setSuccess("Produto apagado. Os pedidos anteriores foram preservados.");
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
    } finally {
      setBusy(false);
    }
  }

  async function moveProduct(product: Product, direction: -1 | 1) {
    const categoryId = product.category?.id;
    if (!categoryId) return;
    const ordered = products
      .filter((item) => item.category?.id === categoryId)
      .sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name));
    const currentIndex = ordered.findIndex((item) => item.id === product.id);
    const targetIndex = currentIndex + direction;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= ordered.length) return;
    [ordered[currentIndex], ordered[targetIndex]] = [ordered[targetIndex], ordered[currentIndex]];

    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest<Product[]>(`/api/products/order`, {
        method: "PATCH",
        body: jsonBody({ categoryId, ids: ordered.map((item) => item.id) }),
      });
      await loadData();
      setSuccess("Ordem dos produtos atualizada.");
    } catch (moveError) {
      setError(getErrorMessage(moveError));
    } finally {
      setBusy(false);
    }
  }

  const filteredProducts = products
    .filter((product) => {
      const matchesText = `${product.name} ${product.description ?? ""}`.toLowerCase().includes(query.toLowerCase());
      const matchesCategory = categoryFilter === "all" || product.category?.id === categoryFilter;
      return matchesText && matchesCategory;
    })
    .sort((left, right) => {
      const leftCategoryOrder = categories.find((category) => category.id === left.category?.id)?.sortOrder ?? 0;
      const rightCategoryOrder = categories.find((category) => category.id === right.category?.id)?.sortOrder ?? 0;
      return leftCategoryOrder - rightCategoryOrder ||
        (left.category?.name ?? "").localeCompare(right.category?.name ?? "") ||
        left.sortOrder - right.sortOrder ||
        left.name.localeCompare(right.name);
    });

  return (
    <>
      <PageHeader
        title="Produtos"
        description="Mantenha o catálogo atualizado com preços, categorias e disponibilidade."
        action={<Button onClick={beginCreate} disabled={!categories.some((category) => category.active)}>Novo produto</Button>}
      />
      {error && <Feedback message={error} />}
      {success && <Feedback message={success} kind="success" />}
      {showForm && (
        <section className="panel mb-6 p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{editing ? "Editar produto" : "Novo produto"}</h2>
              <p className="mt-1 text-sm text-white/40">Campos com * são obrigatórios.</p>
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
                <FilterDropdown
                  required
                  ariaLabel="Escolher categoria do produto"
                  options={[
                    { value: "", label: "Selecione" },
                    ...categories.filter((category) => category.active).map((category) => ({
                      value: category.id,
                      label: category.name,
                    })),
                  ]}
                  value={draft.categoryId}
                  onChange={(categoryId) => setDraft({ ...draft, categoryId })}
                />
              </Field>
              <Field label="Preço (R$) *">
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
              <Field label="Descrição (opcional)">
                <TextArea maxLength={1000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
              </Field>
              <label className="flex items-center gap-3 self-center rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-sm text-white/70">
                <input type="checkbox" checked={draft.available} onChange={(event) => setDraft({ ...draft, available: event.target.checked })} />
                Disponível para pedidos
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
          <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nome ou descrição" aria-label="Buscar produtos" />
          <FilterDropdown
            ariaLabel="Filtrar por categoria"
            optionIcon={<CategoryIcon />}
            options={[
              { value: "all", label: "Todas as categorias" },
              ...categories.map((category) => ({ value: category.id, label: category.name })),
            ]}
            value={categoryFilter}
            onChange={setCategoryFilter}
          />
        </div>
        {loading ? (
          <LoadingPanel />
        ) : categories.length === 0 ? (
          <EmptyState title="Adicione uma categoria primeiro" description="Os produtos precisam estar vinculados a uma categoria." />
        ) : filteredProducts.length === 0 ? (
          <EmptyState title="Nenhum produto encontrado" description="Cadastre um produto ou ajuste os filtros de busca." />
        ) : (
          <div className="products-grid grid gap-3">
            {filteredProducts.map((product) => (
              <article key={product.id} className="list-row product-card">
                {product.imageUrl ? (
                  <img className="product-thumb" src={product.imageUrl} alt="" loading="lazy" />
                ) : (
                  <span className="product-thumb product-thumb-empty" aria-hidden="true">M</span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="products-page-name flex flex-wrap items-center gap-2">
                    {product.name}
                    {!product.active && <span className="status-pill status-pill-red">Desativado</span>}
                  </span>
                  <span className="mt-1 block truncate text-xs text-white/40">
                    {product.category?.name ?? "Sem categoria"} · {product.available ? "Disponível" : "Indisponível"}
                  </span>
                </span>
                <span className="hidden shrink-0 whitespace-nowrap text-sm font-semibold text-white/75 sm:block">{formatCurrency(product.priceCents)}</span>
                <div className="product-actions-container" ref={openProductActions === product.id ? productActionsRef : null}>
                  <button
                    type="button"
                    className="product-actions-toggle"
                    aria-label={`${openProductActions === product.id ? "Ocultar" : "Mostrar"} ações de ${product.name}`}
                    aria-expanded={openProductActions === product.id}
                    aria-controls={`product-actions-${product.id}`}
                    onClick={() => setOpenProductActions((current) => current === product.id ? null : product.id)}
                  >
                    <span>Ações</span>
                    <span className={`product-actions-chevron ${openProductActions === product.id ? "product-actions-chevron-open" : ""}`} aria-hidden="true" />
                  </button>
                  <div
                    id={`product-actions-${product.id}`}
                    className="product-card-actions"
                    hidden={openProductActions !== product.id}
                  >
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => {
                        setOpenProductActions(null);
                        beginEdit(product);
                      }}
                    >
                      Editar
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => {
                        setOpenProductActions(null);
                        if (product.available) {
                          setError("");
                          setProductToMakeUnavailable(product);
                        } else {
                          void toggleProduct(product);
                        }
                      }}
                    >
                      {product.available ? "Indisponibilizar" : "Disponibilizar"}
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => {
                        setOpenProductActions(null);
                        if (product.active) {
                          setError("");
                          setProductToDeactivate(product);
                        } else {
                          void toggleActive(product);
                        }
                      }}
                    >
                      {product.active ? "Desativar" : "Reativar"}
                    </Button>
                    <Button
                      variant="danger"
                      disabled={busy}
                      onClick={() => {
                        setOpenProductActions(null);
                        setError("");
                        setProductToDelete(product);
                      }}
                    >
                      Apagar
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      {productToDelete && (
        <ConfirmationDialog
          title="Apagar produto?"
          description="O produto será removido do catálogo. Os pedidos anteriores continuam mostrando o nome e o preço registrados na compra."
          itemName={productToDelete.name}
          imageUrl={productToDelete.imageUrl}
          confirmLabel="Apagar produto"
          busyLabel="Apagando..."
          busy={busy}
          error={error}
          onConfirm={() => void deleteProduct()}
          onCancel={() => {
            setProductToDelete(null);
            setError("");
          }}
        />
      )}
      {productToMakeUnavailable && (
        <ConfirmationDialog
          title="Indisponibilizar produto?"
          description="Clientes não poderão fazer novos pedidos deste produto enquanto ele estiver indisponível. Você poderá disponibilizá-lo novamente quando quiser."
          itemName={productToMakeUnavailable.name}
          imageUrl={productToMakeUnavailable.imageUrl}
          confirmLabel="Indisponibilizar"
          busyLabel="Atualizando..."
          tone="warning"
          busy={busy}
          error={error}
          onConfirm={() => void confirmProductUnavailable()}
          onCancel={() => {
            setProductToMakeUnavailable(null);
            setError("");
          }}
        />
      )}
      {productToDeactivate && (
        <ConfirmationDialog
          title="Desativar produto?"
          description="O produto deixará de aparecer no cardápio e não poderá receber novos pedidos. Você poderá reativá-lo novamente quando quiser."
          itemName={productToDeactivate.name}
          imageUrl={productToDeactivate.imageUrl}
          confirmLabel="Desativar produto"
          busyLabel="Atualizando..."
          eyebrow="Confirmar desativação"
          tone="warning"
          busy={busy}
          error={error}
          onConfirm={() => void confirmProductDeactivation()}
          onCancel={() => {
            setProductToDeactivate(null);
            setError("");
          }}
        />
      )}
    </>
  );
}

function TablesPage({ restaurantSlug }: { restaurantSlug: string }) {
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<DiningTable | null>(null);
  const [editName, setEditName] = useState("");
  const [qrTable, setQrTable] = useState<DiningTable | null>(null);
  const [tableToDelete, setTableToDelete] = useState<DiningTable | null>(null);
  const [tableToDeactivate, setTableToDeactivate] = useState<DiningTable | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [selectedTableIds, setSelectedTableIds] = useState<string[]>([]);
  const [pendingMergeTables, setPendingMergeTables] = useState<DiningTable[] | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const deletingTable = useRef(false);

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

  async function confirmTableDeactivation() {
    if (!tableToDeactivate) return;
    await toggleTable(tableToDeactivate);
    setTableToDeactivate(null);
  }

  async function deleteTable() {
    if (!tableToDelete || deletingTable.current) return;
    deletingTable.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest<void>(`/api/tables/${tableToDelete.id}`, { method: "DELETE" });
      setTableToDelete(null);
      setSuccess("A mesa foi apagada com sucesso.");
      try {
        await loadTables();
      } catch {
        setSuccess("A mesa foi apagada com sucesso, mas não foi possível atualizar a lista. Recarregue a página.");
      }
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
    } finally {
      deletingTable.current = false;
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

  async function mergeTables() {
    if (!pendingMergeTables || pendingMergeTables.length < 2) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest("/api/tables/merge", {
        method: "POST",
        body: jsonBody({ tableIds: pendingMergeTables.map((table) => table.id) }),
      });
      setPendingMergeTables(null);
      setSelectedTableIds([]);
      await loadTables();
      setSuccess(`Mesas ${pendingMergeTables.map((table) => table.name).join(" + ")} juntadas em uma única comanda.`);
    } catch (mergeError) {
      setError(getErrorMessage(mergeError));
    } finally {
      setBusy(false);
    }
  }

  function tableUrl(table: DiningTable) {
    const configuredOrigin = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "");
    const appOrigin = configuredOrigin || window.location.origin;
    return `${appOrigin}/#/menu/${encodeURIComponent(restaurantSlug)}/${table.id}`;
  }

  return (
    <>
      <PageHeader
        title="Mesas e QR Codes"
        description="Cadastre as mesas e gere um QR Code exclusivo para cada uma."
        action={selectedTableIds.length >= 2 ? (
          <Button
            type="button"
            disabled={busy}
            onClick={() => setPendingMergeTables(tables.filter((table) => selectedTableIds.includes(table.id)))}
          >
            Juntar mesas selecionadas
          </Button>
        ) : undefined}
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
          <div className="grid gap-3">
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
                      <div className="flex min-w-0 items-start gap-3">
                        <input
                          type="checkbox"
                          checked={selectedTableIds.includes(table.id)}
                          disabled={!table.active || busy}
                          onChange={(event) => setSelectedTableIds((current) => event.target.checked
                            ? [...current, table.id]
                            : current.filter((id) => id !== table.id))}
                          aria-label={`Selecionar ${table.name} para juntar`}
                          className="mt-1 shrink-0"
                        />
                        <div>
                          <h3 className="font-semibold text-white/85">{table.name}</h3>
                        <p className="mt-1 text-xs text-white/35">{table.active ? "Ativa para novos pedidos" : "Desativada"}</p>
                        </div>
                      </div>
                      <span className={`state-dot ${table.active ? "state-dot-on" : ""}`} />
                    </div>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <Button variant="secondary" onClick={() => setQrTable(table)}>Ver QR Code</Button>
                      <Button variant="secondary" disabled={busy} onClick={() => {
                        setEditing(table);
                        setEditName(table.name);
                      }}>Editar</Button>
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() => {
                          if (table.active) {
                            setError("");
                            setTableToDeactivate(table);
                          } else {
                            void toggleTable(table);
                          }
                        }}
                      >
                        {table.active ? "Desativar" : "Ativar"}
                      </Button>
                      <Button
                        variant="danger"
                        disabled={busy}
                        onClick={() => {
                          setError("");
                          setTableToDelete(table);
                        }}
                      >
                        Apagar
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
            {!qrTable.active && <p className="mt-3 text-sm text-amber-200">Esta mesa está desativada.</p>}
            <Button className="mt-6 no-print" onClick={() => window.print()}>Imprimir QR Code</Button>
          </section>
        </div>
      )}
      {tableToDelete && (
        <ConfirmationDialog
          title="Apagar mesa?"
          description="Mesas com pedidos ou fechamentos de comanda não podem ser apagadas para preservar o histórico. Desative uma mesa já utilizada."
          itemName={tableToDelete.name}
          confirmLabel="Apagar mesa"
          busyLabel="Apagando..."
          busy={busy}
          error={error}
          onConfirm={() => void deleteTable()}
          onCancel={() => {
            setTableToDelete(null);
            setError("");
          }}
        />
      )}
      {tableToDeactivate && (
        <ConfirmationDialog
          title="Desativar mesa?"
          description="Novos pedidos para esta mesa serão bloqueados. Você poderá ativá-la novamente quando quiser."
          itemName={tableToDeactivate.name}
          confirmLabel="Desativar mesa"
          busyLabel="Atualizando..."
          eyebrow="Confirmar desativação"
          tone="warning"
          busy={busy}
          error={error}
          onConfirm={() => void confirmTableDeactivation()}
          onCancel={() => {
            setTableToDeactivate(null);
            setError("");
          }}
        />
      )}
      {pendingMergeTables && (
        <ConfirmationDialog
          title="Confirmar junção das mesas?"
          eyebrow="Confirmar junção"
          itemName={pendingMergeTables.map((table) => table.name).join(" + ")}
          description="Os pedidos das mesas selecionadas passarão a fazer parte da mesma comanda. Essa ação vale para o atendimento atual."
          confirmLabel="Confirmar junção"
          busyLabel="Juntando mesas..."
          tone="warning"
          busy={busy}
          error={error}
          onCancel={() => setPendingMergeTables(null)}
          onConfirm={() => void mergeTables()}
        />
      )}
    </>
  );
}

function AccountsPage() {
  const [accounts, setAccounts] = useState<TableAccount[]>([]);
  const [mergeRequests, setMergeRequests] = useState<TableMergeRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyTableId, setBusyTableId] = useState("");
  const [merging, setMerging] = useState(false);
  const [pendingMergeRequest, setPendingMergeRequest] = useState<TableMergeRequest | null>(null);
  const [pendingCloseAccount, setPendingCloseAccount] = useState<TableAccount | null>(null);
  const [pendingUnmergeAccount, setPendingUnmergeAccount] = useState<TableAccount | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadAccounts() {
    const [nextAccounts, nextRequests] = await Promise.all([
      apiRequest<TableAccount[]>("/api/tables/accounts"),
      apiRequest<TableMergeRequest[]>("/api/tables/merge-requests"),
    ]);
    setAccounts(nextAccounts);
    setMergeRequests(nextRequests);
  }

  useEffect(() => {
    loadAccounts()
      .catch((loadError: unknown) => setError(getErrorMessage(loadError)))
      .finally(() => setLoading(false));
  }, []);

  async function closeAccount(account: TableAccount) {
    setBusyTableId(account.groupId);
    setError("");
    setSuccess("");
    try {
      const closure = await apiRequest<AccountClosure>(
        `/api/tables/${account.groupId}/close-account`,
        { method: "POST" },
      );
      await loadAccounts();
      setSuccess(
        `${closure.notice} ${closure.orderCount} pedido(s), total de ${formatCurrency(closure.totalCents)}.`,
      );
      setPendingCloseAccount(null);
    } catch (closeError) {
      setError(getErrorMessage(closeError));
    } finally {
      setBusyTableId("");
    }
  }

  async function approveMergeRequest(request: TableMergeRequest) {
    setMerging(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/api/tables/merge-requests/${request.id}/approve`, { method: "POST" });
      await loadAccounts();
      setSuccess(`Mesas ${request.sourceTableName} + ${request.targetTableName} juntadas em uma única comanda.`);
      setPendingMergeRequest(null);
    } catch (approveError) {
      setError(getErrorMessage(approveError));
    } finally {
      setMerging(false);
    }
  }

  async function unmergeAccount(account: TableAccount) {
    setMerging(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/api/tables/${account.groupId}/unmerge`, { method: "POST" });
      await loadAccounts();
      setPendingUnmergeAccount(null);
      setSuccess(`Mesas ${account.tableNames.join(" + ")} desagrupadas com sucesso.`);
    } catch (unmergeError) {
      setError(getErrorMessage(unmergeError));
    } finally {
      setMerging(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Comandas por mesa"
        description="Consulte pedidos em aberto por mesa e registre manualmente o fechamento da conta."
      />
      <div className="mb-5 rounded-2xl border border-amber-300/20 bg-amber-300/[0.07] p-4 text-sm leading-6 text-amber-100/80" role="note">
        O fechamento apenas separa os pedidos da próxima comanda. Ele não processa nem comprova pagamento.
      </div>
      {error && <Feedback message={error} />}
      {success && <Feedback message={success} kind="success" />}
      {mergeRequests.length > 0 && (
        <section className="panel mb-5 p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Solicitações de junção</h2>
          <p className="mt-1 text-sm text-white/45">Clientes podem pedir a junção diretamente pelo cardápio da mesa.</p>
          <div className="mt-4 grid gap-3">
            {mergeRequests.map((request) => (
              <div key={request.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-200/15 bg-orange-200/[0.05] p-3">
                <div>
                  <p className="font-medium">{request.sourceTableName} + {request.targetTableName}</p>
                  <p className="mt-1 text-xs text-white/40">Solicitada em {formatDateTime(request.createdAt)}</p>
                </div>
                <Button type="button" disabled={merging} onClick={() => setPendingMergeRequest(request)}>
                  {merging ? "Salvando..." : "Confirmar junção"}
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}
      {pendingMergeRequest && (
        <ConfirmationDialog
          title="Confirmar junção das mesas?"
          eyebrow="Confirmar junção"
          itemName={`${pendingMergeRequest.sourceTableName} + ${pendingMergeRequest.targetTableName}`}
          description="Os pedidos das duas mesas passarão a fazer parte da mesma comanda. Essa ação será aplicada para o atendimento atual."
          confirmLabel="Confirmar junção"
          busyLabel="Juntando mesas..."
          tone="warning"
          busy={merging}
          error={error}
          onCancel={() => setPendingMergeRequest(null)}
          onConfirm={() => void approveMergeRequest(pendingMergeRequest)}
        />
      )}
      {pendingCloseAccount && (
        <ConfirmationDialog
          title="Fechar esta comanda?"
          eyebrow="Confirmar fechamento"
          itemName={pendingCloseAccount.tableName}
          description={`Será registrado o fechamento manual desta comanda no valor de ${formatCurrency(pendingCloseAccount.totalCents)}. Este procedimento não processa nem comprova o pagamento.`}
          confirmLabel="Fechar comanda"
          busyLabel="Fechando comanda..."
          tone="warning"
          busy={busyTableId === pendingCloseAccount.groupId}
          error={error}
          onCancel={() => setPendingCloseAccount(null)}
          onConfirm={() => void closeAccount(pendingCloseAccount)}
        />
      )}
      {pendingUnmergeAccount && (
        <ConfirmationDialog
          title="Desagrupar estas mesas?"
          eyebrow="Confirmar desagrupamento"
          itemName={pendingUnmergeAccount.tableNames.join(" + ")}
          description="As mesas deixarão de compartilhar a mesma comanda. Os pedidos já registrados continuarão no histórico atual."
          confirmLabel="Desagrupar mesas"
          busyLabel="Desagrupando..."
          tone="warning"
          busy={merging}
          error={error}
          onCancel={() => setPendingUnmergeAccount(null)}
          onConfirm={() => void unmergeAccount(pendingUnmergeAccount)}
        />
      )}
      {loading ? (
        <LoadingPanel label="Buscando comandas..." />
      ) : accounts.length === 0 ? (
        <EmptyState title="Nenhuma mesa ativa" description="Ative ou cadastre uma mesa para acompanhar comandas." />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {accounts.map((account) => (
            <section key={account.groupId} className="panel min-w-0 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-semibold">{account.tableName}</h2>
                  <p className="mt-1 text-sm text-white/45">
                    {account.orderCount} pedido(s) · {formatCurrency(account.totalCents)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={account.orderCount === 0 || busyTableId !== "" || merging}
                  onClick={() => setPendingCloseAccount(account)}
                >
                  {busyTableId === account.groupId ? "Fechando..." : "Fechar comanda"}
                </Button>
                {account.tableIds.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={merging || busyTableId !== ""}
                    onClick={() => setPendingUnmergeAccount(account)}
                  >
                    Desagrupar mesas
                  </Button>
                )}
              </div>
              {account.orders.length > 0 ? (
                <ul className="mt-5 grid gap-2">
                  {account.orders.map((order) => (
                    <li key={order.id} className="rounded-xl border border-white/[0.07] px-3 py-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span>
                          <span className="font-medium text-white/80">Pedido #{order.publicNumber}</span>
                          <span className="ml-2 text-xs text-white/40">{order.tableName} · {formatDateTime(order.createdAt)}</span>
                        </span>
                        <span className="flex items-center gap-3">
                          <StatusPill status={order.status} />
                          <span className="font-semibold text-white/75">{formatCurrency(order.totalCents)}</span>
                        </span>
                      </div>
                      {order.items.length > 0 && (
                        <div className="mt-3 grid gap-2 border-t border-white/[0.07] pt-3">
                          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/35">Detalhamento do pedido</p>
                          <ul className="grid gap-1 text-xs text-white/55">
                            {order.items.map((item, index) => (
                              <li key={`${order.id}-${item.productName}-${index}`} className="flex justify-between gap-3">
                                <span>{item.quantity} × {item.productName}</span>
                                <span className="shrink-0">{formatCurrency(item.unitPriceCents * item.quantity)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-5 rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-white/40">
                  Nenhum pedido nesta comanda.
                </p>
              )}
            </section>
          ))}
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
          estimatedPreparationMinutes: settings.estimatedPreparationMinutes,
        }),
      });
      setSettings(saved);
      onRestaurantUpdated(saved);
      setSuccess("Configurações salvas.");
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
        <PageHeader title="Restaurante" description="Atualize as informações públicas do estabelecimento." />
        {error && <Feedback message={error} />}
      </>
    );
  }

  return (
    <>
      <PageHeader title="Restaurante" description="Gerencie o perfil público e as configurações da operação." />
      {error && <Feedback message={error} />}
      {success && <Feedback message={success} kind="success" />}
      <form onSubmit={save} className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <section className="panel grid gap-5 p-5 sm:p-7">
          <div>
            <h2 className="text-lg font-semibold">Informações do estabelecimento</h2>
            <p className="mt-1 text-sm text-white/40">Esses dados podem aparecer no cardápio público.</p>
          </div>
          <Field label="Nome do restaurante">
            <TextInput required minLength={2} maxLength={100} value={settings.name} onChange={(event) => update("name", event.target.value)} />
          </Field>
          <Field label="Descrição">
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
          <Field label="Mensagem do cardápio" hint="A mensagem será exibida no cardápio do cliente.">
            <TextArea maxLength={500} value={settings.menuMessage ?? ""} onChange={(event) => update("menuMessage", event.target.value)} placeholder="Ex.: Seja bem-vindo! Consulte nossa equipe para informações sobre alergênicos." />
          </Field>
          <Field label="Estimativa de preparo (minutos)" hint="Informação aproximada exibida ao cliente; não altera o status do pedido.">
            <TextInput
              type="number"
              min={1}
              max={180}
              step={1}
              value={settings.estimatedPreparationMinutes ?? ""}
              onChange={(event) => update(
                "estimatedPreparationMinutes",
                event.target.value ? Number(event.target.value) : null,
              )}
              placeholder="Ex.: 25"
            />
          </Field>
          <Button type="submit" disabled={busy} className="w-fit">{busy ? "Salvando..." : "Salvar alterações"}</Button>
        </section>
        <aside className="grid content-start gap-5">
          <section className="panel p-5 sm:p-6">
            <h2 className="font-semibold">Recebimento de pedidos</h2>
            <p className="mt-2 text-sm leading-6 text-white/40">
              Controle se o restaurante está aberto para receber novos pedidos.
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
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/35">Identificador público</p>
            <p className="mt-2 text-lg font-semibold">@{settings.slug}</p>
            <p className="mt-2 text-sm leading-6 text-white/40">
              Este identificador é usado para diferenciar seu restaurante nos links públicos.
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
  const [activeCategoryId, setActiveCategoryId] = useState("");
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<MenuProduct | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [activeOrderToken, setActiveOrderToken] = useState(() =>
    sessionStorage.getItem("menugo-active-order-token") ?? "",
  );
  const [orderNotice, setOrderNotice] = useState("");
  const [mergeDialogOpen, setMergeDialogOpen] = useState(false);
  const [mergeTableMenuOpen, setMergeTableMenuOpen] = useState(false);
  const [mergeTableId, setMergeTableId] = useState("");
  const [mergeBusy, setMergeBusy] = useState(false);
  const [mergeNotice, setMergeNotice] = useState("");
  const idempotencyKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (slug && tableId) {
      sessionStorage.setItem("menugo-last-menu-path", `menu/${encodeURIComponent(slug)}/${encodeURIComponent(tableId)}`);
    }
  }, [slug, tableId]);

  useEffect(() => {
    const token = sessionStorage.getItem("menugo-active-order-token");
    if (!token) {
      setActiveOrderToken("");
      return;
    }
    const controller = new AbortController();
    const checkOrder = () => apiRequest<TrackedOrder>(`/api/public/orders/${encodeURIComponent(token)}`, { signal: controller.signal })
      .then((order) => {
        const finished = order.status === "DELIVERED" || order.status === "CANCELLED";
        if (finished) {
          sessionStorage.removeItem("menugo-active-order-token");
          setActiveOrderToken("");
          setOrderNotice("Você não tem pedido no momento.");
        } else {
          setActiveOrderToken(token);
          setOrderNotice("");
        }
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted && getErrorMessage(requestError).includes("não encontrado")) {
          sessionStorage.removeItem("menugo-active-order-token");
          setActiveOrderToken("");
          setOrderNotice("Você não tem pedido no momento.");
        }
      });
    void checkOrder();
    const timer = window.setInterval(() => void checkOrder(), 5000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [tableId, slug, menuRefresh]);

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
        setActiveCategoryId((current) =>
          result.categories.some((category) => category.id === current)
            ? current
            : "",
        );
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

  function scrollToCategory(categoryId: string) {
    setActiveCategoryId(categoryId);
    setCategoryMenuOpen(false);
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
    const newItemKey = existing?.key ?? createClientId();
    idempotencyKeyRef.current = null;
    setCart((current) => {
      if (existing) {
        return current.map((item) =>
          item.key === existing.key
            ? { ...item, quantity: Math.min(99, item.quantity + quantity) }
            : item,
        );
      }
      return [...current, { key: newItemKey, product: selectedProduct, quantity, note: note.trim() }];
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
          "Idempotency-Key": idempotencyKeyRef.current ??= createClientId(),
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
      sessionStorage.setItem("menugo-active-order-token", order.trackingToken);
      setCart([]);
      navigateToPath(`order-success/${encodeURIComponent(order.trackingToken)}`);
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setBusy(false);
    }
  }

  async function requestTableMerge() {
    if (!mergeTableId || mergeBusy) return;
    setMergeBusy(true);
    setError("");
    try {
      await apiRequest(`/api/public/menu/${encodeURIComponent(slug)}/${encodeURIComponent(tableId)}/merge-request`, {
        method: "POST",
        body: jsonBody({ targetTableId: mergeTableId }),
      });
      setMergeDialogOpen(false);
      setMergeTableMenuOpen(false);
      setMergeTableId("");
      setMergeNotice("Solicitação enviada. Aguarde o atendente confirmar a junção das mesas.");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setMergeBusy(false);
    }
  }

  return (
    <main className={`min-h-screen bg-[#171311] px-4 ${mode === "menu" && itemCount > 0 ? "pb-28 sm:pb-12" : "pb-12"} text-white sm:px-7`}>
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between border-b border-white/[0.08] py-5">
        <div className="inline-flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="sm:hidden"><Brand compact /></span>
          <span aria-hidden="true" className="hidden sm:inline-flex"><Brand /></span>
          <span className="sr-only">MenuGo</span>
        </div>
        <div className="flex items-center gap-2">
          {activeOrderToken && (
            <button
              type="button"
              onClick={() => navigateToPath(`track/${encodeURIComponent(activeOrderToken)}/${encodeURIComponent(`menu/${encodeURIComponent(slug)}/${encodeURIComponent(tableId)}`)}`)}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-sm font-semibold text-white hover:bg-white/10 sm:px-4"
            >
              Acompanhar pedido
            </button>
          )}
        <button
          type="button"
          onClick={() =>
            navigateToPath(
              `${mode === "cart" ? "menu" : "cart"}/${encodeURIComponent(slug)}/${encodeURIComponent(tableId)}`,
            )
          }
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-orange-200/20 bg-orange-200/10 px-3 text-sm font-semibold text-orange-100 hover:bg-orange-200/15 sm:px-4"
        >
          <svg
            className="h-4 w-4 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {mode === "cart" ? (
              <path d="m15 18-6-6 6-6M9 12h12" />
            ) : (
              <>
                <path d="M3 4h2l2.2 11h10.5l2-8H6" />
                <circle cx="9" cy="19" r="1.2" />
                <circle cx="17" cy="19" r="1.2" />
              </>
            )}
          </svg>
          {mode === "cart" ? "Voltar ao cardápio" : `Carrinho (${itemCount})`}
        </button>
        </div>
      </header>

      <div className="mx-auto max-w-5xl">
        {orderNotice && <div className="mt-5"><Feedback message={orderNotice} kind="success" /></div>}
        {loading ? (
          <div className="mt-10"><LoadingPanel label="Abrindo o cardápio..." /></div>
        ) : error && !menu ? (
          <section className="panel mt-10 p-6"><Feedback message={error} /></section>
        ) : menu ? (
          <>
            <section className="menu-hero">
              <div className="menu-cover">
                <div className="menu-cover-glow" aria-hidden="true" />
                <div className="menu-cover-content">
                  {menu.restaurant.logoUrl ? (
                    <img src={menu.restaurant.logoUrl} alt="" className="menu-cover-logo" />
                  ) : (
                    <span className="menu-cover-mark" aria-hidden="true">M</span>
                  )}
                  <div>
                    <span className="menu-cover-kicker">MenuGo · cardápio digital</span>
                    <strong>{menu.restaurant.receivingOrders ? "Cozinha aberta" : "Pedidos pausados"}</strong>
                  </div>
                </div>
                <span className="menu-cover-dots" aria-hidden="true">•••</span>
              </div>
              <p className="menu-hero-table">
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
              <div className="menu-service-info">
                <span className={`menu-service-status ${menu.restaurant.receivingOrders ? "menu-service-status-open" : "menu-service-status-paused"}`}>
                  <span aria-hidden="true" />
                  {menu.restaurant.receivingOrders ? "Recebendo pedidos" : "Pedidos pausados"}
                </span>
                <span className="menu-info-chip">Pedido para {menu.table.name}</span>
                <button
                  type="button"
                  disabled={menu.otherTables.length === 0}
                  title={menu.otherTables.length === 0 ? "Nenhuma outra mesa ativa no momento" : undefined}
                  className="menu-info-chip border border-orange-200/20 bg-orange-200/10 text-orange-100 transition hover:bg-orange-200/20 disabled:cursor-not-allowed disabled:opacity-45"
                  onClick={() => setMergeDialogOpen(true)}
                >
                  Juntar com outra mesa
                </button>
                {menu.restaurant.estimatedPreparationMinutes && (
                  <span className="menu-info-chip">
                    Preparo estimado · {menu.restaurant.estimatedPreparationMinutes} min
                  </span>
                )}
              </div>
              {mergeNotice && <div className="mt-4"><Feedback message={mergeNotice} kind="success" /></div>}
              {!menu.restaurant.receivingOrders && (
                <div className="mt-4"><Feedback message="Este restaurante está temporariamente sem receber pedidos." /></div>
              )}
            </section>

            {mode === "menu" ? (
              <>
                {feedback && <Feedback message={feedback} kind="success" />}
                {error && <Feedback message={error} />}
                <nav className="menu-category-nav sticky top-0 z-10 -mx-4 mb-7 border-y border-white/[0.08] bg-[#171311]/95 px-4 py-3 backdrop-blur sm:-mx-7 sm:px-7" aria-label="Categorias do cardápio">
                  <div className="menu-category-filter">
                    <button
                      type="button"
                      className="menu-category-filter-trigger"
                      aria-expanded={categoryMenuOpen}
                      onClick={() => setCategoryMenuOpen((open) => !open)}
                    >
                      <CategoryIcon className="h-4 w-4" />
                      <span>{activeCategoryId ? menu.categories.find((category) => category.id === activeCategoryId)?.name : "Todas as categorias"}</span>
                      <svg className={`menu-category-filter-chevron ${categoryMenuOpen ? "menu-category-filter-chevron-open" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>
                    {categoryMenuOpen && (
                      <div className="menu-category-dropdown" role="menu">
                        <button type="button" role="menuitem" aria-pressed={!activeCategoryId} onClick={() => scrollToCategory("")}>
                          Todas as categorias
                        </button>
                        {menu.categories.map((category) => (
                          <button key={category.id} type="button" role="menuitem" aria-pressed={activeCategoryId === category.id} onClick={() => scrollToCategory(category.id)}>
                            <span>{category.name}</span>
                            <span className="menu-category-count">{category.products.length}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </nav>
                {menu.categories.length === 0 ? (
                  <EmptyState title="Cardápio em preparação" description="Este restaurante ainda não publicou categorias." />
                ) : (
                  <div className="grid gap-9">
                    {menu.categories.filter((category) => !activeCategoryId || category.id === activeCategoryId).map((category) => (
                      <section key={category.id} id={`category-${category.id}`} className="scroll-mt-24">
                        <div className="menu-category-heading">
                          <h2 className="text-xl font-semibold">
                            <CategoryIcon className="menu-category-heading-icon" />
                            {category.name}
                          </h2>
                          <span>{category.products.length} {category.products.length === 1 ? "produto" : "produtos"}</span>
                        </div>
                        {category.products.length === 0 ? (
                          <p className="text-sm text-white/40">Nenhum item disponível nesta categoria.</p>
                        ) : (
                          <div className="grid gap-3">
                            {category.products.map((product) => (
                              <button
                                key={product.id}
                                type="button"
                                aria-label={`${product.name}, ${formatCurrency(product.priceCents)}. Toque para ver detalhes.`}
                                onClick={() => {
                                  setError("");
                                  setSelectedProduct(product);
                                  setQuantity(1);
                                  setNote("");
                                }}
                                className="menu-product-card flex min-h-28 gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 text-left transition hover:border-orange-200/25 hover:bg-white/[0.045]"
                              >
                                {product.imageUrl ? (
                                  <img src={product.imageUrl} alt="" className="menu-product-image h-20 w-20 shrink-0 rounded-xl object-cover" />
                                ) : (
                                  <span className="menu-product-placeholder" aria-hidden="true">{product.name.slice(0, 1).toUpperCase()}</span>
                                )}
                                <span className="min-w-0 flex-1">
                                  <span className="block font-semibold text-white/90">{product.name}</span>
                                  {product.description && <span className="mt-1 line-clamp-2 block text-sm leading-5 text-white/45">{product.description}</span>}
                                  {!product.description && <span className="mt-1 block text-xs text-white/40">Toque para ver detalhes e personalizar</span>}
                                  <span className="mt-3 block text-sm font-semibold text-orange-200">{formatCurrency(product.priceCents)}</span>
                                </span>
                                <span aria-hidden="true" className="menu-product-add-icon">
                                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                                    <path d="M12 5v14M5 12h14" />
                                  </svg>
                                </span>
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
                    <p className="text-white/60">Seu carrinho está vazio.</p>
                    <Button className="mt-5" onClick={() => navigateToPath(`menu/${encodeURIComponent(slug)}/${encodeURIComponent(tableId)}`)}>Ver cardápio</Button>
                  </div>
                ) : (
                  <>
                    {cart.some((item) => item.unavailable) && (
                      <Feedback message="Alguns itens deixaram de estar disponíveis. Remova-os para continuar." />
                    )}
                    <div className="mt-6 divide-y divide-white/[0.08]">
                      {cart.map((item) => (
                        <article key={item.key} className="flex flex-wrap items-center justify-between gap-4 py-4">
                          <div className="min-w-0 flex-1">
                            <h3 className="font-medium">{item.product.name}</h3>
                            {item.unavailable && <p className="mt-1 text-xs text-rose-200">Indisponível — remova do carrinho</p>}
                            {item.note && <p className="mt-1 text-xs text-white/40">Observação: {item.note}</p>}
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
                    <p className="mt-2 text-xs leading-5 text-white/35">O valor final será confirmado pelo servidor ao enviar o pedido.</p>
                    <Button className="mt-6 w-full" disabled={busy || !menu.restaurant.receivingOrders || cart.some((item) => item.unavailable)} onClick={() => void submitOrder()}>
                      {busy ? "Enviando pedido..." : "Confirmar pedido"}
                    </Button>
                    {error && (
                      <Button variant="secondary" className="mt-3 w-full" onClick={() => setMenuRefresh((value) => value + 1)}>
                        Atualizar cardápio e preços
                      </Button>
                    )}
                  </>
                )}
              </section>
            )}
          </>
        ) : null}
      </div>

      {mode === "menu" && menu && itemCount > 0 && (
        <div className="menu-mobile-cart-bar sm:hidden" aria-live="polite">
          <button
            type="button"
            onClick={() => navigateToPath(`cart/${encodeURIComponent(slug)}/${encodeURIComponent(tableId)}`)}
          >
            <span>
              <strong>{itemCount}</strong> {itemCount === 1 ? "item" : "itens"} no carrinho
            </span>
            <span className="menu-mobile-cart-total">
              {formatCurrency(subtotalCents)}
              <span>Ver carrinho</span>
            </span>
          </button>
        </div>
      )}
      {selectedProduct && (
        <div className="fixed inset-0 z-30 grid place-items-end bg-black/70 p-0 backdrop-blur-sm sm:place-items-center sm:p-4" role="presentation" onClick={(event) => {
          if (event.target === event.currentTarget) setSelectedProduct(null);
        }}>
          <section role="dialog" aria-modal="true" aria-labelledby="product-title" className="panel w-full max-w-lg rounded-b-none p-5 sm:rounded-2xl sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="product-title" className="text-xl font-semibold">{selectedProduct.name}</h2>
                {selectedProduct.description && <p className="mt-2 text-sm leading-6 text-white/50">{selectedProduct.description}</p>}
              </div>
              <button type="button" onClick={() => setSelectedProduct(null)} className="text-xl text-white/50" aria-label="Fechar">×</button>
            </div>
            <p className="mt-5 font-semibold text-orange-200">{formatCurrency(selectedProduct.priceCents)}</p>
            <Field label="Observação para a cozinha">
              <TextArea maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Ex.: sem cebola" />
            </Field>
            {error && <div className="mt-4"><Feedback message={error} /></div>}
            <div className="mt-5 grid gap-4 sm:flex sm:items-center sm:justify-between">
              <div className="flex items-center justify-center gap-3 sm:justify-start">
                <button type="button" className="quantity-button" aria-label="Diminuir quantidade" onClick={() => setQuantity((current) => Math.max(1, current - 1))}>-</button>
                <span className="min-w-5 text-center">{quantity}</span>
                <button type="button" className="quantity-button" aria-label="Aumentar quantidade" onClick={() => setQuantity((current) => Math.min(99, current + 1))}>+</button>
              </div>
              <Button type="button" className="w-full sm:w-auto" onClick={addProduct}>Adicionar · {formatCurrency(selectedProduct.priceCents * quantity)}</Button>
            </div>
          </section>
        </div>
      )}
      {menu && mergeDialogOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setMergeDialogOpen(false);
        }}>
          <section className="panel w-full max-w-md p-5 sm:p-7" role="dialog" aria-modal="true" aria-labelledby="merge-table-title">
            <h2 id="merge-table-title" className="text-xl font-semibold">Juntar mesas</h2>
            <p className="mt-2 text-sm text-white/55">Escolha a mesa do seu amigo. O atendente confirmará a junção em uma única comanda.</p>
            <div className="relative mt-5 text-sm font-medium text-white/75">
              Mesa para juntar
              <button
                type="button"
                className="merge-table-select mt-2 flex w-full items-center justify-between text-left"
                aria-expanded={mergeTableMenuOpen}
                onClick={() => setMergeTableMenuOpen((open) => !open)}
              >
                <span>{menu.otherTables.find((otherTable) => otherTable.id === mergeTableId)?.name ?? "Selecione uma mesa"}</span>
                <svg className={`merge-table-chevron ml-auto shrink-0 ${mergeTableMenuOpen ? "merge-table-chevron-open" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              {mergeTableMenuOpen && (
                <div className="merge-table-options" role="listbox" aria-label="Mesas disponíveis">
                  {menu.otherTables.map((otherTable) => (
                    <button
                      key={otherTable.id}
                      type="button"
                      role="option"
                      aria-selected={mergeTableId === otherTable.id}
                      className={`merge-table-option ${mergeTableId === otherTable.id ? "merge-table-option-selected" : ""}`}
                      onClick={() => {
                        setMergeTableId(otherTable.id);
                        setMergeTableMenuOpen(false);
                      }}
                    >
                      <span>{otherTable.name}</span>
                      {mergeTableId === otherTable.id && <span aria-hidden="true">✓</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setMergeDialogOpen(false)}>Cancelar</Button>
              <Button type="button" disabled={mergeBusy || !mergeTableId} onClick={() => void requestTableMerge()}>
                {mergeBusy ? "Enviando..." : "Enviar solicitação"}
              </Button>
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
  const menuPath = hashParts()[2] || sessionStorage.getItem("menugo-last-menu-path") || "";
  const menuHref = menuPath ? `#/${menuPath}` : "#/";
  const trackingHref = menuPath
    ? `#/track/${encodeURIComponent(token)}/${encodeURIComponent(menuPath)}`
    : `#/track/${encodeURIComponent(token)}`;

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
    const timer = window.setInterval(() => void loadOrder(), 5000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [token, refresh]);

  return (
    <main className="min-h-screen bg-[#171311] px-4 py-8 text-white sm:px-7">
      <div className="mx-auto max-w-2xl">
        <div aria-hidden="true"><Brand /></div>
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
          ) : !success && (order.status === "DELIVERED" || order.status === "CANCELLED") ? (
            <div className="mt-5 text-center">
              <h1 className="text-3xl font-semibold">Você não tem pedido</h1>
              <p className="mt-3 text-sm leading-6 text-white/50">
                Este pedido já foi finalizado. Volte ao cardápio para fazer um novo pedido.
              </p>
              <a
                href={menuHref}
                className="mt-7 inline-flex min-h-11 items-center justify-center rounded-xl bg-orange-300 px-5 text-sm font-semibold text-[#24130c] hover:bg-orange-200"
              >
                Voltar ao cardápio
              </a>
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
              {order.estimatedPreparationMinutes && (
                <p className="mt-4 rounded-xl border border-white/[0.08] p-4 text-sm text-white/55">
                  Estimativa informativa de preparo: aproximadamente {order.estimatedPreparationMinutes} min. O andamento real aparece no status abaixo.
                </p>
              )}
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
              <div className={`mt-7 grid gap-3 ${success ? "sm:grid-cols-2" : ""}`}>
                  <a
                    href={menuHref}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] px-4 text-sm font-semibold text-white hover:bg-white/10"
                  >
                    Voltar ao cardápio
                  </a>
                {success && <a
                    href={trackingHref}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-orange-300 px-4 text-sm font-semibold text-[#24130c] hover:bg-orange-200"
                  >
                    Acompanhar pedido
                  </a>}
              </div>
              <p className="mt-5 text-xs leading-5 text-white/35">Esta página atualiza automaticamente. Salve este link para voltar ao acompanhamento.</p>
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
    const query = new URLSearchParams(window.location.search);
    if (query.has("v")) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.hash}`);
    }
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
      navigate(defaultAdminRoute(session.user.role));
      return;
    }
    if (!session && isProtectedRoute(route)) navigate("login");
    if (session && isProtectedRoute(route) && !canAccessRoute(session.user.role, route)) {
      navigate(defaultAdminRoute(session.user.role));
    }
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
        <LoadingPanel label="Verificando sua sessão..." />
      </main>
    );
  }

  if (session && isProtectedRoute(route) && !canAccessRoute(session.user.role, route)) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#101116] text-white">
        <LoadingPanel label="Abrindo sua área de operação..." />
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
      case "accounts":
        page = <AccountsPage />;
        break;
      case "kitchen":
        page = <KitchenPage role={session.user.role} />;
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
          navigate(defaultAdminRoute(newSession.user.role));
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
