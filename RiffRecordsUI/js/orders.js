(() => {
  const state = {
    orders: [],
    statusFilter: "",
    loading: false,
    confirmCancelId: null,
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function showOrdersAlert(message, meta = "") {
    const host = document.getElementById("ordersAlertHost");
    if (!host) return;
    host.replaceChildren();
    if (!message) return;

    const box = el("div", "store-alert is-error");
    box.setAttribute("role", "alert");
    box.appendChild(el("div", "", message));
    if (meta) box.appendChild(el("div", "store-alert-meta", meta));
    host.appendChild(box);
  }

  function updateTabCounts() {
    const counts = { "": state.orders.length, Placed: 0, InTransit: 0, Delivered: 0, Cancelled: 0 };
    state.orders.forEach((o) => {
      if (counts[o.status] !== undefined) counts[o.status] += 1;
    });

    const labels = {
      "": "All",
      Placed: "Placed",
      InTransit: "In Transit",
      Delivered: "Delivered",
      Cancelled: "Cancelled",
    };

    document.querySelectorAll("#ordersFilterTabs .orders-tab").forEach((btn) => {
      const key = btn.dataset.status || "";
      btn.classList.toggle("is-active", key === state.statusFilter);
      btn.textContent = `${labels[key]} (${counts[key] || 0})`;
    });

    const countLabel = document.getElementById("ordersCountLabel");
    if (countLabel) {
      const n = state.orders.length;
      countLabel.textContent = `${n} order${n === 1 ? "" : "s"}`;
    }
  }

  function renderOrdersList() {
    const container = document.getElementById("ordersList");
    if (!container) return;
    container.replaceChildren();
    updateTabCounts();

    if (state.loading) {
      const loadingBox = el("div", "store-alert is-info", "Loading your orders…");
      container.appendChild(loadingBox);
      return;
    }

    const visible = state.statusFilter
      ? state.orders.filter((o) => o.status === state.statusFilter)
      : state.orders;

    if (state.orders.length === 0) {
      const empty = el("div", "checkout-gate-card");
      empty.appendChild(el("h3", "", "No Orders Yet"));
      empty.appendChild(
        el("p", "", "You haven't placed any vinyl orders yet. Dig through the catalog and pick your first pressing.")
      );
      const actions = el("div", "confirmation-actions");
      const shopLink = el("a", "btn btn-primary", "Browse the Shop");
      shopLink.href = "shop.html";
      actions.appendChild(shopLink);
      empty.appendChild(actions);
      container.appendChild(empty);
      return;
    }

    if (visible.length === 0) {
      const emptyFilter = el(
        "div",
        "store-alert is-info",
        `No orders with status "${state.statusFilter === "InTransit" ? "In Transit" : state.statusFilter}".`
      );
      container.appendChild(emptyFilter);
      return;
    }

    visible.forEach((order) => {
      const card = el("article", "order-card");

      // Header
      const head = el("div", "order-card-head");
      const titleGroup = el("div", "order-card-title");
      titleGroup.append(
        el("span", "order-card-id", `Order #${order.id}`),
        StoreAuth.createStatusPill(order.status)
      );
      head.append(titleGroup, el("span", "order-card-total", StoreAuth.formatMoney(order.total)));

      // Body
      const body = el("div", "order-card-body");

      // Timeline milestones
      const timeline = el("div", "order-timeline");
      const addStamp = (label, ts) => {
        if (!ts) return;
        const item = document.createElement("span");
        const strong = el("strong", "", `${label}: `);
        item.append(strong, document.createTextNode(StoreAuth.formatDateTime(ts)));
        timeline.appendChild(item);
      };
      addStamp("Placed", order.placedAt);
      addStamp("Shipped", order.shippedAt);
      addStamp("Delivered", order.deliveredAt);
      addStamp("Cancelled", order.cancelledAt);
      body.appendChild(timeline);

      // Shipping summary
      const ship = el("div", "order-shipping");
      ship.append(
        el("strong", "", "Ship to: "),
        document.createTextNode(`${order.fullName} · ${order.address}, ${order.city} · ${order.phone} · Pay on Delivery`)
      );
      body.appendChild(ship);

      // Items table
      const table = el("table", "order-items-table");
      const thead = document.createElement("thead");
      const hrow = document.createElement("tr");
      ["Album", "Qty", "Unit Price", "Subtotal"].forEach((col) => {
        hrow.appendChild(el("th", "", col));
      });
      thead.appendChild(hrow);

      const tbody = document.createElement("tbody");
      (order.items || []).forEach((item) => {
        const tr = document.createElement("tr");
        tr.append(
          el("td", "", item.albumTitle),
          el("td", "mono", `×${item.quantity}`),
          el("td", "mono", StoreAuth.formatMoney(item.unitPrice)),
          el("td", "mono", StoreAuth.formatMoney(item.lineTotal))
        );
        tbody.appendChild(tr);
      });
      table.append(thead, tbody);
      body.appendChild(table);

      // Footer
      const foot = el("div", "order-card-foot");
      const totalCopies = (order.items || []).reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);

      if (order.status === "Placed") {
        foot.appendChild(
          el("span", "order-foot-note", `${totalCopies} record${totalCopies === 1 ? "" : "s"} · Can be cancelled before shipment`)
        );

        const actionGroup = el("div", "confirmation-actions");
        actionGroup.style.paddingTop = "0";

        if (state.confirmCancelId === order.id) {
          const confirmBtn = el("button", "btn btn-danger-outline btn-sm", "Confirm Cancel");
          confirmBtn.type = "button";
          confirmBtn.addEventListener("click", () => handleCancelOrder(order.id, confirmBtn));

          const keepBtn = el("button", "btn btn-outline btn-sm", "Keep Order");
          keepBtn.type = "button";
          keepBtn.addEventListener("click", () => {
            state.confirmCancelId = null;
            renderOrdersList();
          });

          actionGroup.append(keepBtn, confirmBtn);
        } else {
          const cancelBtn = el("button", "btn btn-danger-outline btn-sm", "Cancel Order");
          cancelBtn.type = "button";
          cancelBtn.addEventListener("click", () => {
            state.confirmCancelId = order.id;
            renderOrdersList();
          });
          actionGroup.appendChild(cancelBtn);
        }
        foot.appendChild(actionGroup);
      } else if (order.status === "InTransit") {
        foot.appendChild(
          el("span", "order-foot-note", `${totalCopies} record${totalCopies === 1 ? "" : "s"} · In transit — can no longer be cancelled`)
        );
      } else if (order.status === "Delivered") {
        foot.appendChild(
          el("span", "order-foot-note", `${totalCopies} record${totalCopies === 1 ? "" : "s"} · Delivered`)
        );
      } else {
        foot.appendChild(
          el("span", "order-foot-note", `${totalCopies} record${totalCopies === 1 ? "" : "s"} · Order cancelled`)
        );
      }

      card.append(head, body, foot);
      container.appendChild(card);
    });
  }

  async function handleCancelOrder(orderId, btn) {
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Cancelling…";
    }
    try {
      await StoreAuth.apiFetch(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
        method: "POST",
        auth: true,
      });
      state.confirmCancelId = null;
      StoreAuth.showToast(`Order #${orderId} cancelled and stock restored.`, "success");
      await loadOrders();
    } catch (err) {
      state.confirmCancelId = null;
      const meta = [err.code, err.traceId ? `trace: ${err.traceId}` : ""].filter(Boolean).join(" · ");
      StoreAuth.showToast(err.message || "Could not cancel order.", "error", meta);
      if (err.status === 401) {
        syncAuthView();
      } else {
        await loadOrders();
      }
    }
  }

  async function loadOrders() {
    showOrdersAlert("");
    const refreshBtn = document.getElementById("ordersRefreshBtn");
    state.loading = true;
    if (refreshBtn) {
      refreshBtn.disabled = true;
      refreshBtn.textContent = "Syncing…";
    }
    renderOrdersList();

    try {
      const data = await StoreAuth.apiFetch("/api/orders", { auth: true });
      state.orders = Array.isArray(data) ? data : [];
    } catch (err) {
      if (err.status === 401) {
        syncAuthView();
        return;
      }
      const meta = [err.code, err.traceId ? `trace: ${err.traceId}` : ""].filter(Boolean).join(" · ");
      showOrdersAlert(err.message || "Could not load your orders.", meta);
    } finally {
      state.loading = false;
      if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.textContent = "Refresh";
      }
      renderOrdersList();
    }
  }

  function syncAuthView() {
    const gate = document.getElementById("ordersAuthGate");
    const content = document.getElementById("ordersContent");
    const countLabel = document.getElementById("ordersCountLabel");
    if (!gate || !content) return;

    if (!StoreAuth.isAuthenticated()) {
      state.orders = [];
      state.confirmCancelId = null;
      showOrdersAlert("");
      gate.classList.remove("is-hidden");
      content.classList.add("is-hidden");
      if (countLabel) countLabel.textContent = "";
      return;
    }

    gate.classList.add("is-hidden");
    content.classList.remove("is-hidden");
    loadOrders();
  }

  document.addEventListener("DOMContentLoaded", () => {
    const signInBtn = document.getElementById("ordersSignInBtn");
    const registerBtn = document.getElementById("ordersRegisterBtn");
    if (signInBtn) {
      signInBtn.addEventListener("click", () => {
        StoreAuth.openAuthModal("login", { reason: "Sign in to view your RiffRecords order history." });
      });
    }
    if (registerBtn) {
      registerBtn.addEventListener("click", () => {
        StoreAuth.openAuthModal("register", { reason: "Create an account to start placing and tracking orders." });
      });
    }

    const refreshBtn = document.getElementById("ordersRefreshBtn");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => loadOrders());
    }

    document.querySelectorAll("#ordersFilterTabs .orders-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.statusFilter = btn.dataset.status || "";
        state.confirmCancelId = null;
        renderOrdersList();
      });
    });

    StoreAuth.onAuthChange(() => syncAuthView());
    syncAuthView();
  });
})();

