import { demoApiRequest, isDemoMode } from "./demo-api";
const API_BASE_URL = import.meta.env['VITE_API_URL'] ?? "http://localhost:4000/api/v1";
const TOKEN_KEY = "supermarket_mis_token";
const ACTIVE_STORE_KEY = "supermarket_mis_active_store";

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: "ADMINISTRATOR" | "MANAGER" | "CASHIER" | "INVENTORY_STAFF";
  active: boolean;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}

export interface DashboardSale {
  id: string;
  date: string;
  cashierId: string;
  subtotal: string;
  discount: string;
  tax: string;
  total: string;
  payment: "CASH" | "MOBILE_MONEY" | "CARD";
  tendered: string;
  refunded: string;
  cashier: { id: string; name: string; email: string };
  items: Array<{
    id: string;
    productId: string;
    name: string;
    quantity: number;
    price: string;
    cost: string;
    product: { id: string; sku: string; unit: string };
  }>;
}

export interface DashboardOverview {
  period: { from: string; to: string; previousFrom: string; previousTo: string };
  currency: string;
  metrics: {
    revenue: number;
    transactions: number;
    units: number;
    profit: number;
    refunds: number;
    changes: { revenue: number | null; transactions: number | null; units: number | null; profit: number | null };
  };
  salesTrend: Array<{ date: string; revenue: number; transactions: number }>;
  paymentBreakdown: Array<{ payment: "CASH" | "MOBILE_MONEY" | "CARD"; transactions: number; revenue: number }>;
  topProducts: Array<{ productId: string; name: string; sku: string; unitsSold: number; revenue: number }>;
  inventory: {
    activeProducts: number;
    stockUnits: number;
    inventoryValueAtCost: number;
    lowStockCount: number;
    outOfStockCount: number;
    nearingExpiryCount: number;
    expiredCount: number;
    lowStockProducts: Array<{ id: string; name: string; sku: string; stock: number; minimum: number; unit: string }>;
    nearingExpiryProducts: Array<{ id: string; name: string; sku: string; stock: number; expiry: string | null; unit: string }>;
  };
  recentSales: DashboardSale[];
}

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

export function getAuthToken() {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string) {
  window.sessionStorage.setItem(TOKEN_KEY, token);
}

export function getActiveStoreId() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACTIVE_STORE_KEY);
}

export function setActiveStoreId(storeId: string) {
  window.localStorage.setItem(ACTIVE_STORE_KEY, storeId);
}

export function clearAuthToken() {
  if (typeof window !== "undefined") window.sessionStorage.removeItem(TOKEN_KEY);
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (isDemoMode()) return demoApiRequest<T>(path, init);
  const token = getAuthToken();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const storeId = getActiveStoreId();
  if (storeId) headers.set("X-Store-Id", storeId);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError("Cannot reach the MIS API. Check that the backend is running and VITE_API_URL is correct.", 0);
  }

  const payload = await response.json().catch(() => null) as { message?: string; data?: T } | null;
  if (!response.ok) throw new ApiError(payload?.message ?? `API request failed (${response.status}).`, response.status);
  if (!payload || payload.data === undefined) throw new ApiError("The API returned an unexpected response.", response.status);
  return payload.data;
}

export async function loginWithPassword(email: string, password: string) {
  const result = await apiRequest<LoginResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  setAuthToken(result.token);
  return result.user;
}

export async function getCurrentUser() {
  return apiRequest<AuthUser>("/auth/me");
}

export async function getDashboardOverview(from: string, to: string) {
  const query = new URLSearchParams({ from, to });
  return apiRequest<DashboardOverview>(`/dashboard/overview?${query.toString()}`);
}

export interface StoreWorkspace {
  id: string;
  name: string;
  slug: string;
  role: AuthUser["role"];
  createdAt: string;
}

export function getStores() {
  return apiRequest<StoreWorkspace[]>("/stores");
}

export function createStore(name: string) {
  return apiRequest<StoreWorkspace>("/stores", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}
