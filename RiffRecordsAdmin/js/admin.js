(() => {
  const LOW_STOCK_THRESHOLD = 5;

  const VIEW_META = {
    overview: { title: "Overview", subtitle: "Live orders, revenue, and stock alerts", nav: "overview" },
    orders: { title: "Orders", subtitle: "Fulfill, ship, deliver, or cancel customer orders", nav: "orders" },
    bands: { title: "Bands", subtitle: "Click any band to manage its vinyls and tracklists", nav: "bands" },
    "band-detail": { title: "Band Catalog", subtitle: "Select a vinyl to manage its tracks and stock", nav: "bands" },
    "vinyl-detail": { title: "Vinyl & Tracklist", subtitle: "Edit album info, adjust stock, and pick the popular track", nav: "bands" },
    vinyls: { title: "Vinyls & Stock", subtitle: "Add releases, adjust stock (+/-), or open tracklists", nav: "vinyls" },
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
    selectedBandId: null,
    selectedBandDetails: null,
    selectedVinylId: null,
    selectedVinylDetails: null,
    editingBandId: null,
    editingVinylId: null,
    editingTrackId: null,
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

  function formatDuration(seconds) {
    if (seconds === null || seconds === undefined || seconds === "") return "—";
    const total = Number(seconds);
    if (!Number.isFinite(total) || total <= 0) return "—";
    const mins = Math.floor(total / 60);
    const secs = Math.floor(total % 60);
    return `${mins}:${String(secs).padStart(2, "0")}`;
  }

  // Accepts blank -> null, "4:59" -> 299, or "299" -> 299. Returns NaN on invalid input.
  function parseDurationInput(raw) {
    const trimmed = (raw || "").trim();
    if (!trimmed) return null;

    if (trimmed.includes(":")) {
      const parts = trimmed.split(":");
      if (parts.length !== 2) return Number.NaN;
      const mins = Number(parts[0]);
      const secs = Number(parts[1]);
      if (!Number.isInteger(mins) || !Number.isInteger(secs) || mins < 0 || secs < 0 || secs >= 60) {
        return Number.NaN;
      }
      const total = mins * 60 + secs;
      return total > 0 ? total : Number.NaN;
    }

    const total = Number(trimmed);
    return Number.isInteger(total) && total > 0 ? total : Number.NaN;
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
    return (
      (text || "RR")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || "")
        .join("") || "RR"
    );
  }

  function createSafeImage(url, alt, className, fallbackContainer) {
    if (!isSafeHttpUrl(url)) {
      const fb = el("div", "thumb-fallback", initials(alt));
      if (className) fb.className = `${className} thumb-fallback`;
      return fb;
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
      const [allOrders, filteredOrders, bands, vinyls, bandDetails, vinylDetails] = await Promise.all([
        AdminApi.getAdminOrders(""),
        state.orderStatusFilter ? AdminApi.getAdminOrders(state.orderStatusFilter) : Promise.resolve(null),
        AdminApi.getBands(),
        AdminApi.getVinyls(),
        state.activeView === "band-detail" && state.selectedBandId !== null
          ? AdminApi.getBandDetails(state.selectedBandId).catch(() => null)
          : Promise.resolve(null),
        state.activeView === "vinyl-detail" && state.selectedVinylId !== null
          ? AdminApi.getVinylDetails(state.selectedVinylId).catch(() => null)
          : Promise.resolve(null),
      ]);

      state.allOrders = Array.isArray(allOrders) ? allOrders : [];
      state.visibleOrders = state.orderStatusFilter
        ? Array.isArray(filteredOrders) ? filteredOrders : []
        : state.allOrders;
      state.bands = Array.isArray(bands) ? bands : [];
      state.vinyls = Array.isArray(vinyls) ? vinyls : [];

      if (state.activeView === "vinyl-detail" && state.selectedVinylId !== null) {
        if (vinylDetails) {
          state.selectedVinylDetails = vinylDetails;
          state.selectedBandId = vinylDetails.bandId;
        } else {
          state.selectedVinylId = null;
          state.selectedVinylDetails = null;
          switchView(state.selectedBandId ? "band-detail" : "bands");
        }
      }

      if (state.activeView === "band-detail" && state.selectedBandId !== null) {
        if (bandDetails) {
          state.selectedBandDetails = bandDetails;
        } else if (!state.bands.some((b) => b.bandId === state.selectedBandId)) {
          state.selectedBandId = null;
          state.selectedBandDetails = null;
          switchView("bands");
        }
      }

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

  // ---------- Navigation & Drill-Down ----------

  function switchView(viewName, customTitle, customSubtitle) {
    const meta = VIEW_META[viewName];
    if (!meta) return;
    state.activeView = viewName;

    document.querySelectorAll(".view-section").forEach((sec) => {
      sec.classList.toggle("is-hidden", sec.id !== `view-${viewName}`);
    });

    document.querySelectorAll(".sidebar-nav .nav-item").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.nav === meta.nav);
    });

    $("viewTitle").textContent = customTitle || meta.title;
    $("viewSubtitle").textContent = customSubtitle || meta.subtitle;
  }

  async function openBandDetail(bandId) {
    const band = state.bands.find((b) => b.bandId === bandId);
    if (!band) {
      switchView("bands");
      return;
    }
    state.selectedBandId = band.bandId;
    state.selectedBandDetails = null;
    state.selectedVinylId = null;
    state.selectedVinylDetails = null;
    resetTrackForm();
    switchView("band-detail", band.bandName, `${band.genre} · Select a vinyl to manage tracks & stock`);
    renderBandDetail();

    try {
      const details = await AdminApi.getBandDetails(band.bandId);
      if (state.selectedBandId === band.bandId && details) {
        state.selectedBandDetails = details;
        renderBandDetail();
      }
    } catch (err) {
      showErrorToast(err);
    }
  }

  async function openVinylDetail(vinylId) {
    state.selectedVinylId = vinylId;
    resetTrackForm();
    try {
      const details = await AdminApi.getVinylDetails(vinylId);
      if (!details) {
        showToast("Vinyl not found.", "error");
        return;
      }
      state.selectedVinylDetails = details;
      state.selectedBandId = details.bandId;
      switchView("vinyl-detail", details.albumTitle, `${details.bandName} (${details.releaseYear})`);
      renderVinylDetail();
    } catch (err) {
      showErrorToast(err);
    }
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
    if (state.activeView === "band-detail") renderBandDetail();
    if (state.activeView === "vinyl-detail") renderVinylDetail();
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

    const queueList = $("overviewQueueList");
    clear(queueList);

    const queue = state.allOrders
      .filter((o) => o.status === "Placed" || o.status === "InTransit")
      .slice(0, 6);

    if (queue.length === 0) {
      queueList.appendChild(el("li", "empty-state", "All caught up — no orders waiting for fulfillment."));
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
        info.append(title, sub);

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

        li.append(info, actions);
        queueList.appendChild(li);
      });
    }

    const lowList = $("overviewLowStockList");
    clear(lowList);

    if (lowStockVinyls.length === 0) {
      lowList.appendChild(el("li", "empty-state", "Every vinyl has more than 5 copies in stock."));
    } else {
      lowStockVinyls.slice(0, 6).forEach((vinyl) => {
        const li = el("li", "queue-item");

        const info = el("div", "queue-info");
        const title = el("div", "queue-title");
        const titleBtn = el("button", "vinyl-link-btn", vinyl.albumTitle);
        titleBtn.type = "button";
        titleBtn.addEventListener("click", () => openVinylDetail(vinyl.vinylId));
        title.append(titleBtn, stockPill(vinyl.stock));
        info.append(title, el("div", "text-muted mono", `${vinyl.bandName} · ${formatMoney(vinyl.price)}`));

        const actions = el("div", "row-actions");
        const add5 = el("button", "btn btn-outline btn-xs", "+5");
        add5.type = "button";
        add5.addEventListener("click", () => handleAdjustStock(vinyl, 5, "increase", add5));

        const add10 = el("button", "btn btn-primary btn-xs", "+10");
        add10.type = "button";
        add10.addEventListener("click", () => handleAdjustStock(vinyl, 10, "increase", add10));

        actions.append(add5, add10);
        li.append(info, actions);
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

      const tdId = el("td", "mono text-gold", `#${order.id}`);

      const tdCust = document.createElement("td");
      tdCust.append(el("div", "", order.fullName), el("div", "text-muted mono", order.phone));

      const tdDest = document.createElement("td");
      tdDest.append(el("div", "", order.city), el("div", "text-muted", order.address));

      const totalQty = (order.items || []).reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
      const tdItems = el("td", "mono", `${totalQty} copy / ${order.items?.length || 0} title(s)`);
      const tdTotal = el("td", "mono text-gold", formatMoney(order.total));

      const tdStatus = document.createElement("td");
      tdStatus.appendChild(statusPill(order.status));

      const tdDate = el("td", "mono text-muted", formatDateTime(order.placedAt));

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

  // ---------- Bands Grid (clickable -> Band Detail) ----------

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
      const card = el("article", "band-card is-clickable");
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", `Open ${band.bandName} vinyls`);

      const openBand = () => openBandDetail(band.bandId);
      card.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        openBand();
      });
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          if (e.target.closest("button")) return;
          e.preventDefault();
          openBand();
        }
      });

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
      editBtn.addEventListener("click", () => openEditBandModal(band.bandId));

      const deleteBtn = el("button", "btn btn-danger btn-xs", "Delete");
      deleteBtn.type = "button";
      deleteBtn.addEventListener("click", () => promptDeleteBand(band));

      const openHint = el("span", "band-card-open", "Vinyls →");

      actions.append(editBtn, deleteBtn, openHint);
      card.append(thumbWrap, body, actions);
      grid.appendChild(card);
    });
  }

  // ---------- Band Detail View (Band -> Vinyls) ----------

  function renderBandDetail() {
    const band = state.bands.find((b) => b.bandId === state.selectedBandId);
    if (!band) return;

    $("viewTitle").textContent = band.bandName;
    $("viewSubtitle").textContent = `${band.genre} · Select a vinyl to manage tracks & stock`;

    // Breadcrumbs: Bands / <BandName>
    const crumbs = $("bandDetailCrumbs");
    clear(crumbs);
    const backBtn = el("button", "crumb-btn", "Bands");
    backBtn.type = "button";
    backBtn.addEventListener("click", () => switchView("bands"));
    crumbs.append(backBtn, el("span", "crumb-sep", "/"), el("span", "crumb-current", band.bandName));

    // Band hero
    const bandVinyls = state.vinyls
      .filter((v) => v.bandId === band.bandId)
      .sort((a, b) => a.releaseYear - b.releaseYear);

    const hero = $("bandDetailHero");
    clear(hero);

    const coverWrap = el("div", "entity-hero-cover");
    coverWrap.appendChild(createSafeImage(band.bandPicture, band.bandName, "", coverWrap));

    const info = el("div", "entity-hero-info");
    const top = el("div", "entity-hero-top");
    const titles = document.createElement("div");
    titles.append(
      el("span", "entity-eyebrow", band.genre),
      el("h2", "", band.bandName),
      el("div", "text-muted mono", `/${band.slug} · ${bandVinyls.length} vinyl${bandVinyls.length === 1 ? "" : "s"}`)
    );

    const topActions = el("div", "row-actions");
    const editBandBtn = el("button", "btn btn-outline btn-sm", "Edit Band & Bio");
    editBandBtn.type = "button";
    editBandBtn.addEventListener("click", () => openEditBandModal(band.bandId));

    const delBandBtn = el("button", "btn btn-danger btn-sm", "Delete Band");
    delBandBtn.type = "button";
    delBandBtn.addEventListener("click", () => promptDeleteBand(band));

    topActions.append(editBandBtn, delBandBtn);
    top.append(titles, topActions);
    info.appendChild(top);
    hero.append(coverWrap, info);

    // Bio, History & Achievements panel
    const bioPanel = $("bandDetailBioPanel");
    clear(bioPanel);
    const details = state.selectedBandDetails;

    const bioHead = el("div", "panel-head");
    bioHead.appendChild(el("h2", "", "Biography & Achievements"));
    const editBioLink = el("button", "panel-link", "Edit Bio & History →");
    editBioLink.type = "button";
    editBioLink.addEventListener("click", () => openEditBandModal(band.bandId));
    bioHead.appendChild(editBioLink);
    bioPanel.appendChild(bioHead);

    const bioBody = el("div", "panel-body");
    if (!details) {
      bioBody.appendChild(el("p", "text-muted mono", "Loading biography…"));
    } else if (!details.bio && !details.history && (!details.achievements || details.achievements.length === 0)) {
      bioBody.appendChild(
        el("p", "text-muted mono", "No biography or achievements yet — click \"Edit Bio & History\" to write them.")
      );
    } else {
      const bioGrid = el("div", "bio-panel-grid");

      const textCol = document.createElement("div");
      const shortBlock = el("div", "bio-block");
      shortBlock.append(
        el("h3", "", "Short Bio (Band Page)"),
        el("p", details.bio ? "" : "text-muted", details.bio || "Not set.")
      );
      const historyBlock = el("div", "bio-block");
      historyBlock.append(
        el("h3", "", "Full Biography & History (Bio Page)"),
        el("p", details.history ? "" : "text-muted", details.history || "Not set.")
      );
      textCol.append(shortBlock, historyBlock);

      const achCol = el("div", "bio-block");
      achCol.appendChild(el("h3", "", `Key Achievements (${details.achievements?.length || 0})`));
      if (details.achievements && details.achievements.length > 0) {
        const ul = el("ul", "achievements-list");
        details.achievements.forEach((item) => ul.appendChild(el("li", "", item)));
        achCol.appendChild(ul);
      } else {
        achCol.appendChild(el("p", "text-muted", "None added yet."));
      }

      bioGrid.append(textCol, achCol);
      bioBody.appendChild(bioGrid);
    }
    bioPanel.appendChild(bioBody);

    // Band's vinyls grid
    const grid = $("bandDetailVinylsGrid");
    clear(grid);

    if (bandVinyls.length === 0) {
      grid.appendChild(
        el("div", "panel empty-state", `No vinyls yet for ${band.bandName}. Click "+ New Vinyl for Band" to add one.`)
      );
      return;
    }

    bandVinyls.forEach((vinyl) => {
      const card = el("article", "vinyl-card-admin");
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", `Manage tracks for ${vinyl.albumTitle}`);

      const openVinyl = () => openVinylDetail(vinyl.vinylId);
      card.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        openVinyl();
      });
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          if (e.target.closest("button")) return;
          e.preventDefault();
          openVinyl();
        }
      });

      const cover = el("div", "vinyl-card-cover");
      cover.appendChild(createSafeImage(vinyl.image, vinyl.albumTitle, "", cover));

      const body = el("div", "band-card-body");
      body.appendChild(el("span", "eyebrow", `Released ${vinyl.releaseYear}`));
      body.appendChild(el("h3", "", vinyl.albumTitle));
      const metaRow = el("div", "row-actions");
      metaRow.style.marginTop = "auto";
      metaRow.style.paddingTop = "8px";
      metaRow.append(el("span", "mono text-gold", formatMoney(vinyl.price)), stockPill(vinyl.stock));
      body.appendChild(metaRow);

      const actions = el("div", "band-card-actions");
      const editBtn = el("button", "btn btn-outline btn-xs", "Edit");
      editBtn.type = "button";
      editBtn.addEventListener("click", () => openEditVinylModal(vinyl.vinylId));

      const deleteBtn = el("button", "btn btn-danger btn-xs", "Delete");
      deleteBtn.type = "button";
      deleteBtn.addEventListener("click", () => promptDeleteVinyl(vinyl));

      actions.append(editBtn, deleteBtn, el("span", "band-card-open", "Tracks →"));
      card.append(cover, body, actions);
      grid.appendChild(card);
    });
  }

  // ---------- Vinyl Detail & Tracklist View (Vinyl -> Tracks & Popular Track) ----------

  function renderVinylDetail() {
    const v = state.selectedVinylDetails;
    if (!v) return;

    $("viewTitle").textContent = v.albumTitle;
    $("viewSubtitle").textContent = `${v.bandName} (${v.releaseYear})`;

    // Breadcrumbs: Bands / <BandName> / <AlbumTitle>
    const crumbs = $("vinylDetailCrumbs");
    clear(crumbs);

    const bandsCrumb = el("button", "crumb-btn", "Bands");
    bandsCrumb.type = "button";
    bandsCrumb.addEventListener("click", () => switchView("bands"));

    const bandCrumb = el("button", "crumb-btn", v.bandName);
    bandCrumb.type = "button";
    bandCrumb.addEventListener("click", () => openBandDetail(v.bandId));

    crumbs.append(
      bandsCrumb,
      el("span", "crumb-sep", "/"),
      bandCrumb,
      el("span", "crumb-sep", "/"),
      el("span", "crumb-current", v.albumTitle)
    );

    // Hero panel
    const hero = $("vinylDetailHero");
    clear(hero);

    const coverWrap = el("div", "entity-hero-cover");
    coverWrap.appendChild(createSafeImage(v.image, v.albumTitle, "", coverWrap));

    const info = el("div", "entity-hero-info");
    const top = el("div", "entity-hero-top");
    const titles = document.createElement("div");
    titles.append(
      el("span", "entity-eyebrow", `${v.bandName} · ${v.releaseYear}`),
      el("h2", "", v.albumTitle)
    );

    const topActions = el("div", "row-actions");
    const editBtn = el("button", "btn btn-outline btn-sm", "Edit Vinyl");
    editBtn.type = "button";
    editBtn.addEventListener("click", () => openVinylModal(v));

    const delBtn = el("button", "btn btn-danger btn-sm", "Delete Vinyl");
    delBtn.type = "button";
    delBtn.addEventListener("click", () => promptDeleteVinyl(v));

    topActions.append(editBtn, delBtn);
    top.append(titles, topActions);

    // 4-cell metadata strip matching RiffRecordsUI band-details.css
    const metaStrip = el("dl", "meta-strip");
    const metaItems = [
      ["Label", v.label || "—"],
      ["Released", String(v.releaseYear)],
      ["Runtime", formatDuration(v.runtimeSeconds)],
      ["Price", formatMoney(v.price)],
    ];
    metaItems.forEach(([label, value]) => {
      const cell = document.createElement("div");
      cell.append(el("dt", "", label), el("dd", label === "Price" ? "mono text-gold" : "mono", value));
      metaStrip.appendChild(cell);
    });

    info.append(top, metaStrip);

    if (v.description) {
      info.appendChild(el("p", "entity-description", v.description));
    }

    // Stock adjustment strip (-5, -1, +1, +5, +10, custom +/-)
    const stockPanel = el("div", "stock-control-panel");
    const stockStatus = el("div", "row-actions");
    stockStatus.append(el("span", "kpi-label", "Inventory:"), stockPill(v.stock));

    const stockBar = buildStockAdjustmentBar(v, true);
    stockPanel.append(stockStatus, stockBar);
    info.appendChild(stockPanel);

    hero.append(coverWrap, info);

    // Tracklist table
    const tracks = Array.isArray(v.tracks) ? v.tracks : [];
    const famous = tracks.find((t) => t.isFamous);
    $("vinylTrackCountBadge").textContent = `${tracks.length} track${tracks.length === 1 ? "" : "s"}`;
    $("vinylPopularSummary").textContent = famous
      ? `★ Popular Track: #${famous.trackNumber} ${famous.name}`
      : "No popular track selected yet — click ★ Set Popular on any track below.";

    const tbody = $("vinylTracksBody");
    clear(tbody);

    if (tracks.length === 0) {
      const tr = document.createElement("tr");
      const td = el("td", "empty-state", "No tracks on this album yet. Add the first track below.");
      td.colSpan = 4;
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      tracks.forEach((track) => {
        const tr = document.createElement("tr");
        tr.className = track.isFamous ? "track-row is-famous" : "track-row";

        const tdNum = el("td", "mono text-muted", track.trackNumber);

        const tdName = document.createElement("td");
        tdName.appendChild(el("span", "track-title-text", track.name));
        if (track.isFamous) {
          tdName.appendChild(el("span", "famous-badge", "★ Popular"));
        }

        const tdLen = el("td", "mono text-muted", formatDuration(track.durationSeconds));

        const tdActions = document.createElement("td");
        const actions = el("div", "row-actions");

        if (!track.isFamous) {
          const starBtn = el("button", "btn btn-outline btn-xs", "★ Set Popular");
          starBtn.type = "button";
          starBtn.addEventListener("click", () => handleSetFamousTrack(v.vinylId, track, starBtn));
          actions.appendChild(starBtn);
        }

        const editTrackBtn = el("button", "btn btn-ghost btn-xs", "Edit");
        editTrackBtn.type = "button";
        editTrackBtn.addEventListener("click", () => startEditTrack(track));
        actions.appendChild(editTrackBtn);

        const delTrackBtn = el("button", "btn btn-danger btn-xs", "Delete");
        delTrackBtn.type = "button";
        delTrackBtn.addEventListener("click", () => promptDeleteTrack(v.vinylId, track));
        actions.appendChild(delTrackBtn);

        tdActions.appendChild(actions);
        tr.append(tdNum, tdName, tdLen, tdActions);
        tbody.appendChild(tr);
      });
    }

    // Auto-fill next track number when not editing
    if (state.editingTrackId === null) {
      const maxNo = tracks.reduce((m, t) => Math.max(m, Number(t.trackNumber) || 0), 0);
      $("trackNumberInput").value = String(maxNo + 1);
    }
  }

  function buildStockAdjustmentBar(vinyl, showExtraButtons = false) {
    const bar = el("div", "restock-bar");

    const sub5 = el("button", "btn btn-danger btn-xs", "-5");
    sub5.type = "button";
    sub5.disabled = vinyl.stock < 5;
    sub5.addEventListener("click", () => handleAdjustStock(vinyl, 5, "decrease", sub5));

    const sub1 = el("button", "btn btn-danger btn-xs", "-1");
    sub1.type = "button";
    sub1.disabled = vinyl.stock < 1;
    sub1.addEventListener("click", () => handleAdjustStock(vinyl, 1, "decrease", sub1));

    const add5 = el("button", "btn btn-ghost btn-xs", "+5");
    add5.type = "button";
    add5.addEventListener("click", () => handleAdjustStock(vinyl, 5, "increase", add5));

    const add10 = el("button", "btn btn-outline btn-xs", "+10");
    add10.type = "button";
    add10.addEventListener("click", () => handleAdjustStock(vinyl, 10, "increase", add10));

    const customInput = document.createElement("input");
    customInput.type = "number";
    customInput.min = "1";
    customInput.step = "1";
    customInput.placeholder = "Qty";
    customInput.className = "restock-input";
    customInput.setAttribute("aria-label", `Stock adjustment quantity for ${vinyl.albumTitle}`);

    const readQty = () => {
      const qty = Number.parseInt(customInput.value, 10);
      if (!Number.isInteger(qty) || qty <= 0) {
        showToast("Enter a positive whole number.", "error");
        customInput.focus();
        return null;
      }
      return qty;
    };

    const customAddBtn = el("button", "btn btn-primary btn-xs", "+ Add");
    customAddBtn.type = "button";
    customAddBtn.addEventListener("click", () => {
      const qty = readQty();
      if (qty) handleAdjustStock(vinyl, qty, "increase", customAddBtn, () => { customInput.value = ""; });
    });

    const customSubBtn = el("button", "btn btn-danger btn-xs", "- Sub");
    customSubBtn.type = "button";
    customSubBtn.disabled = vinyl.stock < 1;
    customSubBtn.addEventListener("click", () => {
      const qty = readQty();
      if (qty) handleAdjustStock(vinyl, qty, "decrease", customSubBtn, () => { customInput.value = ""; });
    });

    if (showExtraButtons) {
      const add1 = el("button", "btn btn-ghost btn-xs", "+1");
      add1.type = "button";
      add1.addEventListener("click", () => handleAdjustStock(vinyl, 1, "increase", add1));
      bar.append(sub5, sub1, add1, add5, add10, customInput, customAddBtn, customSubBtn);
    } else {
      bar.append(sub5, sub1, add5, add10, customInput, customAddBtn, customSubBtn);
    }

    return bar;
  }

  // ---------- Global Vinyls & Stock Table ----------

  function renderVinylBandFilterOptions() {
    const filterSelect = $("vinylBandFilter");
    const current = filterSelect.value;
    clear(filterSelect);
    const allOpt = el("option", "", "All Bands");
    allOpt.value = "";
    filterSelect.appendChild(allOpt);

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
      td.colSpan = 7;
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    filtered.forEach((vinyl) => {
      const tr = document.createElement("tr");

      const tdAlbum = document.createElement("td");
      const cell = el("div", "vinyl-cell");
      cell.appendChild(createSafeImage(vinyl.image, vinyl.albumTitle, "vinyl-thumb", cell));
      const titleBlock = document.createElement("div");
      const titleBtn = el("button", "vinyl-link-btn", vinyl.albumTitle);
      titleBtn.type = "button";
      titleBtn.addEventListener("click", () => openVinylDetail(vinyl.vinylId));
      titleBlock.append(titleBtn, el("div", "text-muted mono", `ID #${vinyl.vinylId}`));
      cell.appendChild(titleBlock);
      tdAlbum.appendChild(cell);

      const tdBand = document.createElement("td");
      const bandBtn = el("button", "crumb-btn", vinyl.bandName);
      bandBtn.type = "button";
      bandBtn.addEventListener("click", () => openBandDetail(vinyl.bandId));
      tdBand.appendChild(bandBtn);

      const tdYear = el("td", "mono text-muted", vinyl.releaseYear);
      const tdPrice = el("td", "mono text-gold", formatMoney(vinyl.price));

      const tdStock = document.createElement("td");
      tdStock.appendChild(stockPill(vinyl.stock));

      const tdRestock = document.createElement("td");
      tdRestock.appendChild(buildStockAdjustmentBar(vinyl, false));

      const tdActions = document.createElement("td");
      const actions = el("div", "row-actions");

      const tracksBtn = el("button", "btn btn-outline btn-xs", "Tracks");
      tracksBtn.type = "button";
      tracksBtn.addEventListener("click", () => openVinylDetail(vinyl.vinylId));

      const editBtn = el("button", "btn btn-ghost btn-xs", "Edit");
      editBtn.type = "button";
      editBtn.addEventListener("click", () => openEditVinylModal(vinyl.vinylId));

      const delBtn = el("button", "btn btn-danger btn-xs", "Delete");
      delBtn.type = "button";
      delBtn.addEventListener("click", () => promptDeleteVinyl(vinyl));

      actions.append(tracksBtn, editBtn, delBtn);
      tdActions.appendChild(actions);

      tr.append(tdAlbum, tdBand, tdYear, tdPrice, tdStock, tdRestock, tdActions);
      tbody.appendChild(tr);
    });
  }

  // ---------- Track Form Helpers ----------

  function resetTrackForm() {
    state.editingTrackId = null;
    $("trackFormHeading").textContent = "Add Track";
    $("trackSubmitBtn").textContent = "+ Add Track";
    $("trackCancelEditBtn").classList.add("is-hidden");
    $("trackFamousWrap").classList.remove("is-hidden");
    $("trackNameInput").value = "";
    $("trackDurationInput").value = "";
    $("trackFamousCheckbox").checked = false;
    setAlert($("trackFormAlert"), "");

    const tracks = state.selectedVinylDetails?.tracks || [];
    const maxNo = tracks.reduce((m, t) => Math.max(m, Number(t.trackNumber) || 0), 0);
    $("trackNumberInput").value = String(maxNo + 1);
  }

  function startEditTrack(track) {
    state.editingTrackId = track.id;
    $("trackFormHeading").textContent = `Edit Track #${track.trackNumber} — ${track.name}`;
    $("trackSubmitBtn").textContent = "Save Track";
    $("trackCancelEditBtn").classList.remove("is-hidden");
    // Popular track switching happens via the dedicated ★ Set Popular button
    $("trackFamousWrap").classList.add("is-hidden");
    $("trackNumberInput").value = String(track.trackNumber);
    $("trackNameInput").value = track.name;
    $("trackDurationInput").value = track.durationSeconds ? formatDuration(track.durationSeconds) : "";
    setAlert($("trackFormAlert"), "");
    $("trackNameInput").focus();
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
      box.append(el("dt", "", label), el("dd", label === "Order Total" ? "mono text-gold" : "", val));
      shipping.appendChild(box);
    });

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
      li.append(el("span", "label", label), el("span", "time", formatDateTime(ts)));
      timeline.appendChild(li);
    });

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
    state.editingVinylId = null;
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
      state.editingVinylId = null;
      $("vinylModalWrap").classList.add("is-hidden");
    } else if (name === "confirm") {
      state.confirmAction = null;
      $("confirmModalWrap").classList.add("is-hidden");
    }
    updateBackdropVisibility();
  }

  async function openEditBandModal(bandId) {
    try {
      const details = await AdminApi.getBandDetails(bandId);
      if (!details) {
        showToast("Band not found.", "error");
        return;
      }
      openBandModal(details);
    } catch (err) {
      showErrorToast(err);
    }
  }

  function openBandModal(band = null) {
    state.editingBandId = band ? band.bandId : null;
    $("bandModalTitle").textContent = band ? `Edit Band — ${band.bandName}` : "New Band";
    $("bandSubmitBtn").textContent = band ? "Update Band" : "Create Band";
    $("bandNameInput").value = band ? band.bandName : "";
    $("bandGenreInput").value = band ? band.genre : "";
    $("bandPictureInput").value = band ? band.bandPicture : "";
    $("bandBioInput").value = band?.bio || "";
    $("bandHistoryInput").value = band?.history || "";
    $("bandAchievementsInput").value = Array.isArray(band?.achievements) ? band.achievements.join("\n") : "";
    setAlert($("bandFormAlert"), "");
    updateImagePreview("bandPictureInput", "bandImagePreviewRow", "bandImagePreview");

    $("drawerBackdrop").classList.remove("is-hidden");
    $("bandModalWrap").classList.remove("is-hidden");
    $("bandNameInput").focus();
  }

  async function openEditVinylModal(vinylId) {
    try {
      const details = await AdminApi.getVinylDetails(vinylId);
      if (!details) {
        showToast("Vinyl not found.", "error");
        return;
      }
      openVinylModal(details);
    } catch (err) {
      showErrorToast(err);
    }
  }

  function openVinylModal(existingVinyl = null, presetBandId = null) {
    const isEdit = Boolean(existingVinyl);
    state.editingVinylId = isEdit ? existingVinyl.vinylId : null;

    $("vinylModalTitle").textContent = isEdit ? `Edit Vinyl — ${existingVinyl.albumTitle}` : "New Vinyl";
    $("vinylSubmitBtn").textContent = isEdit ? "Save Changes" : "Create Vinyl";

    $("vinylBandGroup").classList.toggle("is-hidden", isEdit);
    $("vinylStockGroup").classList.toggle("is-hidden", isEdit);

    if (!isEdit) {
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

      if (presetBandId) select.value = String(presetBandId);
    }

    $("vinylTitleInput").value = isEdit ? existingVinyl.albumTitle : "";
    $("vinylPriceInput").value = isEdit ? String(existingVinyl.price) : "";
    $("vinylYearInput").value = isEdit ? String(existingVinyl.releaseYear) : String(new Date().getFullYear());
    $("vinylStockInput").value = "10";
    $("vinylImageInput").value = isEdit ? existingVinyl.image : "";
    $("vinylLabelInput").value = isEdit ? existingVinyl.label || "" : "";
    $("vinylRuntimeInput").value =
      isEdit && existingVinyl.runtimeSeconds ? formatDuration(existingVinyl.runtimeSeconds) : "";
    $("vinylDescriptionInput").value = isEdit ? existingVinyl.description || "" : "";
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
        if (state.selectedBandId === band.bandId) {
          state.selectedBandId = null;
          state.selectedVinylId = null;
          state.selectedVinylDetails = null;
          switchView("bands");
        }
        await refreshAllData(true);
      }
    );
  }

  function promptDeleteVinyl(vinyl) {
    openConfirmModal(
      `Delete "${vinyl.albumTitle}"?`,
      `This removes "${vinyl.albumTitle}" and its tracklist permanently. Vinyls that appear on existing orders cannot be deleted.`,
      "Delete Vinyl",
      async () => {
        await AdminApi.deleteVinyl(vinyl.vinylId);
        showToast(`Deleted "${vinyl.albumTitle}".`, "success");
        if (state.selectedVinylId === vinyl.vinylId) {
          state.selectedVinylId = null;
          state.selectedVinylDetails = null;
          if (state.selectedBandId) {
            switchView("band-detail");
          } else {
            switchView("vinyls");
          }
        }
        await refreshAllData(true);
      }
    );
  }

  async function handleAdjustStock(vinyl, quantity, direction, btn, onSuccess) {
    if (btn) btn.disabled = true;
    try {
      if (direction === "decrease") {
        await AdminApi.decreaseVinylStock(vinyl.vinylId, quantity);
        showToast(`Decreased "${vinyl.albumTitle}" stock by -${quantity}.`, "success");
      } else {
        await AdminApi.increaseVinylStock(vinyl.vinylId, quantity);
        showToast(`Restocked "${vinyl.albumTitle}" (+${quantity}).`, "success");
      }
      if (onSuccess) onSuccess();
      await refreshAllData(true);
    } catch (err) {
      showErrorToast(err);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function handleSetFamousTrack(vinylId, track, btn) {
    if (btn) btn.disabled = true;
    try {
      await AdminApi.setFamousTrack(vinylId, track.id);
      showToast(`"${track.name}" is now the album's popular track ★.`, "success");
      await refreshAllData(true);
    } catch (err) {
      showErrorToast(err);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function promptDeleteTrack(vinylId, track) {
    openConfirmModal(
      `Delete Track #${track.trackNumber}?`,
      `Remove "${track.name}" from this album's tracklist?`,
      "Delete Track",
      async () => {
        await AdminApi.deleteTrack(vinylId, track.id);
        showToast(`Removed track "${track.name}".`, "success");
        if (state.editingTrackId === track.id) resetTrackForm();
        await refreshAllData(true);
      }
    );
  }

  // ---------- Event Binding ----------

  function bindEvents() {
    $("loginApiTarget").textContent = `API: ${API_BASE_URL}`;
    $("sidebarApiLabel").textContent = `API: ${API_BASE_URL.replace(/^https?:\/\//, "")}`;
    $("loginStorefrontLink").href = STOREFRONT_URL;
    $("sidebarStorefrontLink").href = STOREFRONT_URL;

    AdminApi.setUnauthorizedHandler((msg) => showLoginScreen(msg));

    // Login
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

    $("logoutBtn").addEventListener("click", () => {
      AdminApi.clearSession();
      showLoginScreen("");
      showToast("Signed out.", "info");
    });

    $("refreshBtn").addEventListener("click", () => refreshAllData());

    document.querySelectorAll("[data-nav]").forEach((node) => {
      node.addEventListener("click", (e) => {
        e.preventDefault();
        switchView(node.dataset.nav);
      });
    });

    document.querySelectorAll("[data-jump-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchView("orders");
        setOrderStatusTab(btn.dataset.jumpStatus || "");
      });
    });

    document.querySelectorAll("#orderStatusTabs .filter-tab").forEach((btn) => {
      btn.addEventListener("click", () => setOrderStatusTab(btn.dataset.status || ""));
    });

    $("orderSearchInput").addEventListener("input", (e) => {
      state.orderSearch = e.target.value;
      renderOrdersTable();
    });

    // Bands
    $("bandSearchInput").addEventListener("input", (e) => {
      state.bandSearch = e.target.value;
      renderBandsGrid();
    });

    $("newBandBtn").addEventListener("click", () => openBandModal(null));
    $("bandDetailNewVinylBtn").addEventListener("click", () => openVinylModal(null, state.selectedBandId));

    $("bandPictureInput").addEventListener("input", () => {
      updateImagePreview("bandPictureInput", "bandImagePreviewRow", "bandImagePreview");
    });

    $("bandForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      setAlert($("bandFormAlert"), "");

      const achievements = $("bandAchievementsInput")
        .value.split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      const dto = {
        bandName: $("bandNameInput").value.trim(),
        genre: $("bandGenreInput").value.trim(),
        bandPicture: $("bandPictureInput").value.trim(),
        bio: $("bandBioInput").value.trim(),
        history: $("bandHistoryInput").value.trim(),
        achievements,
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

    // Vinyls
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

    $("newVinylBtn").addEventListener("click", () => openVinylModal(null, null));

    $("vinylImageInput").addEventListener("input", () => {
      updateImagePreview("vinylImageInput", "vinylImagePreviewRow", "vinylImagePreview");
    });

    $("vinylForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      setAlert($("vinylFormAlert"), "");

      const albumTitle = $("vinylTitleInput").value.trim();
      const price = Number.parseFloat($("vinylPriceInput").value);
      const releaseYear = Number.parseInt($("vinylYearInput").value, 10);
      const image = $("vinylImageInput").value.trim();
      const label = $("vinylLabelInput").value.trim() || null;
      const description = $("vinylDescriptionInput").value.trim() || null;
      const runtimeSeconds = parseDurationInput($("vinylRuntimeInput").value);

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
      if (Number.isNaN(runtimeSeconds)) {
        setAlert($("vinylFormAlert"), "Runtime must be m:ss (e.g. 48:43) or a positive number of seconds.");
        return;
      }

      const btn = $("vinylSubmitBtn");
      btn.disabled = true;
      try {
        if (state.editingVinylId !== null) {
          await AdminApi.updateVinyl(state.editingVinylId, {
            albumTitle,
            price,
            releaseYear,
            image,
            description,
            label,
            runtimeSeconds,
          });
          showToast(`Updated "${albumTitle}".`, "success");
        } else {
          const bandId = Number.parseInt($("vinylBandSelect").value, 10);
          const initialStock = Number.parseInt($("vinylStockInput").value, 10);
          if (!Number.isInteger(initialStock) || initialStock < 0) {
            setAlert($("vinylFormAlert"), "Initial stock must be 0 or greater.");
            btn.disabled = false;
            return;
          }

          const created = await AdminApi.createVinyl({
            albumTitle,
            price,
            releaseYear,
            image,
            bandId,
            initialStock,
            description,
            label,
            runtimeSeconds,
          });
          showToast(`Created "${albumTitle}". Click it to add tracks!`, "success");
          closeModal("vinyl");
          await refreshAllData(true);
          if (created?.vinylId) {
            await openVinylDetail(created.vinylId);
          }
          return;
        }
        closeModal("vinyl");
        await refreshAllData(true);
      } catch (err) {
        setAlert($("vinylFormAlert"), err.message || "Could not save vinyl.");
      } finally {
        btn.disabled = false;
      }
    });

    // Track add / edit form
    $("trackCancelEditBtn").addEventListener("click", resetTrackForm);

    $("trackForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      setAlert($("trackFormAlert"), "");
      const v = state.selectedVinylDetails;
      if (!v) return;

      const trackNumber = Number.parseInt($("trackNumberInput").value, 10);
      const name = $("trackNameInput").value.trim();
      const durationSeconds = parseDurationInput($("trackDurationInput").value);

      if (!Number.isInteger(trackNumber) || trackNumber <= 0) {
        setAlert($("trackFormAlert"), "Track number must be a positive whole number.");
        return;
      }
      if (!name) {
        setAlert($("trackFormAlert"), "Track name cannot be blank.");
        return;
      }
      if (Number.isNaN(durationSeconds)) {
        setAlert($("trackFormAlert"), "Length must be m:ss (e.g. 4:15) or positive seconds.");
        return;
      }

      const btn = $("trackSubmitBtn");
      btn.disabled = true;
      try {
        if (state.editingTrackId !== null) {
          await AdminApi.updateTrack(v.vinylId, state.editingTrackId, {
            trackNumber,
            name,
            durationSeconds,
            isFamous: false,
          });
          showToast(`Updated track #${trackNumber} "${name}".`, "success");
          resetTrackForm();
        } else {
          const wantFamous = $("trackFamousCheckbox").checked;
          const alreadyHasFamous = (v.tracks || []).some((t) => t.isFamous);

          // If album already has a famous track and admin checked ★, create non-famous then swap atomically.
          const created = await AdminApi.addTrack(v.vinylId, {
            trackNumber,
            name,
            durationSeconds,
            isFamous: wantFamous && !alreadyHasFamous,
          });

          if (wantFamous && alreadyHasFamous && created?.id) {
            await AdminApi.setFamousTrack(v.vinylId, created.id);
          }

          showToast(`Added track #${trackNumber} "${name}".`, "success");
          resetTrackForm();
        }
        await refreshAllData(true);
      } catch (err) {
        setAlert($("trackFormAlert"), err.message || "Could not save track.");
      } finally {
        btn.disabled = false;
      }
    });

    // Confirm modal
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

    // Close overlays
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
