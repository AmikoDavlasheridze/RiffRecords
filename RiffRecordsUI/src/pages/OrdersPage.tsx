import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { StoreApiError, storeApi } from "../api/client";
import { StatusPill } from "../components/StatusPill";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import type { Order, OrderStatus } from "../types/models";
import { formatDateTime, formatMoney } from "../utils/format";

type StatusFilter = "" | OrderStatus;

const TABS: { key: StatusFilter; label: string }[] = [
  { key: "", label: "All" },
  { key: "Placed", label: "Placed" },
  { key: "InTransit", label: "In Transit" },
  { key: "Delivered", label: "Delivered" },
  { key: "Cancelled", label: "Cancelled" },
];

export function OrdersPage() {
  const { user, openAuthModal, handleUnauthorized } = useAuth();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("");
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState<{ message: string; meta?: string } | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  useEffect(() => {
    document.title = "My Orders — RiffRecords";
  }, []);

  const loadOrders = useCallback(async () => {
    setAlert(null);
    setLoading(true);
    try {
      const data = await storeApi.getMyOrders(handleUnauthorized);
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err instanceof StoreApiError && err.status === 401) {
        return;
      }
      const apiErr = err instanceof StoreApiError ? err : null;
      const meta = [apiErr?.code, apiErr?.traceId ? `trace: ${apiErr.traceId}` : ""]
        .filter(Boolean)
        .join(" · ");
      setAlert({
        message: err instanceof Error ? err.message : "Could not load your orders.",
        meta: meta || undefined,
      });
    } finally {
      setLoading(false);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    if (!user) {
      setOrders([]);
      setConfirmCancelId(null);
      setAlert(null);
      return;
    }
    void loadOrders();
  }, [user, loadOrders]);

  const counts = useMemo(() => {
    const map: Record<StatusFilter, number> = {
      "": orders.length,
      Placed: 0,
      InTransit: 0,
      Delivered: 0,
      Cancelled: 0,
    };
    orders.forEach((o) => {
      if (map[o.status] !== undefined) map[o.status] += 1;
    });
    return map;
  }, [orders]);

  const visibleOrders = useMemo(
    () => (statusFilter ? orders.filter((o) => o.status === statusFilter) : orders),
    [orders, statusFilter]
  );

  async function handleCancelOrder(orderId: number) {
    setCancellingId(orderId);
    try {
      await storeApi.cancelOrder(orderId, handleUnauthorized);
      setConfirmCancelId(null);
      showToast(`Order #${orderId} cancelled and stock restored.`, "success");
      await loadOrders();
    } catch (err) {
      setConfirmCancelId(null);
      const apiErr = err instanceof StoreApiError ? err : null;
      const meta = [apiErr?.code, apiErr?.traceId ? `trace: ${apiErr.traceId}` : ""]
        .filter(Boolean)
        .join(" · ");
      showToast(err instanceof Error ? err.message : "Could not cancel order.", "error", meta);
      if (!(err instanceof StoreApiError && err.status === 401)) {
        await loadOrders();
      }
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <main className="section">
      <div className="container">
        <div
          className="section-head"
          style={{
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <h2>My Orders</h2>
          {user && (
            <span className="mono" style={{ fontSize: "0.8rem", color: "var(--color-muted)" }}>
              {orders.length} order{orders.length === 1 ? "" : "s"}
            </span>
          )}
        </div>

        <div aria-live="polite">
          {alert && (
            <div className="store-alert is-error" role="alert">
              <div>{alert.message}</div>
              {alert.meta && <div className="store-alert-meta">{alert.meta}</div>}
            </div>
          )}
        </div>

        {!user ? (
          <div className="checkout-gate-card">
            <h3>Sign In to View Your Orders</h3>
            <p>
              Track shipping status, review past vinyl purchases, and cancel orders before they
              leave our warehouse.
            </p>
            <div className="confirmation-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() =>
                  openAuthModal("login", {
                    reason: "Sign in to view your RiffRecords order history.",
                  })
                }
              >
                Sign In
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() =>
                  openAuthModal("register", {
                    reason: "Create an account to start placing and tracking orders.",
                  })
                }
              >
                Create Account
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="orders-toolbar">
              <div
                className="orders-tabs"
                role="tablist"
                aria-label="Filter orders by status"
              >
                {TABS.map((tab) => (
                  <button
                    key={tab.key || "all"}
                    type="button"
                    className={`orders-tab${statusFilter === tab.key ? " is-active" : ""}`}
                    onClick={() => {
                      setStatusFilter(tab.key);
                      setConfirmCancelId(null);
                    }}
                  >
                    {tab.label} ({counts[tab.key] || 0})
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={loading}
                onClick={() => void loadOrders()}
              >
                {loading ? "Syncing…" : "Refresh"}
              </button>
            </div>

            <div className="orders-list">
              {loading ? (
                <div className="store-alert is-info">Loading your orders…</div>
              ) : orders.length === 0 ? (
                <div className="checkout-gate-card">
                  <h3>No Orders Yet</h3>
                  <p>
                    You haven&apos;t placed any vinyl orders yet. Dig through the catalog and
                    pick your first pressing.
                  </p>
                  <div className="confirmation-actions">
                    <Link to="/shop" className="btn btn-primary">
                      Browse the Shop
                    </Link>
                  </div>
                </div>
              ) : visibleOrders.length === 0 ? (
                <div className="store-alert is-info">
                  No orders with status &quot;
                  {statusFilter === "InTransit" ? "In Transit" : statusFilter}&quot;.
                </div>
              ) : (
                visibleOrders.map((order) => {
                  const totalCopies = (order.items || []).reduce(
                    (sum, i) => sum + (Number(i.quantity) || 0),
                    0
                  );
                  const copyLabel = `${totalCopies} record${totalCopies === 1 ? "" : "s"}`;

                  const milestones: [string, string][] = [
                    ["Placed", order.placedAt],
                    ...(order.shippedAt ? ([["Shipped", order.shippedAt]] as [string, string][]) : []),
                    ...(order.deliveredAt ? ([["Delivered", order.deliveredAt]] as [string, string][]) : []),
                    ...(order.cancelledAt ? ([["Cancelled", order.cancelledAt]] as [string, string][]) : []),
                  ];

                  return (
                    <article key={order.id} className="order-card">
                      <div className="order-card-head">
                        <div className="order-card-title">
                          <span className="order-card-id">Order #{order.id}</span>
                          <StatusPill status={order.status} />
                        </div>
                        <span className="order-card-total">{formatMoney(order.total)}</span>
                      </div>

                      <div className="order-card-body">
                        <div className="order-timeline">
                          {milestones.map(([label, ts]) => (
                            <span key={label}>
                              <strong>{label}: </strong>
                              {formatDateTime(ts)}
                            </span>
                          ))}
                        </div>

                        <div className="order-shipping">
                          <strong>Ship to: </strong>
                          {order.fullName} · {order.address}, {order.city} · {order.phone} · Pay
                          on Delivery
                        </div>

                        <table className="order-items-table">
                          <thead>
                            <tr>
                              <th>Album</th>
                              <th>Qty</th>
                              <th>Unit Price</th>
                              <th>Subtotal</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(order.items || []).map((item) => (
                              <tr key={`${order.id}-${item.vinylId}-${item.albumTitle}`}>
                                <td>{item.albumTitle}</td>
                                <td className="mono">×{item.quantity}</td>
                                <td className="mono">{formatMoney(item.unitPrice)}</td>
                                <td className="mono">{formatMoney(item.lineTotal)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="order-card-foot">
                        {order.status === "Placed" ? (
                          <>
                            <span className="order-foot-note">
                              {copyLabel} · Can be cancelled before shipment
                            </span>
                            <div
                              className="confirmation-actions"
                              style={{ paddingTop: 0 }}
                            >
                              {confirmCancelId === order.id ? (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    disabled={cancellingId === order.id}
                                    onClick={() => setConfirmCancelId(null)}
                                  >
                                    Keep Order
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-danger-outline btn-sm"
                                    disabled={cancellingId === order.id}
                                    onClick={() => void handleCancelOrder(order.id)}
                                  >
                                    {cancellingId === order.id
                                      ? "Cancelling…"
                                      : "Confirm Cancel"}
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn-danger-outline btn-sm"
                                  onClick={() => setConfirmCancelId(order.id)}
                                >
                                  Cancel Order
                                </button>
                              )}
                            </div>
                          </>
                        ) : order.status === "InTransit" ? (
                          <span className="order-foot-note">
                            {copyLabel} · In transit — can no longer be cancelled
                          </span>
                        ) : order.status === "Delivered" ? (
                          <span className="order-foot-note">{copyLabel} · Delivered</span>
                        ) : (
                          <span className="order-foot-note">{copyLabel} · Order cancelled</span>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
