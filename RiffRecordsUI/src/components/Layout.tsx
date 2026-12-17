import { Link, NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { AuthModal } from "./AuthModal";
import { ToastStack } from "./ToastStack";

export function Layout() {
  const { user, openAuthModal, logout } = useAuth();
  const { cartCount } = useCart();

  return (
    <>
      <header className="site-header">
        <nav className="nav container">
          <Link className="brand" to="/">
            <span className="disc" aria-hidden="true" />
            RIFFRECORDS
          </Link>
          <div className="nav-links">
            <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : undefined)}>
              Home
            </NavLink>
            <NavLink to="/shop" className={({ isActive }) => (isActive ? "active" : undefined)}>
              Shop
            </NavLink>
            <NavLink
              to="/cart"
              className={({ isActive }) => `cart-link${isActive ? " active" : ""}`}
            >
              Cart <span className="cart-badge">{cartCount}</span>
            </NavLink>

            <span className="nav-auth-slot">
              {!user ? (
                <button
                  type="button"
                  className="nav-auth-btn"
                  onClick={() => openAuthModal("login")}
                >
                  Sign In
                </button>
              ) : (
                <>
                  <NavLink
                    to="/orders"
                    className={({ isActive }) => (isActive ? "active" : undefined)}
                  >
                    My Orders
                  </NavLink>
                  <span className="nav-user-pill">
                    <span className="nav-user-dot" aria-hidden="true" />
                    <span>{user.username || user.email}</span>
                  </span>
                  <button type="button" className="nav-signout-btn" onClick={logout}>
                    Sign Out
                  </button>
                </>
              )}
            </span>
          </div>
        </nav>
      </header>

      <Outlet />

      <footer className="site-footer">
        RiffRecords — Heavy &amp; Alternative Vinyl Store.
      </footer>

      <AuthModal />
      <ToastStack />
    </>
  );
}
