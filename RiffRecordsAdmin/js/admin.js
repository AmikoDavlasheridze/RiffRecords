(() => {
  const LOW_STOCK_THRESHOLD = 5;

  const VIEW_META = {
    overview: { title: "Overview", subtitle: "Live orders, revenue, and stock alerts" },
    orders: { title: "Orders", subtitle: "Fulfill, ship, deliver, or cancel customer orders" },
    bands: { title: "Bands", subtitle: "Create, update, or remove artists from the catalog" },
    vinyls: { title: "Vinyls & Stock", subtitle: "Add releases and restock inventory" },
  };

  const state = {
    user: null,
    activeView: "overview",
    orderStatusFilter: "",
    orderSearch: "",
    bandSearch: "",
    vinylSearch: "",
    vinylBandFilter: "",
    vinylStockFilter: "",
    allOrders: [],
    visibleOrders: [],
    bands: [],
    vinyls: [],
    editingBandId: null,
    activeDrawerOrderId: null,
    confirmAction: null,
  };

  // ---------- DOM helpers (strict textContent — never innerHTML on API data) ----------

  const $ = (id) => document.getElementById(id);

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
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

  function isSafeHttpUrl(url) {
    if (!url || typeof url !== "string") return false;
    try {
      const parsed = new URL(url.trim());
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }

  function initials(text) {
    return (text || "RR")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || "")
      .join("") || "RR";
  }

  function createSafeImage(url, alt, className, fallbackContainer) {
    if (!isSafeHttpUrl(url)) {
      return el("div", "thumb-fallback", initials(alt));
    }
    const img = document.createElement("img");
    if (className) img.className = className;
    img.src = url.trim();
    img.alt = alt || "";
    img.loading = "lazy";
    img.addEventListener("error", () => {
      const fb = el("div", "thumb-fallback", initials(alt));
      if (className) fb.className = `${className} thumb-fallback`;
      if (fallbackContainer && img.parentNode === fallbackContainer) {
        fallbackContainer.replaceChild(fb, img);
      } else if (img.parentNode) {
        img.parentNode.replaceChild(fb, img);
      }
    });
    return img;
  }

  function statusPill(status) {
    const normalized = String(status || "").toLowerCase();
    const map = {
      placed: { cls: "pill-placed", label: "Placed" },
      intransit: { cls: "pill-intransit", label: "In Transit" },
      delivered: { cls: "pill-delivered", label: "Delivered" },
      cancelled: { cls: "pill-cancelled", label: "Cancelled" },
    };
    const info = map[normalized] || { cls: "pill-placed", label: status || "Unknown" };
    return el("span", `pill ${info.cls}`, info.label);
  }

  function stockPill(stock) {
    const qty = Number(stock) || 0;
    if (qty <= 0) return el("span", "pill pill-stock-out", "Out (0)");
    if (qty <= LOW_STOCK_THRESHOLD) return el("span", "pill pill-stock-low", `Low (${qty})`);
    return el("span", "pill pill-stock-ok", `${qty} in stock`);
  }

  function showToast(message, type = "info", meta = "") {
    const stack = $("toastStack");
    const toast = el("div", `toast is-${type}`);
    toast.appendChild(el("div", "toast-title", message));
    if (meta) toast.appendChild(el("div", "toast-meta", meta));
    stack.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, type === "error" ? 6000 : 3500);
  }

  function showErrorToast(err) {
    const metaParts = [];
    if (err.code) metaParts.push(err.code);
    if (err.traceId) metaParts.push(`trace: ${err.traceId}`);
    showToast(err.message || "Operation failed.", "error", metaParts.join(" · "));
  }

  function setAlert(node, message) {
    if (!message) {
      node.textContent = "";
      node.classList.add("is-hidden");
      return;
    }
    node.textContent = message;
    node.classList.remove("is-hidden");
  }

  // ---------- Auth & Screen Transitions ----------

  function showLoginScreen(alertMessage = "") {
    state.user = null;
    closeAllOverlays();
    $("appShell").classList.add("is-hidden");
    $("loginScreen").classList.remove("is-hidden");
    setAlert($("loginAlert"), alertMessage);
    $("loginPassword").value = "";
    $("loginEmail").focus();
  }

  async function enterConsole(user) {
    state.user = user;
    $("adminUsername").textContent = user.username || user.email;
    $("loginScreen").classList.add("is-hidden");
    $("appShell").classList.remove("is-hidden");
    setAlert($("loginAlert"), "");
    await refreshAllData();
  }

  // ---------- Data Loading ----------

  async function refreshAllData(silent = false) {
    const refreshBtn = $("refreshBtn");
    refreshBtn.disabled = true;
    refreshBtn.textContent = "Syncing…";

    try {
      const [allOrders, filteredOrders, bands, vinyls] = await Promise.all([
        AdminApi.getAdminOrders(""),
        state.orderStatusFilter
          ? AdminApi.getAdminOrders(state.orderStatusFilter)
          : Promise.resolve(null),
        AdminApi.getBands(),
        AdminApi.getVinyls(),
      ]);

      state.allOrders = Array.isArray(allOrders) ? allOrders : [];
      state.visibleOrders = state.orderStatusFilter
        ? (Array.isArray(filteredOrders) ? filteredOrders : [])
        : state.allOrders;
      state.bands = Array.isArray(bands) ? bands : [];
      state.vinyls = Array.isArray(vinyls) ? vinyls : [];

      renderAll();

      if (state.activeDrawerOrderId !== null) {
        const refreshed = state.allOrders.find((o) => o.id === state.activeDrawerOrderId);
        if (refreshed) {
          renderOrderDrawer(refreshed);
        } else {
          closeDrawer();
        }
      }
    } catch (err) {
      if (!silent && err.status !== 401) {
        showErrorToast(err);
      }
    } finally {
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Refresh";
    }
  }

  async function fetchOrdersForCurrentTab() {
    try {
      const orders = await AdminApi.getAdminOrders(state.orderStatusFilter);
      state.visibleOrders = Array.isArray(orders) ? orders : [];
      if (!state.orderStatusFilter) {
        state.allOrders = state.visibleOrders;
      }
      renderOrdersTable();
      renderSidebarBadges();
    } catch (err) {
      if (err.status !== 401) showErrorToast(err);
    }
  }

  // ---------- Navigation ----------

  function switchView(viewName) {
    if (!VIEW_META[viewName]) return;
    state.activeView = viewName;

    document.querySelectorAll(".view-section").forEach((sec) => {
      sec.classList.toggle("is-hidden", sec.id !== `view-${viewName}`);
    });

    document.querySelectorAll(".sidebar-nav .nav-item").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.nav === viewName);
    });

    $("viewTitle").textContent = VIEW_META[viewName].title;
    $("viewSubtitle").textContent = VIEW_META[viewName].subtitle;
  }

  function setOrderStatusTab(status) {
    state.orderStatusFilter = status;
    document.querySelectorAll("#orderStatusTabs .filter-tab").forEach((btn) => {
      btn.classList.toggle("is-active", (btn.dataset.status || "") === status);
    });
    fetchOrdersForCurrentTab();
  }

  // ---------- Rendering ----------

  function renderAll() {
    renderSidebarBadges();
    renderOverview();
    renderOrdersTable();
    renderBandsGrid();
    renderVinylBandFilterOptions();
    renderVinylsTable();
  }

  function renderSidebarBadges() {
    const activeCount = state.allOrders.filter(
      (o) => o.status === "Placed" || o.status === "InTransit"
    ).length;
    const lowStockCount = state.vinyls.filter((v) => v.stock <= LOW_STOCK_THRESHOLD).length;

    const ordersBadge = $("navOrdersCount");
    ordersBadge.textContent = String(activeCount);
    ordersBadge.className = activeCount > 0 ? "nav-count is-gold" : "nav-count";

    $("navBandsCount").textContent = String(state.bands.length);

    const stockBadge = $("navLowStockCount");
    stockBadge.textContent = String(lowStockCount);
    stockBadge.className = lowStockCount > 0 ? "nav-count is-alert" : "nav-count";
  }

  function renderOverview() {
    const counts = { Placed: 0, InTransit: 0, Delivered: 0, Cancelled: 0 };
    let activeRevenue = 0;

    state.allOrders.forEach((order) => {
      if (counts[order.status] !== undefined) counts[order.status] += 1;
      if (order.status !== "Cancelled") activeRevenue += Number(order.total) || 0;
    });

    const awaitingAction = counts.Placed + counts.InTransit;
    const lowStockVinyls = state.vinyls
      .filter((v) => v.stock <= LOW_STOCK_THRESHOLD)
      .sort((a, b) => a.stock - b.stock);

    $("kpiRevenue").textContent = formatMoney(activeRevenue);
    $("kpiRevenueMeta").textContent = `${state.allOrders.length - counts.Cancelled} active order(s)`;
    $("kpiPendingOrders").textContent = String(awaitingAction);
    $("kpiPendingMeta").textContent = `${counts.Placed} placed · ${counts.InTransit} in transit`;
    $("kpiCatalog").textContent = String(state.vinyls.length);
    $("kpiCatalogMeta").textContent = `${state.bands.length} bands · ${state.vinyls.length} vinyls`;
    $("kpiLowStock").textContent = String(lowStockVinyls.length);

    $("pipePlaced").textContent = String(counts.Placed);
    $("pipeInTransit").textContent = String(counts.InTransit);
    $("pipeDelivered").textContent = String(counts.Delivered);
    $("pipeCancelled").textContent = String(counts.Cancelled);

    // Fulfillment queue (Placed + InTransit, top 6)
    const queueList = $("overviewQueueList");
    clear(queueList);

    const queue = state.allOrders
      .filter((o) => o.status === "Placed" || o.status === "InTransit")
      .slice(0, 6);

    if (queue.length === 0) {
      const li = el("li", "empty-state", "All caught up — no orders waiting for fulfillment.");
      queueList.appendChild(li);
    } else {
      queue.forEach((order) => {
        const li = el("li", "queue-item");

        const info = el("div", "queue-info");
        const title = el("div", "queue-title");
        title.appendChild(el("span", "mono text-gold", `#${order.id}`));
        title.appendChild(el("span", "", order.fullName));
        title.appendChild(statusPill(order.status));

        const sub = el(
          "div",
          "text-muted mono",
          `${order.city} · ${order.items?.length || 0} line(s) · ${formatMoney(order.total)}`
        );
        info.appendChild(title);
        info.appendChild(sub);

        const actions = el("div", "row-actions");
        if (order.status === "Placed") {
          const shipBtn = el("button", "btn btn-primary btn-xs", "Ship");
          shipBtn.type = "button";
          shipBtn.addEventListener("click", () => handleShipOrder(order.id, shipBtn));
          actions.appendChild(shipBtn);
        } else if (order.status === "InTransit") {
          const deliverBtn = el("button", "btn btn-success btn-xs", "Deliver");
          deliverBtn.type = "button";
          deliverBtn.addEventListener("click", () => handleDeliverOrder(order.id, deliverBtn));
          actions.appendChild(deliverBtn);
        }

        const openBtn = el("button", "btn btn-ghost btn-xs", "Inspect");
        openBtn.type = "button";
        openBtn.addEventListener("click", () => openOrderDrawer(order));
        actions.appendChild(openBtn);

        li.appendChild(info);
        li.appendChild(actions);
        queueList.appendChild(li);
      });
    }

    // Low stock watchlist (top 6)
    const lowList = $("overviewLowStockList");
    clear(lowList);

    if (lowStockVinyls.length === 0) {
      lowList.appendChild(el("li", "empty-state", "Every vinyl has more than 5 copies in stock."));
    } else {
      lowStockVinyls.slice(0, 6).forEach((vinyl) => {
        const li = el("li", "queue-item");

        const info = el("div", "queue-info");
        const title = el("div", "queue-title");
        title.appendChild(el("span", "", vinyl.albumTitle));
        title.appendChild(stockPill(vinyl.stock));
        info.appendChild(title);
        info.appendChild(el("div", "text-muted mono", `${vinyl.bandName} · ${formatMoney(vinyl.price)}`));

        const actions = el("div", "row-actions");
        const add5 = el("button", "btn btn-outline btn-xs", "+5");
        add5.type = "button";
        add5.addEventListener("click", () => handleIncreaseStock(vinyl, 5, add5));

        const add10 = el("button", "btn btn-primary btn-xs", "+10");
        add10.type = "button";
        add10.addEventListener("click", () => handleIncreaseStock(vinyl, 10, add10));

        actions.appendChild(add5);
        actions.appendChild(add10);

        li.appendChild(info);
        li.appendChild(actions);
        lowList.appendChild(li);
      });
    }
  }

  function renderOrdersTable() {
    const tbody = $("ordersTableBody");
    clear(tbody);

    const term = state.orderSearch.trim().toLowerCase();
    const filtered = state.visibleOrders.filter((o) => {
      if (!term) return true;
      return (
        String(o.id).includes(term) ||
        `#${o.id}`.includes(term) ||
        (o.fullName || "").toLowerCase().includes(term) ||
        (o.city || "").toLowerCase().includes(term) ||
        (o.phone || "").toLowerCase().includes(term)
      );
    });

    if (filtered.length === 0) {
      const tr = document.createElement("tr");
      const td = el("td", "empty-state", "No orders match the current filter.");
      td.colSpan = 8;
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    filtered.forEach((order) => {
      const tr = document.createElement("tr");

      // Order ID
      const tdId = el("td", "mono text-gold", `#${order.id}`);

      // Customer
      const tdCust = document.createElement("td");
      tdCust.appendChild(el("div", "", order.fullName));
      tdCust.appendChild(el("div", "text-muted mono", order.phone));

      // Destination
      const tdDest = document.createElement("td");
      tdDest.appendChild(el("div", "", order.city));
      tdDest.appendChild(el("div", "text-muted", order.address));

      // Items count
      const totalQty = (order.items || []).reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
      const tdItems = el("td", "mono", `${totalQty} copy / ${order.items?.length || 0} title(s)`);

      // Total
      const tdTotal = el("td", "mono text-gold", formatMoney(order.total));

      // Status
      const tdStatus = document.createElement("td");
      tdStatus.appendChild(statusPill(order.status));

      // Placed date
      const tdDate = el("td", "mono text-muted", formatDateTime(order.placedAt));

      // Actions
      const tdActions = document.createElement("td");
      const actions = el("div", "row-actions");

      const inspectBtn = el("button", "btn btn-ghost btn-xs", "Details");
      inspectBtn.type = "button";
      inspectBtn.addEventListener("click", () => openOrderDrawer(order));
      actions.appendChild(inspectBtn);

      if (order.status === "Placed") {
        const shipBtn = el("button", "btn btn-primary btn-xs", "Ship");
        shipBtn.type = "button";
        shipBtn.addEventListener("click", () => handleShipOrder(order.id, shipBtn));
        actions.appendChild(shipBtn);
      }

      if (order.status === "InTransit") {
        const deliverBtn = el("button", "btn btn-success btn-xs", "Deliver");
        deliverBtn.type = "button";
        deliverBtn.addEventListener("click", () => handleDeliverOrder(order.id, deliverBtn));
        actions.appendChild(deliverBtn);
      }

      if (order.status === "Placed" || order.status === "InTransit") {
        const cancelBtn = el("button", "btn btn-danger btn-xs", "Cancel");
        cancelBtn.type = "button";
        cancelBtn.addEventListener("click", () => promptCancelOrder(order));
        actions.appendChild(cancelBtn);
      }

      tdActions.appendChild(actions);

      tr.append(tdId, tdCust, tdDest, tdItems, tdTotal, tdStatus, tdDate, tdActions);
      tbody.appendChild(tr);
    });
  }

  function renderBandsGrid() {
    const grid = $("bandsGrid");
    clear(grid);

    const vinylCounts = {};
    state.vinyls.forEach((v) => {
      vinylCounts[v.bandId] = (vinylCounts[v.bandId] || 0) + 1;
    });

    const term = state.bandSearch.trim().toLowerCase();
    const filtered = state.bands.filter((b) => {
      if (!term) return true;
      return (
        (b.bandName || "").toLowerCase().includes(term) ||
        (b.genre || "").toLowerCase().includes(term) ||
        (b.slug || "").toLowerCase().includes(term)
      );
    });

    if (filtered.length === 0) {
      grid.appendChild(el("div", "panel empty-state", "No bands match your search."));
      return;
    }

    filtered.forEach((band) => {
      const card = el("article", "band-card");

      const thumbWrap = el("div", "band-thumb-wrap");
      thumbWrap.appendChild(createSafeImage(band.bandPicture, band.bandName, "", thumbWrap));

      const body = el("div", "band-card-body");
      body.appendChild(el("span", "eyebrow", band.genre));
      body.appendChild(el("h3", "", band.bandName));
      const count = vinylCounts[band.bandId] || 0;
      body.appendChild(el("div", "band-card-meta", `/${band.slug} · ${count} vinyl${count === 1 ? "" : "s"}`));

      const actions = el("div", "band-card-actions");
      const editBtn = el("button", "btn btn-outline btn-xs", "Edit");
      editBtn.type = "button";
      editBtn.addEventListener("click", () => openBandModal(band));

      const deleteBtn = el("button", "btn btn-danger btn-xs", "Delete");
      deleteBtn.type = "button";
      deleteBtn.addEventListener("click", () => promptDeleteBand(band));

      actions.append(editBtn, deleteBtn);
      card.append(thumbWrap, body, actions);
      grid.appendChild(card);
    });
  }

  function renderVinylBandFilterOptions() {
    const filterSelect = $("vinylBandFilter");
    const current = filterSelect.value;
    clear(filterSelect);
    filterSelect.appendChild(el("option", "", "All Bands"));
    filterSelect.firstChild.value = "";

    const sortedBands = [...state.bands].sort((a, b) => a.bandName.localeCompare(b.bandName));
    sortedBands.forEach((band) => {
      const opt = el("option", "", band.bandName);
      opt.value = String(band.bandId);
      filterSelect.appendChild(opt);
    });

    if (current) filterSelect.value = current;
  }

  function renderVinylsTable() {
    const tbody = $("vinylsTableBody");
    clear(tbody);

    const term = state.vinylSearch.trim().toLowerCase();
    const filtered = state.vinyls.filter((v) => {
      if (state.vinylBandFilter && String(v.bandId) !== state.vinylBandFilter) return false;
      if (state.vinylStockFilter === "low" && v.stock > LOW_STOCK_THRESHOLD) return false;
      if (state.vinylStockFilter === "out" && v.stock !== 0) return false;
      if (!term) return true;
      return (
        (v.albumTitle || "").toLowerCase().includes(term) ||
        (v.bandName || "").toLowerCase().includes(term)
      );
    });

    if (filtered.length === 0) {
      const tr = document.createElement("tr");
      const td = el("td", "empty-state", "No vinyls match the current filter.");
      td.colSpan = 6;
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    filtered.forEach((vinyl) => {
      const tr = document.createElement("tr");

      // Album cell with cover thumb
      const tdAlbum = document.createElement("td");
      const cell = el("div", "vinyl-cell");
      cell.appendChild(createSafeImage(vinyl.image, vinyl.albumTitle, "vinyl-thumb", cell));
      const titleBlock = document.createElement("div");
      titleBlock.appendChild(el("div", "", vinyl.albumTitle));
      titleBlock.appendChild(el("div", "text-muted mono", `ID #${vinyl.vinylId}`));
      cell.appendChild(titleBlock);
      tdAlbum.appendChild(cell);

      const tdBand = el("td", "", vinyl.bandName);
      const tdYear = el("td", "mono text-muted", vinyl.releaseYear);
      const tdPrice = el("td", "mono text-gold", formatMoney(vinyl.price));

      const tdStock = document.createElement("td");
      tdStock.appendChild(stockPill(vinyl.stock));

      // Quick restock bar
      const tdRestock = document.createElement("td");
      const bar = el("div", "restock-bar");

      const add5 = el("button", "btn btn-ghost btn-xs", "+5");
      add5.type = "button";
      add5.addEventListener("click", () => handleIncreaseStock(vinyl, 5, add5));

      const add10 = el("button", "btn btn-outline btn-xs", "+10");
      add10.type = "button";
      add10.addEventListener("click", () => handleIncreaseStock(vinyl, 10, add10));

      const customInput = document.createElement("input");
      customInput.type = "number";
      customInput.min = "1";
      customInput.step = "1";
      customInput.placeholder = "Qty";
      customInput.className = "restock-input";
      customInput.setAttribute("aria-label", `Restock quantity for ${vinyl.albumTitle}`);

      const customBtn = el("button", "btn btn-primary btn-xs", "Add");
      customBtn.type = "button";
      customBtn.addEventListener("click", () => {
        const qty = Number.parseInt(customInput.value, 10);
        if (!Number.isInteger(qty) || qty <= 0) {
          showToast("Enter a positive whole number to restock.", "error");
          customInput.focus();
          return;
        }
        handleIncreaseStock(vinyl, qty, customBtn, () => {
          customInput.value = "";
        });
      });

      bar.append(add5, add10, customInput, customBtn);
      tdRestock.appendChild(bar);

      tr.append(tdAlbum, tdBand, tdYear, tdPrice, tdStock, tdRestock);
      tbody.appendChild(tr);
    });
  }

  // ---------- Order Details Drawer ----------

  function openOrderDrawer(order) {
    state.activeDrawerOrderId = order.id;
    renderOrderDrawer(order);
    $("drawerBackdrop").classList.remove("is-hidden");
    $("orderDrawer").classList.remove("is-hidden");
  }

  function renderOrderDrawer(order) {
    $("drawerTitle").textContent = `Order #${order.id}`;

    const pillHost = $("drawerStatusPill");
    const nextPill = statusPill(order.status);
    nextPill.id = "drawerStatusPill";
    pillHost.replaceWith(nextPill);

    // Shipping & metadata grid
    const shipping = $("drawerShipping");
    clear(shipping);
    const fields = [
      ["Customer", order.fullName],
      ["Phone", order.phone],
      ["Address", order.address],
      ["City", order.city],
      ["User ID", `#${order.userId}`],
      ["Order Total", formatMoney(order.total)],
    ];
    fields.forEach(([label, val]) => {
      const box = document.createElement("div");
      box.appendChild(el("dt", "", label));
      box.appendChild(el("dd", label === "Order Total" ? "mono text-gold" : "", val));
      shipping.appendChild(box);
    });

    // Timeline
    const timeline = $("drawerTimeline");
    clear(timeline);
    const events = [
      ["Placed", order.placedAt],
      order.shippedAt ? ["Shipped (In Transit)", order.shippedAt] : null,
      order.deliveredAt ? ["Delivered", order.deliveredAt] : null,
      order.cancelledAt ? ["Cancelled", order.cancelledAt] : null,
    ].filter(Boolean);

    events.forEach(([label, ts]) => {
      const li = document.createElement("li");
      li.appendChild(el("span", "label", label));
      li.appendChild(el("span", "time", formatDateTime(ts)));
      timeline.appendChild(li);
    });

    // Items table
    const itemsBody = $("drawerItemsBody");
    clear(itemsBody);
    (order.items || []).forEach((item) => {
      const tr = document.createElement("tr");
      tr.append(
        el("td", "", item.albumTitle),
        el("td", "mono", `×${item.quantity}`),
        el("td", "mono text-muted", formatMoney(item.unitPrice)),
        el("td", "mono text-gold", formatMoney(item.lineTotal))
      );
      itemsBody.appendChild(tr);
    });

    // Footer actions
    const actions = $("drawerActions");
    clear(actions);

    if (order.status === "Placed") {
      const shipBtn = el("button", "btn btn-primary btn-sm", "Mark Shipped");
      shipBtn.type = "button";
      shipBtn.addEventListener("click", () => handleShipOrder(order.id, shipBtn));
      actions.appendChild(shipBtn);
    }

    if (order.status === "InTransit") {
      const deliverBtn = el("button", "btn btn-success btn-sm", "Mark Delivered");
      deliverBtn.type = "button";
      deliverBtn.addEventListener("click", () => handleDeliverOrder(order.id, deliverBtn));
      actions.appendChild(deliverBtn);
    }

    if (order.status === "Placed" || order.status === "InTransit") {
      const cancelBtn = el("button", "btn btn-danger btn-sm", "Cancel Order & Restore Stock");
      cancelBtn.type = "button";
      cancelBtn.addEventListener("click", () => promptCancelOrder(order));
      actions.appendChild(cancelBtn);
    }

    if (order.status === "Delivered" || order.status === "Cancelled") {
      actions.appendChild(el("span", "text-muted mono", `Final status (${order.status}) — no further actions.`));
    }
  }

  function closeDrawer() {
    state.activeDrawerOrderId = null;
    $("orderDrawer").classList.add("is-hidden");
    updateBackdropVisibility();
  }

  // ---------- Modals ----------

  function updateBackdropVisibility() {
    const anyOpen =
      !$("orderDrawer").classList.contains("is-hidden") ||
      !$("bandModalWrap").classList.contains("is-hidden") ||
      !$("vinylModalWrap").classList.contains("is-hidden") ||
      !$("confirmModalWrap").classList.contains("is-hidden");
    $("drawerBackdrop").classList.toggle("is-hidden", !anyOpen);
  }

  function closeAllOverlays() {
    state.activeDrawerOrderId = null;
    state.editingBandId = null;
    state.confirmAction = null;
    $("orderDrawer").classList.add("is-hidden");
    $("bandModalWrap").classList.add("is-hidden");
    $("vinylModalWrap").classList.add("is-hidden");
    $("confirmModalWrap").classList.add("is-hidden");
    $("drawerBackdrop").classList.add("is-hidden");
  }

  function closeModal(name) {
    if (name === "band") {
      state.editingBandId = null;
      $("bandModalWrap").classList.add("is-hidden");
    } else if (name === "vinyl") {
      $("vinylModalWrap").classList.add("is-hidden");
    } else if (name === "confirm") {
      state.confirmAction = null;
      $("confirmModalWrap").classList.add("is-hidden");
    }
    updateBackdropVisibility();
  }

  function openBandModal(band = null) {
    state.editingBandId = band ? band.bandId : null;
    $("bandModalTitle").textContent = band ? `Edit Band — ${band.bandName}` : "New Band";
    $("bandSubmitBtn").textContent = band ? "Update Band" : "Create Band";
    $("bandNameInput").value = band ? band.bandName : "";
    $("bandGenreInput").value = band ? band.genre : "";
    $("bandPictureInput").value = band ? band.bandPicture : "";
    setAlert($("bandFormAlert"), "");
    updateImagePreview("bandPictureInput", "bandImagePreviewRow", "bandImagePreview");

    $("drawerBackdrop").classList.remove("is-hidden");
    $("bandModalWrap").classList.remove("is-hidden");
    $("bandNameInput").focus();
  }

  function openVinylModal() {
    const select = $("vinylBandSelect");
    clear(select);

    if (state.bands.length === 0) {
      showToast("Create a band first before adding a vinyl.", "error");
      return;
    }

    const sortedBands = [...state.bands].sort((a, b) => a.bandName.localeCompare(b.bandName));
    sortedBands.forEach((band) => {
      const opt = el("option", "", band.bandName);
      opt.value = String(band.bandId);
      select.appendChild(opt);
    });

    $("vinylTitleInput").value = "";
    $("vinylPriceInput").value = "";
    $("vinylYearInput").value = String(new Date().getFullYear());
    $("vinylStockInput").value = "10";
    $("vinylImageInput").value = "";
    setAlert($("vinylFormAlert"), "");
    updateImagePreview("vinylImageInput", "vinylImagePreviewRow", "vinylImagePreview");

    $("drawerBackdrop").classList.remove("is-hidden");
    $("vinylModalWrap").classList.remove("is-hidden");
    $("vinylTitleInput").focus();
  }

  function openConfirmModal(title, message, confirmLabel, onConfirm) {
    $("confirmModalTitle").textContent = title;
    $("confirmModalMessage").textContent = message;
    $("confirmActionBtn").textContent = confirmLabel;
    state.confirmAction = onConfirm;

    $("drawerBackdrop").classList.remove("is-hidden");
    $("confirmModalWrap").classList.remove("is-hidden");
    $("confirmActionBtn").focus();
  }

  function updateImagePreview(inputId, rowId, imgId) {
    const url = $(inputId).value.trim();
    const row = $(rowId);
    const img = $(imgId);
    if (isSafeHttpUrl(url)) {
      img.src = url;
      row.classList.remove("is-hidden");
    } else {
      row.classList.add("is-hidden");
    }
  }

  // ---------- Action Handlers ----------

  async function handleShipOrder(orderId, btn) {
    if (btn) btn.disabled = true;
    try {
      await AdminApi.shipOrder(orderId);
      showToast(`Order #${orderId} marked In Transit.`, "success");
      await refreshAllData(true);
    } catch (err) {
      showErrorToast(err);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function handleDeliverOrder(orderId, btn) {
    if (btn) btn.disabled = true;
    try {
      await AdminApi.deliverOrder(orderId);
      showToast(`Order #${orderId} marked Delivered.`, "success");
      await refreshAllData(true);
    } catch (err) {
      showErrorToast(err);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function promptCancelOrder(order) {
    openConfirmModal(
      `Cancel Order #${order.id}?`,
      `This will mark Order #${order.id} (${order.status}) as Cancelled and restore stock for all ${order.items?.length || 0} album line(s).`,
      "Cancel Order",
      async () => {
        await AdminApi.cancelOrder(order.id);
        showToast(`Order #${order.id} cancelled and stock restored.`, "success");
        await refreshAllData(true);
      }
    );
  }

  function promptDeleteBand(band) {
    openConfirmModal(
      `Delete ${band.bandName}?`,
      `Are you sure you want to delete "${band.bandName}" from the catalog? Bands whose vinyls appear on existing orders cannot be removed.`,
      "Delete Band",
      async () => {
        await AdminApi.deleteBand(band.bandId);
        showToast(`Deleted "${band.bandName}".`, "success");
        await refreshAllData(true);
      }
    );
  }

  async function handleIncreaseStock(vinyl, quantity, btn, onSuccess) {
    if (btn) btn.disabled = true;
    try {
      await AdminApi.increaseVinylStock(vinyl.vinylId, quantity);
      showToast(`Restocked "${vinyl.albumTitle}" (+${quantity}).`, "success");
      if (onSuccess) onSuccess();
      await refreshAllData(true);
    } catch (err) {
      showErrorToast(err);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  // ---------- Event Binding ----------

  function bindEvents() {
    // Update config labels
    $("loginApiTarget").textContent = `API: ${API_BASE_URL}`;
    $("sidebarApiLabel").textContent = `API: ${API_BASE_URL.replace(/^https?:\/\//, "")}`;
    $("loginStorefrontLink").href = STOREFRONT_URL;
    $("sidebarStorefrontLink").href = STOREFRONT_URL;

    // Session expiry hook
    AdminApi.setUnauthorizedHandler((msg) => {
      showLoginScreen(msg);
    });

    // Login form
    $("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      setAlert($("loginAlert"), "");

      const email = $("loginEmail").value.trim();
      const password = $("loginPassword").value;
      if (!email || !password) {
        setAlert($("loginAlert"), "Enter both admin email and password.");
        return;
      }

      const btn = $("loginSubmitBtn");
      btn.disabled = true;
      btn.textContent = "Signing in…";

      try {
        const user = await AdminApi.loginAdmin(email, password);
        await enterConsole(user);
        showToast(`Signed in as ${user.username}.`, "success");
      } catch (err) {
        setAlert($("loginAlert"), err.message || "Sign in failed.");
      } finally {
        btn.disabled = false;
        btn.textContent = "Sign In to Console";
      }
    });

    // Logout & Refresh
    $("logoutBtn").addEventListener("click", () => {
      AdminApi.clearSession();
      showLoginScreen("");
      showToast("Signed out.", "info");
    });

    $("refreshBtn").addEventListener("click", () => refreshAllData());

    // Navigation buttons
    document.querySelectorAll("[data-nav]").forEach((node) => {
      node.addEventListener("click", (e) => {
        e.preventDefault();
        switchView(node.dataset.nav);
      });
    });

    // Pipeline status jump cards on Overview
    document.querySelectorAll("[data-jump-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchView("orders");
        setOrderStatusTab(btn.dataset.jumpStatus || "");
      });
    });

    // Orders filter tabs & search
    document.querySelectorAll("#orderStatusTabs .filter-tab").forEach((btn) => {
      btn.addEventListener("click", () => setOrderStatusTab(btn.dataset.status || ""));
    });

    $("orderSearchInput").addEventListener("input", (e) => {
      state.orderSearch = e.target.value;
      renderOrdersTable();
    });

    // Bands search & create
    $("bandSearchInput").addEventListener("input", (e) => {
      state.bandSearch = e.target.value;
      renderBandsGrid();
    });

    $("newBandBtn").addEventListener("click", () => openBandModal(null));

    $("bandPictureInput").addEventListener("input", () => {
      updateImagePreview("bandPictureInput", "bandImagePreviewRow", "bandImagePreview");
    });

    $("bandForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      setAlert($("bandFormAlert"), "");

      const dto = {
        bandName: $("bandNameInput").value.trim(),
        genre: $("bandGenreInput").value.trim(),
        bandPicture: $("bandPictureInput").value.trim(),
      };

      if (!dto.bandName || !dto.genre || !dto.bandPicture) {
        setAlert($("bandFormAlert"), "Band name, genre, and image URL are all required.");
        return;
      }

      const btn = $("bandSubmitBtn");
      btn.disabled = true;
      try {
        if (state.editingBandId !== null) {
          await AdminApi.updateBand(state.editingBandId, dto);
          showToast(`Updated "${dto.bandName}".`, "success");
        } else {
          await AdminApi.createBand(dto);
          showToast(`Created "${dto.bandName}".`, "success");
        }
        closeModal("band");
        await refreshAllData(true);
      } catch (err) {
        setAlert($("bandFormAlert"), err.message || "Could not save band.");
      } finally {
        btn.disabled = false;
      }
    });

    // Vinyls search, filters & create
    $("vinylSearchInput").addEventListener("input", (e) => {
      state.vinylSearch = e.target.value;
      renderVinylsTable();
    });

    $("vinylBandFilter").addEventListener("change", (e) => {
      state.vinylBandFilter = e.target.value;
      renderVinylsTable();
    });

    $("vinylStockFilter").addEventListener("change", (e) => {
      state.vinylStockFilter = e.target.value;
      renderVinylsTable();
    });

    $("newVinylBtn").addEventListener("click", openVinylModal);

    $("vinylImageInput").addEventListener("input", () => {
      updateImagePreview("vinylImageInput", "vinylImagePreviewRow", "vinylImagePreview");
    });

    $("vinylForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      setAlert($("vinylFormAlert"), "");

      const bandId = Number.parseInt($("vinylBandSelect").value, 10);
      const albumTitle = $("vinylTitleInput").value.trim();
      const price = Number.parseFloat($("vinylPriceInput").value);
      const releaseYear = Number.parseInt($("vinylYearInput").value, 10);
      const initialStock = Number.parseInt($("vinylStockInput").value, 10);
      const image = $("vinylImageInput").value.trim();

      if (!albumTitle || !image) {
        setAlert($("vinylFormAlert"), "Album title and cover image URL are required.");
        return;
      }
      if (!Number.isFinite(price) || price < 0) {
        setAlert($("vinylFormAlert"), "Enter a valid non-negative price.");
        return;
      }
      if (!Number.isInteger(releaseYear) || releaseYear < 1900) {
        setAlert($("vinylFormAlert"), "Enter a valid release year.");
        return;
      }
      if (!Number.isInteger(initialStock) || initialStock < 0) {
        setAlert($("vinylFormAlert"), "Initial stock must be 0 or greater.");
        return;
      }

      const btn = $("vinylSubmitBtn");
      btn.disabled = true;
      try {
        await AdminApi.createVinyl({
          albumTitle,
          price,
          releaseYear,
          image,
          bandId,
          initialStock,
        });
        showToast(`Created vinyl "${albumTitle}".`, "success");
        closeModal("vinyl");
        await refreshAllData(true);
      } catch (err) {
        setAlert($("vinylFormAlert"), err.message || "Could not create vinyl.");
      } finally {
        btn.disabled = false;
      }
    });

    // Confirm modal execution
    $("confirmActionBtn").addEventListener("click", async () => {
      if (!state.confirmAction) return;
      const btn = $("confirmActionBtn");
      btn.disabled = true;
      try {
        await state.confirmAction();
        closeModal("confirm");
      } catch (err) {
        showErrorToast(err);
        closeModal("confirm");
      } finally {
        btn.disabled = false;
      }
    });

    // Close drawer / modals
    $("closeDrawerBtn").addEventListener("click", closeDrawer);
    $("drawerBackdrop").addEventListener("click", closeAllOverlays);
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!$("confirmModalWrap").classList.contains("is-hidden")) {
          closeModal("confirm");
        } else if (!$("bandModalWrap").classList.contains("is-hidden")) {
          closeModal("band");
        } else if (!$("vinylModalWrap").classList.contains("is-hidden")) {
          closeModal("vinyl");
        } else if (!$("orderDrawer").classList.contains("is-hidden")) {
          closeDrawer();
        }
      }
    });
  }

  // ---------- Boot ----------

  async function init() {
    bindEvents();

    try {
      const existingAdmin = await AdminApi.verifyAdminSession();
      if (existingAdmin) {
        await enterConsole(existingAdmin);
      } else {
        showLoginScreen("");
      }
    } catch (err) {
      showLoginScreen(err.message || "Unable to reach API.");
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();

