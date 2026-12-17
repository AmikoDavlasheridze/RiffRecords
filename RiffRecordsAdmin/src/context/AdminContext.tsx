import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ApiError,
  adminApi,
  clearAdminSession,
  loginAdmin,
  setUnauthorizedHandler,
  verifyAdminSession,
} from "../api/client";
import type {
  AdminUser,
  BandDetails,
  BandSummary,
  Order,
  VinylDetails,
  VinylSummary,
} from "../types/models";
import { useToast } from "./ToastContext";

export interface ConfirmConfig {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

export interface BandModalState {
  open: boolean;
  band: BandDetails | null;
}

export interface VinylModalState {
  open: boolean;
  vinyl: VinylDetails | null;
  presetBandId: number | null;
}

export interface TopbarMeta {
  title: string;
  subtitle: string;
}

interface AdminContextValue {
  user: AdminUser | null;
  authChecked: boolean;
  loginAlert: string;
  setLoginAlert: (msg: string) => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;

  allOrders: Order[];
  bands: BandSummary[];
  vinyls: VinylSummary[];
  syncing: boolean;
  dataVersion: number;
  refreshAllData: (silent?: boolean) => Promise<void>;

  topbarMeta: TopbarMeta;
  setTopbarMeta: (meta: TopbarMeta) => void;

  // Drawer & Modals
  drawerOrderId: number | null;
  activeDrawerOrder: Order | null;
  openOrderDrawer: (orderId: number) => void;
  closeOrderDrawer: () => void;

  bandModal: BandModalState;
  openCreateBandModal: () => void;
  openEditBandModal: (bandId: number) => Promise<void>;
  closeBandModal: () => void;

  vinylModal: VinylModalState;
  openCreateVinylModal: (presetBandId?: number | null) => void;
  openEditVinylModal: (vinylId: number) => Promise<void>;
  openEditVinylModalWithDetails: (details: VinylDetails) => void;
  closeVinylModal: () => void;

  confirmModal: ConfirmConfig | null;
  openConfirmModal: (config: ConfirmConfig) => void;
  closeConfirmModal: () => void;
  closeAllOverlays: () => void;

