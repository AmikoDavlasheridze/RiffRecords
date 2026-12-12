(() => {
  let orderCompleted = false;

  const validators = {
    fullName: (value) => {
      const trimmed = value.trim();
      if (!trimmed) return "Full name is required.";
      if (trimmed.length < 2) return "Full name must be at least 2 characters.";
      if (trimmed.length > 100) return "Full name cannot exceed 100 characters.";
      return "";
    },
    city: (value) => {
      const trimmed = value.trim();
      if (!trimmed) return "City is required.";
      if (trimmed.length > 100) return "City cannot exceed 100 characters.";
      return "";
    },
    address: (value) => {
      const trimmed = value.trim();
      if (!trimmed) return "Shipping address is required.";
      if (trimmed.length < 5) return "Address seems too short — include street and building.";
      if (trimmed.length > 200) return "Address cannot exceed 200 characters.";
      return "";
    },
    phone: (value) => {
      const trimmed = value.trim();
      if (!trimmed) return "Phone number is required.";
      const cleaned = trimmed.replace(/[\s()-]/g, "");
      if (!/^\+?\d{9,15}$/.test(cleaned)) {
        return "Phone must be 9 to 15 digits, optionally starting with +.";
      }
      return "";
    },
  };

  function clearAlerts() {
    const host = document.getElementById("checkoutAlerts");
    if (host) host.replaceChildren();
  }

  function showCheckoutAlert(message, options = {}) {
    const host = document.getElementById("checkoutAlerts");
    if (!host) return;
    host.replaceChildren();

    const { type = "error", meta = "", showCartLink = false } = options;
    const box = document.createElement("div");
    box.className = `store-alert is-${type}`;
    box.setAttribute("role", "alert");

    const msg = document.createElement("div");
    msg.textContent = message;
    box.appendChild(msg);

    if (meta) {
      const metaEl = document.createElement("div");
      metaEl.className = "store-alert-meta";
      metaEl.textContent = meta;
      box.appendChild(metaEl);
    }

    if (showCartLink) {
      const actions = document.createElement("div");
      actions.className = "store-alert-actions";

      const cartLink = document.createElement("a");
      cartLink.href = "cart.html";
      cartLink.className = "btn btn-outline btn-sm";
      cartLink.textContent = "Return to Cart →";

      const shopLink = document.createElement("a");
      shopLink.href = "shop.html";
      shopLink.className = "btn btn-primary btn-sm";
      shopLink.textContent = "Browse Shop";

      actions.append(cartLink, shopLink);
      box.appendChild(actions);
    }

    host.appendChild(box);
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function showError(input, message) {
    input.classList.add("input-error");
    input.setAttribute("aria-invalid", "true");
    let errorEl = input.parentElement.querySelector(".field-error");
    if (!errorEl) {
      errorEl = document.createElement("span");
      errorEl.className = "field-error";
      input.insertAdjacentElement("afterend", errorEl);
    }
    errorEl.textContent = message;
  }

  function clearError(input) {
    input.classList.remove("input-error");
    input.removeAttribute("aria-invalid");
    const errorEl = input.parentElement.querySelector(".field-error");
    if (errorEl) errorEl.remove();
  }

  function validateField(input) {
    const rule = validators[input.id];
    if (!rule) return true;
    const message = rule(input.value);
    if (message) {
      showError(input, message);
      return false;
    }
    clearError(input);
    return true;
  }

  function renderOrderSummary() {
    if (orderCompleted) return;

    const cart = getCart();
    const list = document.getElementById("orderSummaryList");
    const totalEl = document.getElementById("orderSummaryTotal");
    const submitBtn = document.getElementById("placeOrderBtn");

    if (!list) return;
    list.replaceChildren();

    if (cart.length === 0) {
      const emptyMsg = document.createElement("p");
      emptyMsg.style.color = "var(--color-muted)";
      emptyMsg.style.marginBottom = "10px";
      emptyMsg.textContent = "Your cart is empty. ";

      const shopLink = document.createElement("a");
      shopLink.href = "shop.html";
      shopLink.style.color = "var(--color-accent)";
      shopLink.textContent = "Browse the shop →";
      emptyMsg.appendChild(shopLink);

      list.appendChild(emptyMsg);
      if (totalEl) totalEl.textContent = "$0.00";
      if (submitBtn) submitBtn.disabled = true;
      return;
    }

    cart.forEach((item) => {
      const line = document.createElement("div");
      line.className = "mini-line";

      const left = document.createElement("span");
      left.textContent = `${item.albumTitle} × ${item.qty}`;

      const right = document.createElement("span");
      right.textContent = StoreAuth.formatMoney(item.price * item.qty);

      line.append(left, right);
      list.appendChild(line);
    });

    if (totalEl) totalEl.textContent = StoreAuth.formatMoney(cartTotal());
    if (submitBtn) submitBtn.disabled = false;
  }

  function syncAuthState() {
    if (orderCompleted) return;

    const user = StoreAuth.getUser();
    const cart = getCart();
    const gate = document.getElementById("checkoutAuthGate");
    const accountBar = document.getElementById("checkoutAccountBar");
    const form = document.getElementById("checkoutForm");

    if (!gate || !accountBar || !form) return;

    if (cart.length === 0) {
      gate.classList.add("is-hidden");
      accountBar.classList.add("is-hidden");
      form.classList.remove("is-hidden");
      return;
    }

    if (!user) {
      gate.classList.remove("is-hidden");
      accountBar.classList.add("is-hidden");
      form.classList.add("is-hidden");
      return;
    }

    gate.classList.add("is-hidden");
    accountBar.classList.remove("is-hidden");
    form.classList.remove("is-hidden");

    const nameEl = document.getElementById("checkoutAccountName");
    const emailEl = document.getElementById("checkoutAccountEmail");
    if (nameEl) nameEl.textContent = user.username || user.email;
    if (emailEl) emailEl.textContent = user.email || "";
  }

  function renderConfirmation(order) {
    orderCompleted = true;
    clearAlerts();
    saveCart([]);

    const layout = document.getElementById("checkoutLayout");
    if (!layout) return;
    layout.replaceChildren();

    const card = document.createElement("section");
    card.className = "confirmation-card";

    const head = document.createElement("div");
    head.className = "confirmation-head";

    const headLeft = document.createElement("div");
    const heading = document.createElement("h3");
    heading.textContent = `Order #${order.id} Confirmed`;
    const sub = document.createElement("p");
    sub.className = "mono";
    sub.style.color = "var(--color-muted)";
    sub.style.fontSize = "0.8rem";
    sub.style.marginTop = "4px";
    sub.textContent = `Placed on ${StoreAuth.formatDateTime(order.placedAt)} · Pay on Delivery`;
    headLeft.append(heading, sub);

    head.append(headLeft, StoreAuth.createStatusPill(order.status));

    const meta = document.createElement("dl");
    meta.className = "confirmation-meta";
    const metaRows = [
      ["Recipient", order.fullName],
      ["City", order.city],
      ["Shipping Address", order.address],
      ["Phone", order.phone],
    ];
    metaRows.forEach(([label, val]) => {
      const cell = document.createElement("div");
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = val;
      cell.append(dt, dd);
      meta.appendChild(cell);
    });

    const table = document.createElement("table");
    table.className = "order-items-table";

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    ["Album", "Qty", "Unit Price", "Subtotal"].forEach((col) => {
      const th = document.createElement("th");
      th.textContent = col;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);

    const tbody = document.createElement("tbody");
    (order.items || []).forEach((item) => {
      const tr = document.createElement("tr");

      const tdTitle = document.createElement("td");
      tdTitle.textContent = item.albumTitle;

      const tdQty = document.createElement("td");
      tdQty.className = "mono";
      tdQty.textContent = `×${item.quantity}`;

      const tdUnit = document.createElement("td");
      tdUnit.className = "mono";
      tdUnit.textContent = StoreAuth.formatMoney(item.unitPrice);

      const tdLine = document.createElement("td");
      tdLine.className = "mono";
      tdLine.style.color = "var(--color-accent)";
      tdLine.textContent = StoreAuth.formatMoney(item.lineTotal);

      tr.append(tdTitle, tdQty, tdUnit, tdLine);
      tbody.appendChild(tr);
    });
    table.append(thead, tbody);

    const totalBar = document.createElement("div");
    totalBar.className = "mini-line";
    totalBar.style.borderBottom = "none";
    totalBar.style.borderTop = "1px solid var(--color-line)";
    totalBar.style.paddingTop = "14px";
    totalBar.style.fontSize = "1.05rem";

    const totalLabel = document.createElement("strong");
    totalLabel.textContent = "Total Due on Delivery";
    const totalVal = document.createElement("strong");
    totalVal.style.color = "var(--color-accent)";
    totalVal.textContent = StoreAuth.formatMoney(order.total);
    totalBar.append(totalLabel, totalVal);

    const actions = document.createElement("div");
    actions.className = "confirmation-actions";

    const ordersBtn = document.createElement("a");
    ordersBtn.href = "orders.html";
    ordersBtn.className = "btn btn-primary";
    ordersBtn.textContent = "View My Orders →";

    const shopBtn = document.createElement("a");
    shopBtn.href = "shop.html";
    shopBtn.className = "btn btn-outline";
    shopBtn.textContent = "Keep Digging in Shop";

    actions.append(ordersBtn, shopBtn);

    card.append(head, meta, table, totalBar, actions);
    layout.appendChild(card);
    StoreAuth.showToast(`Order #${order.id} placed!`, "success");
  }

  async function submitOrder(form) {
    clearAlerts();

    const cart = getCart();
    if (cart.length === 0) {
      showCheckoutAlert("Your cart is empty. Add at least one vinyl before checking out.", {
        type: "warning",
        showCartLink: true,
      });
      return;
    }

    if (!StoreAuth.isAuthenticated()) {
      StoreAuth.openAuthModal("login", {
        reason: "Sign in to place your order.",
        onSuccess: () => syncAuthState(),
      });
      return;
    }

    let isFormValid = true;
    Object.keys(validators).forEach((id) => {
      const input = document.getElementById(id);
      if (input && !validateField(input)) isFormValid = false;
    });

    if (!isFormValid) {
      form.querySelector(".input-error")?.focus();
      return;
    }

    const items = cart
      .map((item) => ({
        vinylId: Number.parseInt(item.productId, 10),
        quantity: Number.parseInt(item.qty, 10),
      }))
      .filter((item) => Number.isInteger(item.vinylId) && item.vinylId > 0 && item.quantity > 0);

    if (items.length === 0) {
      showCheckoutAlert("Your cart contains invalid items. Please review your cart.", {
        type: "error",
        showCartLink: true,
      });
      return;
    }

    const payload = {
      fullName: document.getElementById("fullName").value.trim(),
      address: document.getElementById("address").value.trim(),
      city: document.getElementById("city").value.trim(),
      phone: document.getElementById("phone").value.trim(),
      items,
    };

    const submitBtn = document.getElementById("placeOrderBtn");
    submitBtn.disabled = true;
    submitBtn.textContent = "Placing Order…";

    try {
      const order = await StoreAuth.apiFetch("/api/orders", {
        method: "POST",
        body: payload,
        auth: true,
      });
      renderConfirmation(order);
    } catch (err) {
      if (err.status === 401) {
        syncAuthState();
        StoreAuth.openAuthModal("login", {
          reason: "Your session expired. Sign in again to complete your order.",
          onSuccess: () => syncAuthState(),
        });
        return;
      }

      const metaParts = [];
      if (err.code) metaParts.push(err.code);
      if (err.traceId) metaParts.push(`trace: ${err.traceId}`);

      const isConflictOrMissing =
        err.status === 409 ||
        err.status === 404 ||
        err.code === "concurrency_conflict" ||
        err.code === "conflict";

      showCheckoutAlert(
        err.message || "We couldn't place your order right now.",
        {
          type: "error",
          meta: metaParts.join(" · "),
          showCartLink: isConflictOrMissing,
        }
      );
    } finally {
      if (!orderCompleted) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Place Order";
      }
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    renderOrderSummary();
    syncAuthState();

    StoreAuth.onAuthChange(() => {
      syncAuthState();
    });

    const gateSignIn = document.getElementById("gateSignInBtn");
    const gateRegister = document.getElementById("gateRegisterBtn");
    if (gateSignIn) {
      gateSignIn.addEventListener("click", () => {
        StoreAuth.openAuthModal("login", {
          reason: "Sign in to link this order to your account.",
        });
      });
    }
    if (gateRegister) {
      gateRegister.addEventListener("click", () => {
        StoreAuth.openAuthModal("register", {
          reason: "Create a RiffRecords account to check out and track your orders.",
        });
      });
    }

    const form = document.getElementById("checkoutForm");
    if (!form) return;

    Object.keys(validators).forEach((id) => {
      const input = document.getElementById(id);
      if (!input) return;
      input.addEventListener("blur", () => validateField(input));
      input.addEventListener("input", () => {
        if (input.classList.contains("input-error")) validateField(input);
      });
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      submitOrder(form);
    });
  });
})();