import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { StatusPill, StockPill } from "../components/Pills";
import { useAdmin } from "../context/AdminContext";
import { LOW_STOCK_THRESHOLD, type OrderStatus } from "../types/models";
import { formatMoney } from "../utils/format";

export function OverviewPage() {
  const {
    allOrders,
    bands,
    vinyls,
    setTopbarMeta,
    openOrderDrawer,
    shipOrder,
    deliverOrder,
    adjustStock,
  } = useAdmin();
  const navigate = useNavigate();
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    setTopbarMeta({
      title: "Overview",
      subtitle: "Live orders, revenue, and stock alerts",
    });
  }, [setTopbarMeta]);

  const stats = useMemo(() => {
    const counts: Record<OrderStatus, number> = {
      Placed: 0,
      InTransit: 0,
      Delivered: 0,
      Cancelled: 0,
    };
    let activeRevenue = 0;

    allOrders.forEach((order) => {
      if (counts[order.status] !== undefined) counts[order.status] += 1;
      if (order.status !== "Cancelled") activeRevenue += Number(order.total) || 0;
    });

    const awaitingAction = counts.Placed + counts.InTransit;
    const lowStockVinyls = vinyls
      .filter((v) => v.stock <= LOW_STOCK_THRESHOLD)
      .sort((a, b) => a.stock - b.stock);

    const queue = allOrders
      .filter((o) => o.status === "Placed" || o.status === "InTransit")
      .slice(0, 6);

    return { counts, activeRevenue, awaitingAction, lowStockVinyls, queue };
  }, [allOrders, vinyls]);

  async function runBusy(key: string, fn: () => Promise<unknown>) {
    setBusyKey(key);
    try {
      await fn();
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section className="view-section">
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Active Revenue</span>
          <span className="kpi-value is-gold">{formatMoney(stats.activeRevenue)}</span>
          <span className="kpi-meta">
            {allOrders.length - stats.counts.Cancelled} active order(s)
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Awaiting Action</span>
          <span className="kpi-value">{stats.awaitingAction}</span>
          <span className="kpi-meta">
            {stats.counts.Placed} placed · {stats.counts.InTransit} in transit
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Catalog Size</span>
          <span className="kpi-value">{vinyls.length}</span>
          <span className="kpi-meta">
            {bands.length} bands · {vinyls.length} vinyls
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Low Stock Alerts</span>
          <span className="kpi-value is-danger">{stats.lowStockVinyls.length}</span>
          <span className="kpi-meta">Vinyls with ≤ {LOW_STOCK_THRESHOLD} copies</span>
        </div>
      </div>

      <div className="pipeline-strip" aria-label="Orders by status">
        <button
          type="button"
          className="pipeline-cell"
          onClick={() => navigate("/orders?status=Placed")}
        >
          <span className="pill pill-placed">Placed</span>
          <span className="count">{stats.counts.Placed}</span>
          <span className="text-muted">Ready to ship</span>
        </button>

        <button
          type="button"
          className="pipeline-cell"
          onClick={() => navigate("/orders?status=InTransit")}
        >
          <span className="pill pill-intransit">In Transit</span>
          <span className="count">{stats.counts.InTransit}</span>
          <span className="text-muted">Out with courier</span>
        </button>

        <button
          type="button"
          className="pipeline-cell"
          onClick={() => navigate("/orders?status=Delivered")}
        >
          <span className="pill pill-delivered">Delivered</span>
          <span className="count">{stats.counts.Delivered}</span>
          <span className="text-muted">Completed</span>
        </button>

        <button
          type="button"
          className="pipeline-cell"
          onClick={() => navigate("/orders?status=Cancelled")}
        >
          <span className="pill pill-cancelled">Cancelled</span>
          <span className="count">{stats.counts.Cancelled}</span>
          <span className="text-muted">Stock restored</span>
        </button>
      </div>

      <div className="overview-columns">
        <div className="panel">
          <div className="panel-head">
            <h2>Fulfillment Queue</h2>
            <button
              type="button"
              className="panel-link"
              onClick={() => navigate("/orders")}
            >
              View all orders →
            </button>
          </div>
          <ul className="queue-list">
            {stats.queue.length === 0 ? (
              <li className="empty-state">
                All caught up — no orders waiting for fulfillment.
              </li>
            ) : (
              stats.queue.map((order) => (
                <li key={order.id} className="queue-item">
                  <div className="queue-info">
                    <div className="queue-title">
                      <span className="mono text-gold">#{order.id}</span>
                      <span>{order.fullName}</span>
                      <StatusPill status={order.status} />
                    </div>
                    <div className="text-muted mono">
                      {order.city} · {order.items?.length || 0} line(s) ·{" "}
                      {formatMoney(order.total)}
                    </div>
                  </div>

                  <div className="row-actions">
                    {order.status === "Placed" && (
                      <button
                        type="button"
                        className="btn btn-primary btn-xs"
                        disabled={busyKey === `ship-${order.id}`}
                        onClick={() =>
                          void runBusy(`ship-${order.id}`, () => shipOrder(order.id))
                        }
                      >
                        Ship
                      </button>
                    )}
                    {order.status === "InTransit" && (
                      <button
                        type="button"
                        className="btn btn-success btn-xs"
                        disabled={busyKey === `deliver-${order.id}`}
                        onClick={() =>
                          void runBusy(`deliver-${order.id}`, () => deliverOrder(order.id))
                        }
                      >
                        Deliver
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => openOrderDrawer(order.id)}
                    >
                      Inspect
                    </button>
                  </div>
                </li>
              ))
            )}
          </ul>
        </div>

        <div className="panel">
          <div className="panel-head">
            <h2>Low Stock Watchlist</h2>
            <button
              type="button"
              className="panel-link"
              onClick={() => navigate("/vinyls")}
            >
              Manage stock →
            </button>
          </div>
          <ul className="queue-list">
            {stats.lowStockVinyls.length === 0 ? (
              <li className="empty-state">
                Every vinyl has more than {LOW_STOCK_THRESHOLD} copies in stock.
              </li>
            ) : (
              stats.lowStockVinyls.slice(0, 6).map((vinyl) => (
                <li key={vinyl.vinylId} className="queue-item">
                  <div className="queue-info">
                    <div className="queue-title">
                      <button
                        type="button"
                        className="vinyl-link-btn"
                        onClick={() => navigate(`/vinyls/${vinyl.vinylId}`)}
                      >
                        {vinyl.albumTitle}
                      </button>
                      <StockPill stock={vinyl.stock} />
                    </div>
                    <div className="text-muted mono">
                      {vinyl.bandName} · {formatMoney(vinyl.price)}
                    </div>
                  </div>

                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-outline btn-xs"
                      disabled={busyKey === `add5-${vinyl.vinylId}`}
                      onClick={() =>
                        void runBusy(`add5-${vinyl.vinylId}`, () =>
                          adjustStock(vinyl, 5, "increase")
                        )
                      }
                    >
                      +5
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      disabled={busyKey === `add10-${vinyl.vinylId}`}
                      onClick={() =>
                        void runBusy(`add10-${vinyl.vinylId}`, () =>
                          adjustStock(vinyl, 10, "increase")
                        )
                      }
                    >
                      +10
                    </button>
                  </div>
                </li>
              ))
            )}
          </ul>
        </div>
      </div>
    </section>
  );
}
