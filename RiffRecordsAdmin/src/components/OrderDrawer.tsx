import { useState } from "react";
import { useAdmin } from "../context/AdminContext";
import { formatDateTime, formatMoney } from "../utils/format";
import { StatusPill } from "./Pills";

export function OrderDrawer() {
  const { activeDrawerOrder, closeOrderDrawer, shipOrder, deliverOrder, promptCancelOrder } =
    useAdmin();
  const [busy, setBusy] = useState(false);

  if (!activeDrawerOrder) return null;
  const order = activeDrawerOrder;

  const shippingFields: [string, string, boolean?][] = [
    ["Customer", order.fullName],
    ["Phone", order.phone],
    ["Address", order.address],
    ["City", order.city],
    ["User ID", `#${order.userId}`],
    ["Order Total", formatMoney(order.total), true],
  ];

  const timelineEvents: [string, string][] = [
    ["Placed", order.placedAt],
    ...(order.shippedAt ? ([["Shipped (In Transit)", order.shippedAt]] as [string, string][]) : []),
    ...(order.deliveredAt ? ([["Delivered", order.deliveredAt]] as [string, string][]) : []),
    ...(order.cancelledAt ? ([["Cancelled", order.cancelledAt]] as [string, string][]) : []),
  ];

  async function handleAction(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside
      className="drawer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawerTitle"
    >
      <div className="drawer-head">
        <div>
          <h2 id="drawerTitle">Order #{order.id}</h2>
          <StatusPill status={order.status} />
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-label="Close order details"
          onClick={closeOrderDrawer}
        >
          Close
        </button>
      </div>

      <div className="drawer-body">
        <dl className="detail-grid">
          {shippingFields.map(([label, val, highlight]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd className={highlight ? "mono text-gold" : undefined}>{val}</dd>
            </div>
          ))}
        </dl>

        <div>
          <h3 className="kpi-label" style={{ marginBottom: 10 }}>
            Status Timeline
          </h3>
          <ul className="timeline">
            {timelineEvents.map(([label, ts]) => (
              <li key={label}>
                <span className="label">{label}</span>
                <span className="time">{formatDateTime(ts)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="kpi-label" style={{ marginBottom: 10 }}>
            Ordered Vinyls
          </h3>
          <div className="panel">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Album</th>
                  <th>Qty</th>
                  <th>Unit</th>
                  <th>Line</th>
                </tr>
              </thead>
              <tbody>
                {(order.items || []).map((item) => (
                  <tr key={`${order.id}-${item.vinylId}-${item.albumTitle}`}>
                    <td>{item.albumTitle}</td>
                    <td className="mono">×{item.quantity}</td>
                    <td className="mono text-muted">{formatMoney(item.unitPrice)}</td>
                    <td className="mono text-gold">{formatMoney(item.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="drawer-foot">
        {order.status === "Placed" && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busy}
            onClick={() => void handleAction(() => shipOrder(order.id))}
          >
            Mark Shipped
          </button>
        )}

        {order.status === "InTransit" && (
          <button
            type="button"
            className="btn btn-success btn-sm"
            disabled={busy}
            onClick={() => void handleAction(() => deliverOrder(order.id))}
          >
            Mark Delivered
          </button>
        )}

        {(order.status === "Placed" || order.status === "InTransit") && (
          <button
            type="button"
            className="btn btn-danger btn-sm"
            disabled={busy}
            onClick={() => promptCancelOrder(order)}
          >
            Cancel Order &amp; Restore Stock
          </button>
        )}

        {(order.status === "Delivered" || order.status === "Cancelled") && (
          <span className="text-muted mono">
            Final status ({order.status}) — no further actions.
          </span>
        )}
      </div>
    </aside>
  );
}
