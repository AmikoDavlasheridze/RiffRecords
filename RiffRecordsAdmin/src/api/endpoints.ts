export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL || "http://localhost:5298").replace(/\/+$/, "");

export const STOREFRONT_URL =
  (import.meta.env.VITE_STOREFRONT_URL || "http://localhost:5500").replace(/\/+$/, "");

/**
 * Centralized backend route prefixes matching the RiffRecords API.
 */
export const ENDPOINTS = {
  bands: "/api/bands",
  vinyls: "/api/vinyls",
  users: "/api/users",
  orders: "/api/orders",
  adminOrders: "/api/admin/orders",
} as const;
