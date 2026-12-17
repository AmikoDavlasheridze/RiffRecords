import { API_BASE_URL, ENDPOINTS } from "./endpoints";
import type {
  AdminSession,
  AdminTrack,
  AdminUser,
  BandDetails,
  BandSummary,
  CreateVinylPayload,
  LoginResponse,
  Order,
  SaveBandPayload,
  UpdateVinylPayload,
  UpsertTrackPayload,
  UserMeResponse,
  VinylDetails,
  VinylSummary,
} from "../types/models";

const STORAGE_KEY = "riffrecords_admin_session";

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

// UserRole enum serializes as 0 for Admin (or "Admin" as string); JWT claim is always "Admin".
export function isAdminRole(roleValue: unknown, token?: string): boolean {
  if (roleValue === 0 || String(roleValue).toLowerCase() === "admin") {
    return true;
  }
  if (token) {
    const payload = decodeJwtPayload(token);
    if (payload && String(payload.role).toLowerCase() === "admin") {
      return true;
    }
  }
  return false;
}

export function getAdminSession(): AdminSession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminSession>;
    if (!parsed?.token || !parsed?.user || isTokenExpired(parsed.token)) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return { token: parsed.token, user: parsed.user };
  } catch {
    sessionStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

export function saveAdminSession(token: string, user: AdminUser): AdminSession {
  const session: AdminSession = { token, user };
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  return session;
}

export function clearAdminSession(): void {
  sessionStorage.removeItem(STORAGE_KEY);
}

export class ApiError extends Error {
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
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.traceId = traceId;
  }
}

let onUnauthorizedCallback: ((message: string) => void) | null = null;

export function setUnauthorizedHandler(fn: ((message: string) => void) | null): void {
  onUnauthorizedCallback = fn;
}

interface ApiFetchOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  auth?: boolean;
  skipUnauthorizedHook?: boolean;
}

interface ProblemDetailsPayload {
  title?: string;
  detail?: string;
  code?: string;
  traceId?: string;
  errors?: Record<string, string[] | string>;
}

