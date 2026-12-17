import { useEffect, useMemo } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { API_BASE_URL, STOREFRONT_URL } from "../api/endpoints";
import { useAdmin } from "../context/AdminContext";
import { LOW_STOCK_THRESHOLD } from "../types/models";
import { BandModal } from "./BandModal";
import { ConfirmModal } from "./ConfirmModal";
import { OrderDrawer } from "./OrderDrawer";
import { VinylModal } from "./VinylModal";

export function AdminLayout() {
  const {
    user,
    allOrders,
    bands,
    vinyls,
    syncing,
    topbarMeta,
    refreshAllData,
    logout,
    activeDrawerOrder,
    bandModal,
    vinylModal,
    confirmModal,
    closeConfirmModal,
    closeBandModal,
    closeVinylModal,
    closeOrderDrawer,
    closeAllOverlays,
  } = useAdmin();

  const location = useLocation();
  const navigate = useNavigate();

  const activeNav = useMemo(() => {
    const p = location.pathname;
    if (p.startsWith("/orders")) return "orders";
    if (p.startsWith("/bands")) return "bands";
    if (p.startsWith("/vinyls/")) return "bands";
    if (p.startsWith("/vinyls")) return "vinyls";
    return "overview";
  }, [location.pathname]);

  const activeOrderCount = useMemo(
    () => allOrders.filter((o) => o.status === "Placed" || o.status === "InTransit").length,
    [allOrders]
  );

  const lowStockCount = useMemo(
    () => vinyls.filter((v) => v.stock <= LOW_STOCK_THRESHOLD).length,
    [vinyls]
  );

  const anyOverlayOpen = Boolean(
    activeDrawerOrder || bandModal.open || vinylModal.open || confirmModal
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (confirmModal) {
        closeConfirmModal();
      } else if (bandModal.open) {
        closeBandModal();
      } else if (vinylModal.open) {
        closeVinylModal();
      } else if (activeDrawerOrder) {
        closeOrderDrawer();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [
    confirmModal,
    bandModal.open,
    vinylModal.open,
    activeDrawerOrder,
    closeConfirmModal,
    closeBandModal,
    closeVinylModal,
    closeOrderDrawer,
  ]);

  return (
    <>
      <div className="app-shell">
        <aside className="sidebar" aria-label="Admin navigation">
          <div className="sidebar-brand">
            <Link to="/" className="brand">
              <span className="disc" aria-hidden="true" />
              <span>RIFFRECORDS</span>
            </Link>
            <span className="admin-tag">ADMIN</span>
          </div>

          <nav className="sidebar-nav">
            <button
              type="button"
              className={`nav-item${activeNav === "overview" ? " is-active" : ""}`}
              onClick={() => navigate("/")}
            >
              <span>Overview</span>
            </button>

            <button
              type="button"
              className={`nav-item${activeNav === "orders" ? " is-active" : ""}`}
              onClick={() => navigate("/orders")}
            >
              <span>Orders</span>
              <span className={activeOrderCount > 0 ? "nav-count is-gold" : "nav-count"}>
                {activeOrderCount}
              </span>
            </button>

            <button
              type="button"
              className={`nav-item${activeNav === "bands" ? " is-active" : ""}`}
              onClick={() => navigate("/bands")}
            >
              <span>Bands</span>
              <span className="nav-count">{bands.length}</span>
            </button>

            <button
              type="button"
              className={`nav-item${activeNav === "vinyls" ? " is-active" : ""}`}
              onClick={() => navigate("/vinyls")}
            >
              <span>Vinyls &amp; Stock</span>
              <span className={lowStockCount > 0 ? "nav-count is-alert" : "nav-count"}>
                {lowStockCount}
              </span>
            </button>
          </nav>

          <div className="sidebar-footer">
            <span>API: {API_BASE_URL.replace(/^https?:\/\//, "")}</span>
            <a href={STOREFRONT_URL} target="_blank" rel="noopener noreferrer">
              Open Storefront ↗
            </a>
          </div>
        </aside>

        <div className="main-area">
          <header className="topbar">
            <div className="topbar-title-group">
              <h1>{topbarMeta.title}</h1>
              <span className="topbar-sub">{topbarMeta.subtitle}</span>
            </div>
            <div className="topbar-actions">
              <span className="user-pill">
                <span className="status-dot" aria-hidden="true" />
                <strong>{user?.username || user?.email || "Admin"}</strong>
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={syncing}
                onClick={() => void refreshAllData()}
              >
                {syncing ? "Syncing…" : "Refresh"}
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={logout}>
                Sign Out
              </button>
            </div>
          </header>

          <main className="workspace">
            <Outlet />
          </main>
        </div>
      </div>

      {anyOverlayOpen && <div className="backdrop" onClick={closeAllOverlays} />}
      <OrderDrawer />
      <BandModal />
      <VinylModal />
      <ConfirmModal />
    </>
  );
}
