(() => {
  const SESSION_KEY = "riffrecords_customer_session";
  const listeners = new Set();

  let modalNodes = null;
  let modalMode = "login";
  let modalOnSuccess = null;

  class StoreApiError extends Error {
    constructor(status, message, code = null, traceId = null) {
      super(message);
      this.name = "StoreApiError";
      this.status = status;
      this.code = code;
      this.traceId = traceId;
    }
  }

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

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed?.token || !parsed?.user || isTokenExpired(parsed.token)) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
      return parsed;
    } catch {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
  }

  function getUser() {
    return getSession()?.user || null;
  }

  function isAuthenticated() {
    return Boolean(getSession());
  }

  function notifyListeners() {
    const user = getUser();
    renderHeaderAuth();
    listeners.forEach((fn) => {
      try {
        fn(user);
      } catch (err) {
        console.error(err);
      }
    });
  }

  function saveSession(token, user) {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token, user }));
    notifyListeners();
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
    notifyListeners();
  }

  function onAuthChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function isSafeHttpUrl(url) {
    if (!url || typeof url !== "string") return false;
    try {
      const parsed = new URL(url.trim());
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }

  function formatMoney(value) {
    const num = Number(value);
    return Number.isFinite(num) ? `$${num.toFixed(2)}` : "$0.00";
  }

  function formatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function createStatusPill(status) {
    const normalized = String(status || "").toLowerCase();
    const map = {
      placed: { cls: "status-placed", label: "Placed" },
      intransit: { cls: "status-intransit", label: "In Transit" },
      delivered: { cls: "status-delivered", label: "Delivered" },
      cancelled: { cls: "status-cancelled", label: "Cancelled" },
    };
    const info = map[normalized] || { cls: "status-placed", label: status || "Unknown" };
    const pill = document.createElement("span");
    pill.className = `status-pill ${info.cls}`;
    pill.textContent = info.label;
    return pill;
  }

  function ensureToastStack() {
    let stack = document.getElementById("storeToastStack");
    if (!stack) {
      stack = document.createElement("div");
      stack.id = "storeToastStack";
      stack.className = "store-toast-stack";
      stack.setAttribute("aria-live", "polite");
      stack.setAttribute("aria-atomic", "true");
      document.body.appendChild(stack);
    }
    return stack;
  }

  function showToast(message, type = "info", meta = "") {
    const stack = ensureToastStack();
    const toast = document.createElement("div");
    toast.className = `store-toast is-${type}`;

    const title = document.createElement("div");
    title.className = "store-toast-title";
    title.textContent = message;
    toast.appendChild(title);

    if (meta) {
      const metaEl = document.createElement("div");
      metaEl.className = "store-toast-meta";
      metaEl.textContent = meta;
      toast.appendChild(metaEl);
    }

    stack.appendChild(toast);
    setTimeout(() => toast.remove(), type === "error" ? 6000 : 3600);
  }

  async function apiFetch(path, options = {}) {
    const { method = "GET", body = undefined, auth = true } = options;
    const headers = {};

    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    if (auth) {
      const session = getSession();
      if (!session?.token) {
        throw new StoreApiError(401, "Please sign in to continue.", "unauthorized");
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
      throw new StoreApiError(
        0,
        `Cannot reach RiffRecords API at ${API_BASE_URL}. Make sure the backend is running.`,
        "network_error"
      );
    }

    if (response.status === 204) {
      return null;
    }

    const contentType = response.headers.get("content-type") || "";
    const isJson = contentType.includes("json");
    const data = isJson
      ? await response.json().catch(() => null)
      : await response.text().catch(() => "");

    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      let code = null;
      let traceId = null;

      if (data && typeof data === "object") {
        if (data.errors && typeof data.errors === "object") {
          const firstError = Object.values(data.errors).flat()[0];
          message = firstError || data.detail || data.title || message;
        } else {
          message = data.detail || data.title || message;
        }
        code = data.code || null;
        traceId = data.traceId || null;
      } else if (typeof data === "string" && data.trim()) {
        message = data.trim();
      }

      if (response.status === 401 && auth) {
        clearSession();
      }

      throw new StoreApiError(response.status, message, code, traceId);
    }

    return data;
  }

  async function login(email, password) {
    const res = await apiFetch("/api/user/login", {
      method: "POST",
      body: { email, password },
      auth: false,
    });

    if (!res?.accessToken) {
      throw new StoreApiError(500, "Unexpected login response from server.");
    }

    const user = {
      id: res.id,
      email: res.email,
      username: res.username,
      role: res.role,
    };

    saveSession(res.accessToken, user);
    return user;
  }

  async function register(email, username, password) {
    await apiFetch("/api/user/register", {
      method: "POST",
      body: { email, username, password },
      auth: false,
    });
    // Registration returns UserDto without a token, so sign the new user in right away.
    return login(email, password);
  }

  async function verifySession() {
    const session = getSession();
    if (!session) return null;

    try {
      const me = await apiFetch("/api/user/me", { auth: true });
      if (!me) {
        clearSession();
        return null;
      }
      const user = {
        id: me.id,
        email: me.email,
        username: me.username,
        role: me.role,
      };
      const changed =
        session.user?.username !== user.username ||
        session.user?.email !== user.email ||
        session.user?.role !== user.role;
      localStorage.setItem(SESSION_KEY, JSON.stringify({ token: session.token, user }));
      if (changed) {
        notifyListeners();
      } else {
        renderHeaderAuth();
      }
      return user;
    } catch (err) {
      if (err.status === 401) {
        clearSession();
      }
      return null;
    }
  }

  // ---------- Auth Modal DOM (strict textContent) ----------

  function buildAuthModal() {
    if (modalNodes) return modalNodes;

    const backdrop = document.createElement("div");
    backdrop.id = "storeAuthBackdrop";
    backdrop.className = "auth-backdrop is-hidden";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "storeAuthTitle");

    const modal = document.createElement("div");
    modal.className = "auth-modal";

    const head = document.createElement("div");
    head.className = "auth-modal-head";

    const title = document.createElement("h2");
    title.id = "storeAuthTitle";
    title.textContent = "Sign In";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "auth-close-btn";
    closeBtn.textContent = "Close";
    closeBtn.addEventListener("click", closeAuthModal);

    head.append(title, closeBtn);

    const tabs = document.createElement("div");
    tabs.className = "auth-tabs";

    const loginTab = document.createElement("button");
    loginTab.type = "button";
    loginTab.className = "auth-tab is-active";
    loginTab.textContent = "Sign In";
    loginTab.addEventListener("click", () => setModalMode("login"));

    const registerTab = document.createElement("button");
    registerTab.type = "button";
    registerTab.className = "auth-tab";
    registerTab.textContent = "Create Account";
    registerTab.addEventListener("click", () => setModalMode("register"));

    tabs.append(loginTab, registerTab);

    const body = document.createElement("div");
    body.className = "auth-modal-body";

    const reasonEl = document.createElement("p");
    reasonEl.className = "auth-reason is-hidden";

    const alertEl = document.createElement("div");
    alertEl.className = "store-alert is-error is-hidden";
    alertEl.setAttribute("role", "alert");

    const form = document.createElement("form");
    form.noValidate = true;

    const makeField = (id, labelText, type, placeholder, maxLen, autoComplete) => {
      const group = document.createElement("div");
      group.className = "auth-form-group";

      const label = document.createElement("label");
      label.setAttribute("for", id);
      label.textContent = labelText;

      const input = document.createElement("input");
      input.id = id;
      input.type = type;
      input.placeholder = placeholder;
      if (maxLen) input.maxLength = maxLen;
      if (autoComplete) input.autocomplete = autoComplete;

      group.append(label, input);
      return { group, input };
    };

    const usernameField = makeField(
      "authUsernameInput",
      "Username",
      "text",
      "e.g. vinyl_head",
      50,
      "nickname"
    );
    const emailField = makeField(
      "authEmailInput",
      "Email",
      "email",
      "you@example.com",
      100,
      "email"
    );
    const passwordField = makeField(
      "authPasswordInput",
      "Password",
      "password",
      "••••••••",
      128,
      "current-password"
    );

    const submitBtn = document.createElement("button");
    submitBtn.type = "submit";
    submitBtn.className = "btn btn-primary btn-block";
    submitBtn.textContent = "Sign In";

    form.append(usernameField.group, emailField.group, passwordField.group, submitBtn);
    body.append(reasonEl, alertEl, form);
    modal.append(head, tabs, body);
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeAuthModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !backdrop.classList.contains("is-hidden")) {
        closeAuthModal();
      }
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      setModalAlert("");

      const email = emailField.input.value.trim();
      const username = usernameField.input.value.trim();
      const password = passwordField.input.value;

      if (modalMode === "register" && !username) {
        setModalAlert("Please choose a username.");
        usernameField.input.focus();
        return;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        setModalAlert("Please enter a valid email address.");
        emailField.input.focus();
        return;
      }
      if (!password) {
        setModalAlert("Password cannot be blank.");
        passwordField.input.focus();
        return;
      }
      if (modalMode === "register" && password.length < 6) {
        setModalAlert("Use at least 6 characters for your password.");
        passwordField.input.focus();
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = modalMode === "register" ? "Creating Account…" : "Signing In…";

      try {
        const user =
          modalMode === "register"
            ? await register(email, username, password)
            : await login(email, password);

        const callback = modalOnSuccess;
        closeAuthModal();
        showToast(
          modalMode === "register"
            ? `Welcome to RiffRecords, ${user.username}!`
            : `Signed in as ${user.username}.`,
          "success"
        );
        if (typeof callback === "function") {
          callback(user);
        }
      } catch (err) {
        setModalAlert(err.message || "Authentication failed.");
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = modalMode === "register" ? "Create Account" : "Sign In";
      }
    });

    modalNodes = {
      backdrop,
      title,
      loginTab,
      registerTab,
      reasonEl,
      alertEl,
      usernameGroup: usernameField.group,
      usernameInput: usernameField.input,
      emailInput: emailField.input,
      passwordInput: passwordField.input,
      submitBtn,
    };

    return modalNodes;
  }

  function setModalAlert(message) {
    if (!modalNodes) return;
    if (!message) {
      modalNodes.alertEl.textContent = "";
      modalNodes.alertEl.classList.add("is-hidden");
      return;
    }
    modalNodes.alertEl.textContent = message;
    modalNodes.alertEl.classList.remove("is-hidden");
  }

  function setModalMode(mode) {
    const nodes = buildAuthModal();
    modalMode = mode === "register" ? "register" : "login";

    const isReg = modalMode === "register";
    nodes.title.textContent = isReg ? "Create Account" : "Sign In";
    nodes.loginTab.classList.toggle("is-active", !isReg);
    nodes.registerTab.classList.toggle("is-active", isReg);
    nodes.usernameGroup.classList.toggle("is-hidden", !isReg);
    nodes.passwordInput.autocomplete = isReg ? "new-password" : "current-password";
    nodes.submitBtn.textContent = isReg ? "Create Account" : "Sign In";
    setModalAlert("");
  }

  function openAuthModal(mode = "login", options = {}) {
    const nodes = buildAuthModal();
    modalOnSuccess = options.onSuccess || null;
    setModalMode(mode);

    if (options.reason) {
      nodes.reasonEl.textContent = options.reason;
      nodes.reasonEl.classList.remove("is-hidden");
    } else {
      nodes.reasonEl.textContent = "";
      nodes.reasonEl.classList.add("is-hidden");
    }

    nodes.passwordInput.value = "";
    nodes.backdrop.classList.remove("is-hidden");

    if (modalMode === "register") {
      nodes.usernameInput.focus();
    } else {
      nodes.emailInput.focus();
    }
  }

  function closeAuthModal() {
    if (!modalNodes) return;
    modalNodes.backdrop.classList.add("is-hidden");
    modalOnSuccess = null;
    setModalAlert("");
  }

  // ---------- Header Auth Slot ----------

  function renderHeaderAuth() {
    const slot = document.getElementById("navAuthSlot");
    if (!slot) return;

    slot.replaceChildren();
    const user = getUser();
    const onOrdersPage = window.location.pathname.toLowerCase().endsWith("/orders.html");

    if (!user) {
      const signInBtn = document.createElement("button");
      signInBtn.type = "button";
      signInBtn.className = "nav-auth-btn";
      signInBtn.textContent = "Sign In";
      signInBtn.addEventListener("click", () => openAuthModal("login"));
      slot.appendChild(signInBtn);
      return;
    }

    const ordersLink = document.createElement("a");
    ordersLink.href = "orders.html";
    ordersLink.textContent = "My Orders";
    if (onOrdersPage) ordersLink.className = "active";

    const pill = document.createElement("span");
    pill.className = "nav-user-pill";
    const dot = document.createElement("span");
    dot.className = "nav-user-dot";
    dot.setAttribute("aria-hidden", "true");
    const nameSpan = document.createElement("span");
    nameSpan.textContent = user.username || user.email;
    pill.append(dot, nameSpan);

    const signOutBtn = document.createElement("button");
    signOutBtn.type = "button";
    signOutBtn.className = "nav-signout-btn";
    signOutBtn.textContent = "Sign Out";
    signOutBtn.addEventListener("click", () => {
      clearSession();
      showToast("Signed out.", "info");
    });

    slot.append(ordersLink, pill, signOutBtn);
  }

  window.StoreAuth = {
    StoreApiError,
    getSession,
    getUser,
    isAuthenticated,
    clearSession,
    onAuthChange,
    apiFetch,
    login,
    register,
    verifySession,
    openAuthModal,
    closeAuthModal,
    showToast,
    isSafeHttpUrl,
    formatMoney,
    formatDateTime,
    createStatusPill,
  };

  document.addEventListener("DOMContentLoaded", () => {
    renderHeaderAuth();
    if (getSession()) {
      verifySession();
    }
  });
})();
