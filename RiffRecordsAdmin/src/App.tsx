import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AdminLayout } from "./components/AdminLayout";
import { LoginScreen } from "./components/LoginScreen";
import { ToastStack } from "./components/ToastStack";
import { AdminProvider, useAdmin } from "./context/AdminContext";
import { ToastProvider } from "./context/ToastContext";
import { BandDetailPage } from "./pages/BandDetailPage";
import { BandsPage } from "./pages/BandsPage";
import { OrdersPage } from "./pages/OrdersPage";
import { OverviewPage } from "./pages/OverviewPage";
import { VinylDetailPage } from "./pages/VinylDetailPage";
import { VinylsPage } from "./pages/VinylsPage";

function AdminAppContent() {
  const { user, authChecked } = useAdmin();

  if (!authChecked) {
    return null;
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/orders" element={<OrdersPage />} />
        <Route path="/bands" element={<BandsPage />} />
        <Route path="/bands/:bandId" element={<BandDetailPage />} />
        <Route path="/vinyls" element={<VinylsPage />} />
        <Route path="/vinyls/:vinylId" element={<VinylDetailPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AdminProvider>
          <AdminAppContent />
          <ToastStack />
        </AdminProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
