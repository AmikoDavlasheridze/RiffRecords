import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { StoreApiError, storeApi } from "../api/client";
import { StatusPill } from "../components/StatusPill";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import type { Order } from "../types/models";
import { formatDateTime, formatMoney } from "../utils/format";

type FieldName = "fullName" | "city" | "phone" | "address";

interface CheckoutFormValues {
  fullName: string;
  city: string;
  phone: string;
  address: string;
}

interface CheckoutAlert {
  message: string;
  type: "error" | "warning" | "info";
  meta?: string;
  showCartLink?: boolean;
}

const validators: Record<FieldName, (value: string) => string> = {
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

export function CheckoutPage() {
  const { user, isAuthenticated, openAuthModal, handleUnauthorized } = useAuth();
  const { items, cartTotal, clearCart } = useCart();
  const { showToast } = useToast();

  const [values, setValues] = useState<CheckoutFormValues>({
    fullName: "",
    city: "",
    phone: "",
    address: "",
  });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [alert, setAlert] = useState<CheckoutAlert | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const alertRef = useRef<HTMLDivElement>(null);
  const fieldRefs = {
    fullName: useRef<HTMLInputElement>(null),
    city: useRef<HTMLInputElement>(null),
    phone: useRef<HTMLInputElement>(null),
    address: useRef<HTMLTextAreaElement>(null),
  };

  useEffect(() => {
    document.title = "Checkout — RiffRecords";
  }, []);

  useEffect(() => {
    if (alert) {
      alertRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [alert]);

  function validateField(name: FieldName, value: string): string {
    const message = validators[name](value);
    setFieldErrors((prev) => ({ ...prev, [name]: message || undefined }));
    return message;
  }

  function handleChange(name: FieldName, nextValue: string) {
    setValues((prev) => ({ ...prev, [name]: nextValue }));
    if (fieldErrors[name]) {
      validateField(name, nextValue);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setAlert(null);

    if (items.length === 0) {
      setAlert({
        message: "Your cart is empty. Add at least one vinyl before checking out.",
        type: "warning",
        showCartLink: true,
      });
      return;
    }

    if (!isAuthenticated) {
      openAuthModal("login", { reason: "Sign in to place your order." });
      return;
    }

    const orderOfFields: FieldName[] = ["fullName", "city", "phone", "address"];
    let firstInvalid: FieldName | null = null;
    const nextErrors: Partial<Record<FieldName, string>> = {};

    for (const field of orderOfFields) {
      const msg = validators[field](values[field]);
      if (msg) {
        nextErrors[field] = msg;
        if (!firstInvalid) firstInvalid = field;
      }
    }

    setFieldErrors(nextErrors);
    if (firstInvalid) {
      fieldRefs[firstInvalid].current?.focus();
      return;
    }

    const orderItems = items
      .map((item) => ({
        vinylId: Number.parseInt(item.productId, 10),
        quantity: Number.parseInt(String(item.qty), 10),
      }))
      .filter(
        (item) => Number.isInteger(item.vinylId) && item.vinylId > 0 && item.quantity > 0
      );

    if (orderItems.length === 0) {
      setAlert({
        message: "Your cart contains invalid items. Please review your cart.",
        type: "error",
        showCartLink: true,
      });
      return;
    }

    setSubmitting(true);
    try {
      const order = await storeApi.placeOrder(
        {
          fullName: values.fullName.trim(),
          address: values.address.trim(),
          city: values.city.trim(),
          phone: values.phone.trim(),
          items: orderItems,
        },
        handleUnauthorized
      );
      clearCart();
      setAlert(null);
      setConfirmedOrder(order);
      showToast(`Order #${order.id} placed!`, "success");
    } catch (err) {
      if (err instanceof StoreApiError && err.status === 401) {
        openAuthModal("login", {
          reason: "Your session expired. Sign in again to complete your order.",
        });
        return;
      }

      const apiErr = err instanceof StoreApiError ? err : null;
      const metaParts: string[] = [];
      if (apiErr?.code) metaParts.push(apiErr.code);
      if (apiErr?.traceId) metaParts.push(`trace: ${apiErr.traceId}`);

      const isConflictOrMissing =
        apiErr?.status === 409 ||
        apiErr?.status === 404 ||
        apiErr?.code === "concurrency_conflict" ||
        apiErr?.code === "conflict";

      setAlert({
        message: err instanceof Error ? err.message : "We couldn't place your order right now.",
        type: "error",
        meta: metaParts.join(" · ") || undefined,
        showCartLink: isConflictOrMissing,
      });
    } finally {
      setSubmitting(false);
    }
  }

  const showAuthGate = !confirmedOrder && items.length > 0 && !user;
  const showForm = !confirmedOrder && (items.length === 0 || Boolean(user));

  return (
    <main className="section">
      <div className="container">
        <div className="section-head">
          <h2>Checkout</h2>
        </div>

        <div ref={alertRef} aria-live="polite">
          {alert && (
            <div className={`store-alert is-${alert.type}`} role="alert">
              <div>{alert.message}</div>
              {alert.meta && <div className="store-alert-meta">{alert.meta}</div>}
              {alert.showCartLink && (
                <div className="store-alert-actions">
                  <Link to="/cart" className="btn btn-outline btn-sm">
                    Return to Cart →
                  </Link>
                  <Link to="/shop" className="btn btn-primary btn-sm">
                    Browse Shop
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="checkout-layout">
          {confirmedOrder ? (
            <section className="confirmation-card">
              <div className="confirmation-head">
                <div>
                  <h3>Order #{confirmedOrder.id} Confirmed</h3>
                  <p
                    className="mono"
                    style={{
                      color: "var(--color-muted)",
                      fontSize: "0.8rem",
                      marginTop: 4,
                    }}
                  >
                    Placed on {formatDateTime(confirmedOrder.placedAt)} · Pay on Delivery
                  </p>
                </div>
                <StatusPill status={confirmedOrder.status} />
              </div>

              <dl className="confirmation-meta">
                <div>
                  <dt>Recipient</dt>
                  <dd>{confirmedOrder.fullName}</dd>
                </div>
                <div>
                  <dt>City</dt>
                  <dd>{confirmedOrder.city}</dd>
                </div>
                <div>
                  <dt>Shipping Address</dt>
                  <dd>{confirmedOrder.address}</dd>
                </div>
                <div>
                  <dt>Phone</dt>
                  <dd>{confirmedOrder.phone}</dd>
                </div>
              </dl>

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
                  {(confirmedOrder.items || []).map((item) => (
                    <tr key={`${item.vinylId}-${item.albumTitle}`}>
                      <td>{item.albumTitle}</td>
                      <td className="mono">×{item.quantity}</td>
                      <td className="mono">{formatMoney(item.unitPrice)}</td>
                      <td className="mono" style={{ color: "var(--color-accent)" }}>
                        {formatMoney(item.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div
                className="mini-line"
                style={{
                  borderBottom: "none",
                  borderTop: "1px solid var(--color-line)",
                  paddingTop: 14,
                  fontSize: "1.05rem",
                }}
              >
                <strong>Total Due on Delivery</strong>
                <strong style={{ color: "var(--color-accent)" }}>
                  {formatMoney(confirmedOrder.total)}
                </strong>
              </div>

              <div className="confirmation-actions">
                <Link to="/orders" className="btn btn-primary">
                  View My Orders →
                </Link>
                <Link to="/shop" className="btn btn-outline">
                  Keep Digging in Shop
                </Link>
              </div>
            </section>
          ) : (
            <>
              <div>
                {showAuthGate && (
                  <div className="checkout-gate-card">
                    <h3>Sign In to Complete Your Order</h3>
                    <p>
                      Create an account or sign in so we can link this order to you, reserve
                      vinyl stock, and let you track or cancel deliveries from My Orders.
                    </p>
                    <div className="confirmation-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() =>
                          openAuthModal("login", {
                            reason: "Sign in to link this order to your account.",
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
                            reason:
                              "Create a RiffRecords account to check out and track your orders.",
                          })
                        }
                      >
                        Create Account
                      </button>
                    </div>
                  </div>
                )}

                {items.length > 0 && user && (
                  <div className="checkout-account-bar">
                    <span>
                      Ordering as <strong>{user.username || user.email}</strong>
                    </span>
                    <span
                      className="mono"
                      style={{ color: "var(--color-muted)", fontSize: "0.78rem" }}
                    >
                      {user.email || ""}
                    </span>
                  </div>
                )}

                {showForm && (
                  <form onSubmit={handleSubmit} noValidate>
                    <div className="form-group">
                      <label htmlFor="fullName">Full Name</label>
                      <input
                        ref={fieldRefs.fullName}
                        type="text"
                        id="fullName"
                        name="fullName"
                        maxLength={100}
                        autoComplete="name"
                        placeholder="e.g. Andria Kapanadze"
                        className={fieldErrors.fullName ? "input-error" : undefined}
                        aria-invalid={fieldErrors.fullName ? true : undefined}
                        value={values.fullName}
                        onChange={(e) => handleChange("fullName", e.target.value)}
                        onBlur={(e) => validateField("fullName", e.target.value)}
                        required
                      />
                      {fieldErrors.fullName && (
                        <span className="field-error">{fieldErrors.fullName}</span>
                      )}
                    </div>

                    <div className="checkout-form-row">
                      <div className="form-group">
                        <label htmlFor="city">City</label>
                        <input
                          ref={fieldRefs.city}
                          type="text"
                          id="city"
                          name="city"
                          maxLength={100}
                          autoComplete="address-level2"
                          placeholder="e.g. Tbilisi"
                          className={fieldErrors.city ? "input-error" : undefined}
                          aria-invalid={fieldErrors.city ? true : undefined}
                          value={values.city}
                          onChange={(e) => handleChange("city", e.target.value)}
                          onBlur={(e) => validateField("city", e.target.value)}
                          required
                        />
                        {fieldErrors.city && (
                          <span className="field-error">{fieldErrors.city}</span>
                        )}
                      </div>

                      <div className="form-group">
                        <label htmlFor="phone">Phone Number</label>
                        <input
                          ref={fieldRefs.phone}
                          type="tel"
                          id="phone"
                          name="phone"
                          maxLength={25}
                          autoComplete="tel"
                          placeholder="+995 5XX XX XX XX"
                          className={fieldErrors.phone ? "input-error" : undefined}
                          aria-invalid={fieldErrors.phone ? true : undefined}
                          value={values.phone}
                          onChange={(e) => handleChange("phone", e.target.value)}
                          onBlur={(e) => validateField("phone", e.target.value)}
                          required
                        />
                        {fieldErrors.phone && (
                          <span className="field-error">{fieldErrors.phone}</span>
                        )}
                      </div>
                    </div>

                    <div className="form-group">
                      <label htmlFor="address">Shipping Address</label>
                      <textarea
                        ref={fieldRefs.address}
                        id="address"
                        name="address"
                        rows={3}
                        maxLength={200}
                        autoComplete="street-address"
                        placeholder="Street, building, apartment, postal code"
                        className={fieldErrors.address ? "input-error" : undefined}
                        aria-invalid={fieldErrors.address ? true : undefined}
                        value={values.address}
                        onChange={(e) => handleChange("address", e.target.value)}
                        onBlur={(e) => validateField("address", e.target.value)}
                        required
                      />
                      {fieldErrors.address && (
                        <span className="field-error">{fieldErrors.address}</span>
                      )}
                    </div>

                    <div className="payment-box">
                      <div>
                        <div className="payment-box-title">
                          Payment Method: Pay on Delivery
                        </div>
                        <p>
                          Pay with cash or card when your records arrive. Free standard shipping
                          on all orders.
                        </p>
                      </div>
                      <span className="status-pill status-placed">Free Shipping</span>
                    </div>

                    <button
                      type="submit"
                      className="btn btn-primary btn-block"
                      disabled={items.length === 0 || submitting}
                    >
                      {submitting ? "Placing Order…" : "Place Order"}
                    </button>
                  </form>
                )}
              </div>

              <aside className="order-summary-box">
                <h3>Order Summary</h3>
                <div>
                  {items.length === 0 ? (
                    <p style={{ color: "var(--color-muted)", marginBottom: 10 }}>
                      Your cart is empty.{" "}
                      <Link to="/shop" style={{ color: "var(--color-accent)" }}>
                        Browse the shop →
                      </Link>
                    </p>
                  ) : (
                    items.map((item) => (
                      <div key={item.productId} className="mini-line">
                        <span>
                          {item.albumTitle} × {item.qty}
                        </span>
                        <span>{formatMoney(item.price * item.qty)}</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="mini-line">
                  <span>Shipping</span>
                  <span>Free</span>
                </div>
                <div
                  className="mini-line"
                  style={{
                    borderBottom: "none",
                    marginTop: 10,
                    fontSize: "1rem",
                    color: "var(--color-text)",
                  }}
                >
                  <strong>Estimated Total</strong>
                  <strong>{formatMoney(cartTotal)}</strong>
                </div>
                <p className="summary-note">
                  Final pricing and live stock are verified on the server when you place your
                  order.
                </p>
              </aside>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
