import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { formatMoney, isSafeHttpUrl } from "../utils/format";

export function CartPage() {
  const { items, cartTotal, updateQty, removeFromCart } = useCart();

  useEffect(() => {
    document.title = "Your Cart — RiffRecords";
  }, []);

  return (
    <main className="section">
      <div className="container">
        <div className="section-head">
          <h2>Your Cart</h2>
        </div>

        {items.length === 0 ? (
          <div className="empty-state">
            <h2>Your crate is empty.</h2>
            <p>
              Go dig through the{" "}
              <Link to="/shop" style={{ color: "var(--color-accent)" }}>
                shop
              </Link>
              .
            </p>
          </div>
        ) : (
          <>
            <div>
              <table className="cart-table">
                <thead>
                  <tr>
                    <th>Album</th>
                    <th>Price</th>
                    <th>Qty</th>
                    <th>Subtotal</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.productId}>
                      <td>
                        <div className="cart-item-info">
                          {isSafeHttpUrl(item.image) && (
                            <img src={item.image} alt={item.albumTitle} />
                          )}
                          <span>{item.albumTitle}</span>
                        </div>
                      </td>
                      <td>{formatMoney(item.price)}</td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          className="qty-input"
                          aria-label={`Quantity for ${item.albumTitle}`}
                          value={item.qty}
                          onChange={(e) =>
                            updateQty(item.productId, Number.parseInt(e.target.value, 10) || 1)
                          }
                        />
                      </td>
                      <td>{formatMoney(item.price * item.qty)}</td>
                      <td>
                        <button
                          type="button"
                          className="remove-item"
                          onClick={() => removeFromCart(item.productId)}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="cart-summary">
              <div className="row">
                <span>Subtotal</span>
                <span>{formatMoney(cartTotal)}</span>
              </div>
              <div className="row">
                <span>Shipping</span>
                <span>Free</span>
              </div>
              <div className="row total">
                <span>Total</span>
                <span>{formatMoney(cartTotal)}</span>
              </div>
              <Link
                to="/checkout"
                className="btn btn-primary btn-block"
                style={{ marginTop: 16 }}
              >
                Proceed to Checkout
              </Link>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
