import { API_BASE_URL, ENDPOINTS } from "./endpoints";
import type {
  AuthSession,
  BandDetails,
  BandSummary,
  CreateOrderPayload,
  LoginResponse,
  Order,
  User,
  VinylSummary,
} from "../types/models";

export const SESSION_STORAGE_KEY = "riffrecords_customer_session";

export class StoreApiError extends Error {
  status: number;
  code: string | null;
  traceId: string | null;

  constructor(
    status: number,
    message: string,
    code: string | null = null,
    traceId: string | null = null
  ) {
    super(message);
    this.name = "StoreApiError";
    this.status = status;
    this.code = code;
    this.traceId = traceId;
  }
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(atob(padded)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function isTokenExpired(token: string): boolean {
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") return true;
  return Date.now() >= payload.exp * 1000 - 5000;
}

export function readStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (!parsed?.token || !parsed?.user || isTokenExpired(parsed.token)) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return { token: parsed.token, user: parsed.user };
  } catch {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    return null;
  }
}

export function writeStoredSession(session: AuthSession): void {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export function clearStoredSession(): void {
  localStorage.removeItem(SESSION_STORAGE_KEY);
}

interface ApiFetchOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  auth?: boolean;
  onUnauthorized?: () => void;
  signal?: AbortSignal;
}

interface ProblemDetailsPayload {
  title?: string;
  detail?: string;
  code?: string;
  traceId?: string;
  errors?: Record<string, string[] | string>;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { method = "GET", body, auth = true, onUnauthorized, signal } = options;
  const headers: Record<string, string> = {};

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (auth) {
    const session = readStoredSession();
    if (!session?.token) {
      throw new StoreApiError(401, "Please sign in to continue.", "unauthorized");
    }
    headers["Authorization"] = `Bearer ${session.token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new StoreApiError(
      0,
      `Cannot reach RiffRecords API at ${API_BASE_URL}. Make sure the backend is running.`,
      "network_error"
    );
  }

  if (response.status === 204) {
    return null as T;
  }

  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("json");
  const data = isJson
    ? await response.json().catch(() => null)
    : await response.text().catch(() => "");

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let code: string | null = null;
    let traceId: string | null = null;

    if (data && typeof data === "object") {
      const pd = data as ProblemDetailsPayload;
      if (pd.errors && typeof pd.errors === "object") {
        const firstError = Object.values(pd.errors).flat()[0];
        message = firstError || pd.detail || pd.title || message;
      } else {
        message = pd.detail || pd.title || message;
      }
      code = pd.code || null;
      traceId = pd.traceId || null;
    } else if (typeof data === "string" && data.trim()) {
      message = data.trim();
    }

    if (response.status === 401 && auth) {
      clearStoredSession();
      onUnauthorized?.();
    }

    throw new StoreApiError(response.status, message, code, traceId);
  }

  return data as T;
}

export const storeApi = {
  getBands: (signal?: AbortSignal) =>
    apiFetch<BandSummary[]>(ENDPOINTS.bands, { auth: false, signal }),

  getBandById: async (id: string | number, signal?: AbortSignal): Promise<BandDetails | null> => {
    try {
      return await apiFetch<BandDetails>(`${ENDPOINTS.bands}/${encodeURIComponent(String(id))}`, {
        auth: false,
        signal,
      });
    } catch (err) {
      if (err instanceof StoreApiError && err.status === 404) {
        return null;
      }
      throw err;
    }
  },

  getVinyls: (signal?: AbortSignal) =>
    apiFetch<VinylSummary[]>(ENDPOINTS.vinyls, { auth: false, signal }),

  login: (email: string, password: string) =>
    apiFetch<LoginResponse>(`${ENDPOINTS.users}/login`, {
      method: "POST",
      body: { email, password },
      auth: false,
    }),

  register: (email: string, username: string, password: string) =>
    apiFetch<User>(`${ENDPOINTS.users}/register`, {
      method: "POST",
      body: { email, username, password },
      auth: false,
    }),

  getMe: (onUnauthorized?: () => void) =>
    apiFetch<User>(`${ENDPOINTS.users}/me`, { auth: true, onUnauthorized }),

  getMyOrders: (onUnauthorized?: () => void) =>
    apiFetch<Order[]>(ENDPOINTS.orders, { auth: true, onUnauthorized }),

  placeOrder: (payload: CreateOrderPayload, onUnauthorized?: () => void) =>
    apiFetch<Order>(ENDPOINTS.orders, {
      method: "POST",
      body: payload,
      auth: true,
      onUnauthorized,
    }),

  cancelOrder: (orderId: number, onUnauthorized?: () => void) =>
    apiFetch<null>(`${ENDPOINTS.orders}/${encodeURIComponent(String(orderId))}/cancel`, {
      method: "POST",
      auth: true,
      onUnauthorized,
    }),
};
