export interface AuthSession {
  user: {
    id: string;
    restaurantId: string;
    name: string;
    email: string;
    role: string;
  };
  restaurant: {
    id: string;
    name: string;
    slug: string;
  };
}

export interface Category {
  id: string;
  name: string;
  active: boolean;
  sortOrder: number;
}

export interface Product {
  id: string;
  category: Category | null;
  name: string;
  description?: string | null;
  priceCents: number;
  imageUrl?: string | null;
  active: boolean;
  available: boolean;
}

export interface DiningTable {
  id: string;
  name: string;
  active: boolean;
}

export interface RestaurantSettings {
  id: string;
  name: string;
  slug: string;
  description?: string;
  logoUrl?: string;
  phone?: string;
  email?: string;
  receivingOrders: boolean;
  menuMessage?: string;
}

export interface DashboardData {
  date: string;
  metrics: {
    ordersToday: number;
    ordersInProgress: number;
    ordersReady: number;
    orderValueCents: number;
  };
  recentOrders: Array<{
    id: string;
    publicNumber: number;
    tableName: string;
    status: string;
    totalCents: number;
    createdAt: string;
  }>;
}

export interface PublicMenu {
  restaurant: {
    name: string;
    slug: string;
    description: string;
    logoUrl: string;
    receivingOrders: boolean;
    menuMessage: string;
  };
  table: { id: string; name: string };
  categories: Array<{
    id: string;
    name: string;
    products: Array<{
      id: string;
      name: string;
      description: string;
      imageUrl: string;
      priceCents: number;
    }>;
  }>;
}

export interface PublicOrder {
  id: string;
  publicNumber: number;
  trackingToken: string;
  table: { name: string };
  status: string;
  totalCents: number;
  items: Array<{
    productName: string;
    unitPriceCents: number;
    quantity: number;
    note?: string;
  }>;
}

export interface TrackedOrder extends Omit<PublicOrder, "trackingToken"> {
  createdAt: string;
  statusHistory: Array<{ status: string; createdAt: string }>;
}

interface ApiResponse<T> {
  data: T;
  error?: { message?: string };
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: "same-origin",
  });
  if (response.status === 204) {
    return undefined as T;
  }

  const payload = (await response.json().catch(() => ({}))) as ApiResponse<T>;
  if (!response.ok) {
    throw new ApiError(
      payload.error?.message ?? "Nao foi possivel concluir a operacao.",
      response.status,
    );
  }
  return payload.data;
}
