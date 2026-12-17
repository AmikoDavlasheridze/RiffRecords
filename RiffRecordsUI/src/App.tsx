import { useEffect } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { Layout } from "./components/Layout";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
import { ToastProvider } from "./context/ToastContext";
import { BandBioPage } from "./pages/BandBioPage";
import { BandDetailsPage } from "./pages/BandDetailsPage";
import { CartPage } from "./pages/CartPage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { HomePage } from "./pages/HomePage";
import { OrdersPage } from "./pages/OrdersPage";
import { ShopPage } from "./pages/ShopPage";

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) return;
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return null;
}

function LegacyBandRedirect({ subPath = "" }: { subPath?: string }) {
  const [params] = useSearchParams();
  const id = params.get("id");
  if (!id) return <Navigate to="/shop" replace />;
  return <Navigate to={`/bands/${encodeURIComponent(id)}${subPath}`} replace />;
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <ScrollToTop />
            <Routes>
              <Route element={<Layout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/shop" element={<ShopPage />} />
                <Route path="/bands/:id" element={<BandDetailsPage />} />
                <Route path="/bands/:id/bio" element={<BandBioPage />} />
                <Route path="/cart" element={<CartPage />} />
                <Route path="/checkout" element={<CheckoutPage />} />
                <Route path="/orders" element={<OrdersPage />} />

                {/* Legacy .html routes for backwards compatibility */}
                <Route path="/index.html" element={<Navigate to="/" replace />} />
                <Route path="/shop.html" element={<Navigate to="/shop" replace />} />
                <Route path="/band-details.html" element={<LegacyBandRedirect />} />
                <Route path="/band-bio.html" element={<LegacyBandRedirect subPath="/bio" />} />
                <Route path="/cart.html" element={<Navigate to="/cart" replace />} />
                <Route path="/checkout.html" element={<Navigate to="/checkout" replace />} />
                <Route path="/orders.html" element={<Navigate to="/orders" replace />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
