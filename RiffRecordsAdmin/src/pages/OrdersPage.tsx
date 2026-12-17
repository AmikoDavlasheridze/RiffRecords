import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ApiError, adminApi } from "../api/client";
import { StatusPill } from "../components/Pills";
import { useAdmin } from "../context/AdminContext";
import { useToast } from "../context/ToastContext";
import type { Order, OrderStatus } from "../types/models";
import { formatDateTime, formatMoney } from "../utils/format";

type StatusFilter = "" | OrderStatus;

const STATUS_TABS: { key: StatusFilter; label: string }[] = [
  { key: "", label: "All" },
  { key: "Placed", label: "Placed" },
  { key: "InTransit", label: "In Transit" },
  { key: "Delivered", label: "Delivered" },
  { key: "Cancelled", label: "Cancelled" },
];

const VALID_STATUSES = new Set<string>(["", "Placed", "InTransit", "Delivered", "Cancelled"]);

export function OrdersPage() {
  const {
    allOrders,
    dataVersion,
    setTopbarMeta,
    openOrderDrawer,
    shipOrder,
    deliverOrder,
    promptCancelOrder,
  } = useAdmin();
  const { showErrorToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawParam = searchParams.get("status") || "";
  const statusFilter: StatusFilter = VALID_STATUSES.has(rawParam)
    ? (rawParam as StatusFilter)
    : "";

  const [filteredServerOrders, setFilteredServerOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    setTopbarMeta({
      title: "Orders",
      subtitle: "Fulfill, ship, deliver, or cancel customer orders",
    });
  }, [setTopbarMeta]);

  useEffect(() => {
    if (!statusFilter) {
      setFilteredServerOrders(allOrders);
      return;
    }
    let cancelled = false;
    adminApi
      .getAdminOrders(statusFilter)
      .then((data) => {
        if (!cancelled) {
          setFilteredServerOrders(Array.isArray(data) ? data : []);
        }
      })
      .catch((err) => {
        if (!cancelled && !(err instanceof ApiError && err.status === 401)) {
          showErrorToast(err);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [statusFilter, dataVersion, allOrders, showErrorToast]);

  const baseOrders = statusFilter ? filteredServerOrders : allOrders;

  const visibleOrders = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return baseOrders;
    return baseOrders.filter(
      (o) =>
        String(o.id).includes(term) ||
        `#${o.id}`.includes(term) ||
        (o.fullName || "").toLowerCase().includes(term) ||
        (o.city || "").toLowerCase().includes(term) ||
        (o.phone || "").toLowerCase().includes(term)
    );
  }, [baseOrders, search]);

  function selectStatus(status: StatusFilter) {
    if (status) {
      setSearchParams({ status });
    } else {
      setSearchParams({});
    }
  }

  async function runBusy(key: string, fn: () => Promise<void>) {
    setBusyKey(key);
    try {
      await fn();
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section className="view-section">
      <div className="toolbar">
        <div
          className="filter-tabs"
          role="tablist"
          aria-label="Filter orders by status"
        >
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key || "all"}
              type="button"
              className={`filter-tab${statusFilter === tab.key ? " is-active" : ""}`}
              onClick={() => selectStatus(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="toolbar-controls">
          <input
            className="search-input"
            type="search"
            placeholder="Search #ID, name, city, phone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="panel">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Destination</th>
                <th>Items</th>
                <th>Total</th>
                <th>Status</th>
                <th>Placed</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleOrders.length === 0 ? (
                <tr>
                  <td className="empty-state" colSpan={8}>
                    No orders match the current filter.
                  </td>
                </tr>
              ) : (
                visibleOrders.map((order) => {
                  const totalQty = (order.items || []).reduce(
                    (sum, i) => sum + (Number(i.quantity) || 0),
                    0
                  );

                  return (
                    <tr key={order.id}>
                      <td className="mono text-gold">#{order.id}</td>
                      <td>
                        <div>{order.fullName}</div>
                        <div className="text-muted mono">{order.phone}</div>
                      </td>
                      <td>
                        <div>{order.city}</div>
                        <div className="text-muted">{order.address}</div>
                      </td>
                      <td className="mono">
                        {totalQty} copy / {order.items?.length || 0} title(s)
                      </td>
                      <td className="mono text-gold">{formatMoney(order.total)}</td>
                      <td>
                        <StatusPill status={order.status} />
                      </td>
                      <td className="mono text-muted">{formatDateTime(order.placedAt)}</td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            onClick={() => openOrderDrawer(order.id)}
                          >
                            Details
                          </button>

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
                                void runBusy(`deliver-${order.id}`, () =>
                                  deliverOrder(order.id)
                                )
                              }
                            >
                              Deliver
                            </button>
                          )}

                          {(order.status === "Placed" || order.status === "InTransit") && (
                            <button
                              type="button"
                              className="btn btn-danger btn-xs"
                              onClick={() => promptCancelOrder(order)}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