async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const {
    method = "GET",
    body = undefined,
    auth = true,
    skipUnauthorizedHook = false,
  } = options;

  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (auth) {
    const session = getAdminSession();
    if (!session?.token) {
      if (!skipUnauthorizedHook && onUnauthorizedCallback) {
        onUnauthorizedCallback("Your session has expired. Please sign in again.");
      }
      throw new ApiError(401, "Session expired. Please sign in again.", "unauthorized");
    }
    headers["Authorization"] = `Bearer ${session.token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    const originHint = ` Make sure the backend is running and allows ${window.location.origin} in Cors:AllowedOrigins (restart/rebuild API after editing appsettings.json).`;
    throw new ApiError(0, `Cannot reach API at ${API_BASE_URL}.${originHint}`, "network_error");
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
        const firstField = Object.values(pd.errors).flat()[0];
        message = firstField || pd.detail || pd.title || message;
      } else {
        message = pd.detail || pd.title || message;
      }
      code = pd.code || null;
      traceId = pd.traceId || null;
    } else if (typeof data === "string" && data.trim()) {
      message = data.trim();
    }

    if (response.status === 401 && auth && !skipUnauthorizedHook && onUnauthorizedCallback) {
      clearAdminSession();
      onUnauthorizedCallback(
        "Your admin session expired (15-minute token). Please sign in again."
      );
    }

    throw new ApiError(response.status, message, code, traceId);
  }

  return data as T;
}

export async function loginAdmin(email: string, password: string): Promise<AdminUser> {
  const res = await apiFetch<LoginResponse>(`${ENDPOINTS.users}/login`, {
    method: "POST",
    body: { email, password },
    auth: false,
    skipUnauthorizedHook: true,
  });

  if (!res?.accessToken || !isAdminRole(res.role, res.accessToken)) {
    throw new ApiError(
      403,
      "Access denied. This console requires an Admin account.",
      "forbidden"
    );
  }

  const user: AdminUser = {
    id: res.id,
    email: res.email,
    username: res.username,
    role: "Admin",
  };

  saveAdminSession(res.accessToken, user);
  return user;
}

export async function verifyAdminSession(): Promise<AdminUser | null> {
  const session = getAdminSession();
  if (!session) return null;

  try {
    const me = await apiFetch<UserMeResponse>(`${ENDPOINTS.users}/me`, {
      auth: true,
      skipUnauthorizedHook: true,
    });

    if (!me || !isAdminRole(me.role, session.token)) {
      clearAdminSession();
      return null;
    }

    const user: AdminUser = {
      id: me.id,
      email: me.email,
      username: me.username,
      role: "Admin",
    };
    saveAdminSession(session.token, user);
    return user;
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      clearAdminSession();
      return null;
    }
    throw err;
  }
}

export const adminApi = {
  // Orders
  getAdminOrders: (status = "") => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    return apiFetch<Order[]>(`${ENDPOINTS.adminOrders}${qs}`);
  },
  getOrderById: (id: number) =>
    apiFetch<Order>(`${ENDPOINTS.orders}/${encodeURIComponent(String(id))}`),
  shipOrder: (id: number) =>
    apiFetch<null>(`${ENDPOINTS.orders}/${encodeURIComponent(String(id))}/ship`, {
      method: "POST",
    }),
  deliverOrder: (id: number) =>
    apiFetch<null>(`${ENDPOINTS.orders}/${encodeURIComponent(String(id))}/deliver`, {
      method: "POST",
    }),
  cancelOrder: (id: number) =>
    apiFetch<null>(`${ENDPOINTS.orders}/${encodeURIComponent(String(id))}/cancel`, {
      method: "POST",
    }),

  // Bands
  getBands: () => apiFetch<BandSummary[]>(ENDPOINTS.bands, { auth: false }),
  getBandDetails: (id: number) =>
    apiFetch<BandDetails>(`${ENDPOINTS.bands}/${encodeURIComponent(String(id))}`, {
      auth: false,
    }),
  createBand: (dto: SaveBandPayload) =>
    apiFetch<BandSummary>(ENDPOINTS.bands, { method: "POST", body: dto }),
  updateBand: (id: number, dto: SaveBandPayload) =>
    apiFetch<null>(`${ENDPOINTS.bands}/${encodeURIComponent(String(id))}`, {
      method: "PUT",
      body: dto,
    }),
  deleteBand: (id: number) =>
    apiFetch<null>(`${ENDPOINTS.bands}/${encodeURIComponent(String(id))}`, {
      method: "DELETE",
    }),

  // Vinyls & Tracks
  getVinyls: () => apiFetch<VinylSummary[]>(ENDPOINTS.vinyls, { auth: false }),
  getVinylDetails: (id: number) =>
    apiFetch<VinylDetails>(
      `${ENDPOINTS.vinyls}/${encodeURIComponent(String(id))}/details`,
      { auth: false }
    ),
  createVinyl: (dto: CreateVinylPayload) =>
    apiFetch<VinylSummary>(ENDPOINTS.vinyls, { method: "POST", body: dto }),
  updateVinyl: (id: number, dto: UpdateVinylPayload) =>
    apiFetch<null>(`${ENDPOINTS.vinyls}/${encodeURIComponent(String(id))}`, {
      method: "PUT",
      body: dto,
    }),
  deleteVinyl: (id: number) =>
    apiFetch<null>(`${ENDPOINTS.vinyls}/${encodeURIComponent(String(id))}`, {
      method: "DELETE",
    }),
  increaseVinylStock: (id: number, quantity: number) =>
    apiFetch<null>(
      `${ENDPOINTS.vinyls}/${encodeURIComponent(String(id))}/increase-stock?quantity=${encodeURIComponent(String(quantity))}`,
      { method: "POST" }
    ),
  decreaseVinylStock: (id: number, quantity: number) =>
    apiFetch<null>(
      `${ENDPOINTS.vinyls}/${encodeURIComponent(String(id))}/decrease-stock?quantity=${encodeURIComponent(String(quantity))}`,
      { method: "POST" }
    ),
  addTrack: (vinylId: number, dto: UpsertTrackPayload) =>
    apiFetch<AdminTrack>(
      `${ENDPOINTS.vinyls}/${encodeURIComponent(String(vinylId))}/tracks`,
      { method: "POST", body: dto }
    ),
  updateTrack: (vinylId: number, trackId: number, dto: UpsertTrackPayload) =>
    apiFetch<null>(
      `${ENDPOINTS.vinyls}/${encodeURIComponent(String(vinylId))}/tracks/${encodeURIComponent(String(trackId))}`,
      { method: "PUT", body: dto }
    ),
  deleteTrack: (vinylId: number, trackId: number) =>
    apiFetch<null>(
      `${ENDPOINTS.vinyls}/${encodeURIComponent(String(vinylId))}/tracks/${encodeURIComponent(String(trackId))}`,
      { method: "DELETE" }
    ),
  setFamousTrack: (vinylId: number, trackId: number) =>
    apiFetch<null>(
      `${ENDPOINTS.vinyls}/${encodeURIComponent(String(vinylId))}/tracks/${encodeURIComponent(String(trackId))}/famous`,
      { method: "POST" }
    ),
};
