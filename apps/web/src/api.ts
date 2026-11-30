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

export interface TableAccount {
  groupId: string;
  tableId: string;
  tableIds: string[];
  tableNames: string[];
  tableName: string;
  closedAt: string | null;
  orders: Array<{
    id: string;
    publicNumber: number;
    tableName: string;
    status: OrderStatus;
    totalCents: number;
    createdAt: string;
    items: Array<{
      productName: string;
      quantity: number;
      unitPriceCents: number;
      note?: string;
    }>;
  }>;
  orderCount: number;
  totalCents: number;
}

export interface AccountClosure {
  groupId?: string;
  tableId: string;
  tableIds?: string[];
  closedAt: string;
  closedBy: string;
  orderCount: number;
  totalCents: number;
  notice: string;
  closureCount: number;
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
  sortOrder: number;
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
  estimatedPreparationMinutes: number | null;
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
    estimatedPreparationMinutes: number | null;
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
    estimatedPreparationMinutes: number | null;
  };
  table: { id: string; name: string };
  otherTables: Array<{ id: string; name: string }>;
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

export interface TableMergeRequest {
  id: string;
  sourceTableName: string;
  targetTableName: string;
  createdAt: string;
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
  estimatedPreparationMinutes: number | null;
  statusHistory: Array<{ status: string; createdAt: string }>;
}

export type OrderStatus =
  | "RECEIVED"
  | "PREPARING"
  | "READY"
  | "DELIVERED"
  | "CANCELLED";

export type KitchenOrderFilter = "active" | "all" | OrderStatus;

export interface KitchenOrder {
  id: string;
  publicNumber: number;
  tableName: string;
  status: OrderStatus;
  totalCents: number;
  createdAt: string;
  items: Array<{
    productName: string;
    unitPriceCents: number;
    quantity: number;
    note: string;
  }>;
}

export interface KitchenOrderDetails extends KitchenOrder {
  statusHistory: Array<{
    status: OrderStatus;
    actorName: string | null;
    reason: string | null;
    createdAt: string;
  }>;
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
      payload.error?.message ?? "Não foi possível concluir a operação.",
      response.status,
    );
  }
  return payload.data;
}