  // Shared domain mutations
  shipOrder: (orderId: number) => Promise<void>;
  deliverOrder: (orderId: number) => Promise<void>;
  promptCancelOrder: (order: Order) => void;
  promptDeleteBand: (band: BandSummary, onAfterDelete?: () => void) => void;
  promptDeleteVinyl: (
    vinyl: Pick<VinylSummary, "vinylId" | "albumTitle">,
    onAfterDelete?: () => void
  ) => void;
  adjustStock: (
    vinyl: Pick<VinylSummary, "vinylId" | "albumTitle">,
    quantity: number,
    direction: "increase" | "decrease"
  ) => Promise<boolean>;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: ReactNode }) {
  const { showToast, showErrorToast } = useToast();

  const [user, setUser] = useState<AdminUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loginAlert, setLoginAlert] = useState("");

  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [bands, setBands] = useState<BandSummary[]>([]);
  const [vinyls, setVinyls] = useState<VinylSummary[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);

  const [topbarMeta, setTopbarMeta] = useState<TopbarMeta>({
    title: "Overview",
    subtitle: "Live orders, revenue, and stock alerts",
  });

  const [drawerOrderId, setDrawerOrderId] = useState<number | null>(null);
  const [bandModal, setBandModal] = useState<BandModalState>({ open: false, band: null });
  const [vinylModal, setVinylModal] = useState<VinylModalState>({
    open: false,
    vinyl: null,
    presetBandId: null,
  });
  const [confirmModal, setConfirmModal] = useState<ConfirmConfig | null>(null);

  const bandsRef = useRef(bands);
  bandsRef.current = bands;

  const closeAllOverlays = useCallback(() => {
    setDrawerOrderId(null);
    setBandModal({ open: false, band: null });
    setVinylModal({ open: false, vinyl: null, presetBandId: null });
    setConfirmModal(null);
  }, []);

  const refreshAllData = useCallback(
    async (silent = false) => {
      setSyncing(true);
      try {
        const [ordersData, bandsData, vinylsData] = await Promise.all([
          adminApi.getAdminOrders(""),
          adminApi.getBands(),
          adminApi.getVinyls(),
        ]);
        const nextOrders = Array.isArray(ordersData) ? ordersData : [];
        setAllOrders(nextOrders);
        setBands(Array.isArray(bandsData) ? bandsData : []);
        setVinyls(Array.isArray(vinylsData) ? vinylsData : []);
        setDataVersion((v) => v + 1);
      } catch (err) {
        if (!silent && !(err instanceof ApiError && err.status === 401)) {
          showErrorToast(err);
        }
      } finally {
        setSyncing(false);
      }
    },
    [showErrorToast]
  );

  // Wire global 401 handler
  useEffect(() => {
    setUnauthorizedHandler((msg) => {
      setUser(null);
      closeAllOverlays();
      setLoginAlert(msg);
    });
    return () => setUnauthorizedHandler(null);
  }, [closeAllOverlays]);

  // Verify existing admin session on boot
  useEffect(() => {
    let active = true;
    verifyAdminSession()
      .then(async (existingAdmin) => {
        if (!active) return;
        if (existingAdmin) {
          setUser(existingAdmin);
          setLoginAlert("");
          await refreshAllData();
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoginAlert(err instanceof Error ? err.message : "Unable to reach API.");
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });

    return () => {
      active = false;
    };
  }, [refreshAllData]);

  // Close drawer if the order disappears after refresh
  const activeDrawerOrder =
    drawerOrderId !== null ? allOrders.find((o) => o.id === drawerOrderId) ?? null : null;

  useEffect(() => {
    if (drawerOrderId !== null && !activeDrawerOrder) {
      setDrawerOrderId(null);
    }
  }, [drawerOrderId, activeDrawerOrder]);

  const login = useCallback(
    async (email: string, password: string) => {
      const authenticated = await loginAdmin(email, password);
      setUser(authenticated);
      setLoginAlert("");
      await refreshAllData();
      showToast(`Signed in as ${authenticated.username}.`, "success");
    },
    [refreshAllData, showToast]
  );

  const logout = useCallback(() => {
    clearAdminSession();
    closeAllOverlays();
    setUser(null);
    setLoginAlert("");
    showToast("Signed out.", "info");
  }, [closeAllOverlays, showToast]);

  const openOrderDrawer = useCallback((orderId: number) => {
    setDrawerOrderId(orderId);
  }, []);

  const closeOrderDrawer = useCallback(() => {
    setDrawerOrderId(null);
  }, []);

  const openCreateBandModal = useCallback(() => {
    setBandModal({ open: true, band: null });
  }, []);

  const openEditBandModal = useCallback(
    async (bandId: number) => {
      try {
        const details = await adminApi.getBandDetails(bandId);
        if (!details) {
          showToast("Band not found.", "error");
          return;
        }
        setBandModal({ open: true, band: details });
      } catch (err) {
        showErrorToast(err);
      }
    },
    [showErrorToast, showToast]
  );

  const closeBandModal = useCallback(() => {
    setBandModal({ open: false, band: null });
  }, []);

  const openCreateVinylModal = useCallback(
    (presetBandId: number | null = null) => {
      if (bandsRef.current.length === 0) {
        showToast("Create a band first before adding a vinyl.", "error");
        return;
      }
      setVinylModal({ open: true, vinyl: null, presetBandId });
    },
    [showToast]
  );

  const openEditVinylModal = useCallback(
    async (vinylId: number) => {
      try {
        const details = await adminApi.getVinylDetails(vinylId);
        if (!details) {
          showToast("Vinyl not found.", "error");
          return;
        }
        setVinylModal({ open: true, vinyl: details, presetBandId: null });
      } catch (err) {
        showErrorToast(err);
      }
    },
    [showErrorToast, showToast]
  );

  const openEditVinylModalWithDetails = useCallback((details: VinylDetails) => {
    setVinylModal({ open: true, vinyl: details, presetBandId: null });
  }, []);

  const closeVinylModal = useCallback(() => {
    setVinylModal({ open: false, vinyl: null, presetBandId: null });
  }, []);

  const openConfirmModal = useCallback((config: ConfirmConfig) => {
    setConfirmModal(config);
  }, []);

  const closeConfirmModal = useCallback(() => {
    setConfirmModal(null);
  }, []);

  // Shared domain mutations
  const shipOrder = useCallback(
    async (orderId: number) => {
      try {
        await adminApi.shipOrder(orderId);
        showToast(`Order #${orderId} marked In Transit.`, "success");
        await refreshAllData(true);
      } catch (err) {
        showErrorToast(err);
      }
    },
    [refreshAllData, showErrorToast, showToast]
  );

  const deliverOrder = useCallback(
    async (orderId: number) => {
      try {
        await adminApi.deliverOrder(orderId);
        showToast(`Order #${orderId} marked Delivered.`, "success");
        await refreshAllData(true);
      } catch (err) {
        showErrorToast(err);
      }
    },
    [refreshAllData, showErrorToast, showToast]
  );

  const promptCancelOrder = useCallback(
    (order: Order) => {
      openConfirmModal({
        title: `Cancel Order #${order.id}?`,
        message: `This will mark Order #${order.id} (${order.status}) as Cancelled and restore stock for all ${
          order.items?.length || 0
        } album line(s).`,
        confirmLabel: "Cancel Order",
        onConfirm: async () => {
          await adminApi.cancelOrder(order.id);
          showToast(`Order #${order.id} cancelled and stock restored.`, "success");
          await refreshAllData(true);
        },
      });
    },
    [openConfirmModal, refreshAllData, showToast]
  );

  const promptDeleteBand = useCallback(
    (band: BandSummary, onAfterDelete?: () => void) => {
      openConfirmModal({
        title: `Delete ${band.bandName}?`,
        message: `Are you sure you want to delete "${band.bandName}" from the catalog? Bands whose vinyls appear on existing orders cannot be removed.`,
        confirmLabel: "Delete Band",
        onConfirm: async () => {
          await adminApi.deleteBand(band.bandId);
          showToast(`Deleted "${band.bandName}".`, "success");
          onAfterDelete?.();
          await refreshAllData(true);
        },
      });
    },
    [openConfirmModal, refreshAllData, showToast]
  );

  const promptDeleteVinyl = useCallback(
    (vinyl: Pick<VinylSummary, "vinylId" | "albumTitle">, onAfterDelete?: () => void) => {
      openConfirmModal({
        title: `Delete "${vinyl.albumTitle}"?`,
        message: `This removes "${vinyl.albumTitle}" and its tracklist permanently. Vinyls that appear on existing orders cannot be deleted.`,
        confirmLabel: "Delete Vinyl",
        onConfirm: async () => {
          await adminApi.deleteVinyl(vinyl.vinylId);
          showToast(`Deleted "${vinyl.albumTitle}".`, "success");
          onAfterDelete?.();
          await refreshAllData(true);
        },
      });
    },
    [openConfirmModal, refreshAllData, showToast]
  );

  const adjustStock = useCallback(
    async (
      vinyl: Pick<VinylSummary, "vinylId" | "albumTitle">,
      quantity: number,
      direction: "increase" | "decrease"
    ): Promise<boolean> => {
      try {
        if (direction === "decrease") {
          await adminApi.decreaseVinylStock(vinyl.vinylId, quantity);
          showToast(`Decreased "${vinyl.albumTitle}" stock by -${quantity}.`, "success");
        } else {
          await adminApi.increaseVinylStock(vinyl.vinylId, quantity);
          showToast(`Restocked "${vinyl.albumTitle}" (+${quantity}).`, "success");
        }
        await refreshAllData(true);
        return true;
      } catch (err) {
        showErrorToast(err);
        return false;
      }
    },
    [refreshAllData, showErrorToast, showToast]
  );

  return (
    <AdminContext.Provider
      value={{
        user,
        authChecked,
        loginAlert,
        setLoginAlert,
        login,
        logout,
        allOrders,
        bands,
        vinyls,
        syncing,
        dataVersion,
        refreshAllData,
        topbarMeta,
        setTopbarMeta,
        drawerOrderId,
        activeDrawerOrder,
        openOrderDrawer,
        closeOrderDrawer,
        bandModal,
        openCreateBandModal,
        openEditBandModal,
        closeBandModal,
        vinylModal,
        openCreateVinylModal,
        openEditVinylModal,
        openEditVinylModalWithDetails,
        closeVinylModal,
        confirmModal,
        openConfirmModal,
        closeConfirmModal,
        closeAllOverlays,
        shipOrder,
        deliverOrder,
        promptCancelOrder,
        promptDeleteBand,
        promptDeleteVinyl,
        adjustStock,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin must be used within AdminProvider");
  return ctx;
}
