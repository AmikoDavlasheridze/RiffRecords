(() => {
  const STORAGE_KEY = "riffrecords_admin_session";

  function decodeJwtPayload(token) {
    try {
      const parts = token.split(".");
      if (parts.length !== 3) return null;
      const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
      return JSON.parse(atob(padded));
    } catch {
      return null;
    }
  }

  function isTokenExpired(token) {
    const payload = decodeJwtPayload(token);
    if (!payload || typeof payload.exp !== "number") return true;
    return Date.now() >= payload.exp * 1000 - 5000;
  }

  // UserRole enum serializes as 0 for Admin (or "Admin" as string); JWT claim is always "Admin".
  function isAdminRole(roleValue, token) {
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

  function getSession() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed?.token || isTokenExpired(parsed.token)) {
        sessionStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return parsed;
    } catch {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
  }

  function saveSession(token, user) {
    const session = { token, user };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    return session;
  }

  function clearSession() {
    sessionStorage.removeItem(STORAGE_KEY);
  }

  class ApiError extends Error {
    constructor(status, message, code = null, traceId = null) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.code = code;
      this.traceId = traceId;
    }
  }

  let onUnauthorizedCallback = null;
  function setUnauthorizedHandler(fn) {
    onUnauthorizedCallback = fn;
  }

  async function apiFetch(path, options = {}) {
    const {
      method = "GET",
      body = undefined,
      auth = true,
      skipUnauthorizedHook = false,
    } = options;

    const headers = {};
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    if (auth) {
      const session = getSession();
      if (!session?.token) {
        if (!skipUnauthorizedHook && onUnauthorizedCallback) {
          onUnauthorizedCallback("Your session has expired. Please sign in again.");
        }
        throw new ApiError(401, "Session expired. Please sign in again.", "unauthorized");
      }
      headers["Authorization"] = `Bearer ${session.token}`;
    }

    let response;
    try {
      response = await fetch(`${API_BASE_URL}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      const originHint =
        window.location.protocol === "file:"
          ? " You opened index.html via file:// — serve RiffRecordsAdmin over HTTP on http://localhost:5501 instead."
          : ` Make sure the backend is running and allows ${window.location.origin} in Cors:AllowedOrigins (restart/rebuild API after editing appsettings.json).`;
      throw new ApiError(
        0,
        `Cannot reach API at ${API_BASE_URL}.${originHint}`,
        "network_error"
      );
    }

    if (response.status === 204) {
      return null;
    }

    const contentType = response.headers.get("content-type") || "";
    const isJson = contentType.includes("json");
    const data = isJson ? await response.json().catch(() => null) : await response.text().catch(() => "");

    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      let code = null;
      let traceId = null;

      if (data && typeof data === "object") {
        // RFC 9457 ProblemDetails (including ASP.NET validation errors)
        if (data.errors && typeof data.errors === "object") {
          const firstField = Object.values(data.errors).flat()[0];
          message = firstField || data.detail || data.title || message;
        } else {
          message = data.detail || data.title || message;
        }
        code = data.code || null;
        traceId = data.traceId || null;
      } else if (typeof data === "string" && data.trim()) {
        message = data.trim();
      }

      if (response.status === 401 && auth && !skipUnauthorizedHook && onUnauthorizedCallback) {
        clearSession();
        onUnauthorizedCallback("Your admin session expired (15-minute token). Please sign in again.");
      }

      throw new ApiError(response.status, message, code, traceId);
    }

    return data;
  }

  async function loginAdmin(email, password) {
    const res = await apiFetch("/api/user/login", {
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

    const user = {
      id: res.id,
      email: res.email,
      username: res.username,
      role: "Admin",
    };

    saveSession(res.accessToken, user);
    return user;
  }

  async function verifyAdminSession() {
    const session = getSession();
    if (!session) return null;

    try {
      const me = await apiFetch("/api/user/me", {
        auth: true,
        skipUnauthorizedHook: true,
      });

      if (!me || !isAdminRole(me.role, session.token)) {
        clearSession();
        return null;
      }

      const user = {
        id: me.id,
        email: me.email,
        username: me.username,
        role: "Admin",
      };
      saveSession(session.token, user);
      return user;
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        clearSession();
        return null;
      }
      throw err;
    }
  }

  window.AdminApi = {
    ApiError,
    getSession,
    clearSession,
    setUnauthorizedHandler,
    loginAdmin,
    verifyAdminSession,
    // Orders
    getAdminOrders: (status = "") => {
      const qs = status ? `?status=${encodeURIComponent(status)}` : "";
      return apiFetch(`/api/admin/orders${qs}`);
    },
    getOrderById: (id) => apiFetch(`/api/orders/${encodeURIComponent(id)}`),
    shipOrder: (id) => apiFetch(`/api/orders/${encodeURIComponent(id)}/ship`, { method: "POST" }),
    deliverOrder: (id) => apiFetch(`/api/orders/${encodeURIComponent(id)}/deliver`, { method: "POST" }),
    cancelOrder: (id) => apiFetch(`/api/orders/${encodeURIComponent(id)}/cancel`, { method: "POST" }),
    // Bands
    getBands: () => apiFetch("/api/band", { auth: false }),
    getBandDetails: (id) => apiFetch(`/api/band/${encodeURIComponent(id)}`, { auth: false }),
    createBand: (dto) => apiFetch("/api/band", { method: "POST", body: dto }),
    updateBand: (id, dto) => apiFetch(`/api/band/${encodeURIComponent(id)}`, { method: "PUT", body: dto }),
    deleteBand: (id) => apiFetch(`/api/band/${encodeURIComponent(id)}`, { method: "DELETE" }),
    // Vinyls & Tracks
    getVinyls: () => apiFetch("/api/vinyls", { auth: false }),
    getVinylDetails: (id) => apiFetch(`/api/vinyls/${encodeURIComponent(id)}/details`, { auth: false }),
    createVinyl: (dto) => apiFetch("/api/vinyls", { method: "POST", body: dto }),
    updateVinyl: (id, dto) => apiFetch(`/api/vinyls/${encodeURIComponent(id)}`, { method: "PUT", body: dto }),
    deleteVinyl: (id) => apiFetch(`/api/vinyls/${encodeURIComponent(id)}`, { method: "DELETE" }),
    increaseVinylStock: (id, quantity) =>
      apiFetch(`/api/vinyls/${encodeURIComponent(id)}/increase-stock?quantity=${encodeURIComponent(quantity)}`, {
        method: "POST",
      }),
    decreaseVinylStock: (id, quantity) =>
      apiFetch(`/api/vinyls/${encodeURIComponent(id)}/decrease-stock?quantity=${encodeURIComponent(quantity)}`, {
        method: "POST",
      }),
    addTrack: (vinylId, dto) =>
      apiFetch(`/api/vinyls/${encodeURIComponent(vinylId)}/tracks`, { method: "POST", body: dto }),
    updateTrack: (vinylId, trackId, dto) =>
      apiFetch(`/api/vinyls/${encodeURIComponent(vinylId)}/tracks/${encodeURIComponent(trackId)}`, {
        method: "PUT",
        body: dto,
      }),
    deleteTrack: (vinylId, trackId) =>
      apiFetch(`/api/vinyls/${encodeURIComponent(vinylId)}/tracks/${encodeURIComponent(trackId)}`, {
        method: "DELETE",
      }),
    setFamousTrack: (vinylId, trackId) =>
      apiFetch(`/api/vinyls/${encodeURIComponent(vinylId)}/tracks/${encodeURIComponent(trackId)}/famous`, {
        method: "POST",
      }),
  };
})();

