import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { ApiError } from "../api/client";

export type ToastType = "info" | "success" | "error";

export interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
  meta?: string;
}

interface ToastContextValue {
  toasts: ToastItem[];
  showToast: (message: string, type?: ToastType, meta?: string) => void;
  showErrorToast: (err: unknown) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, type: ToastType = "info", meta = "") => {
    const id = nextId++;
    setToasts((prev) => [...prev, { id, message, type, meta: meta || undefined }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, type === "error" ? 6000 : 3500);
  }, []);

  const showErrorToast = useCallback(
    (err: unknown) => {
      const apiErr = err instanceof ApiError ? err : null;
      const metaParts: string[] = [];
      if (apiErr?.code) metaParts.push(apiErr.code);
      if (apiErr?.traceId) metaParts.push(`trace: ${apiErr.traceId}`);
      const message = err instanceof Error ? err.message : "Operation failed.";
      showToast(message || "Operation failed.", "error", metaParts.join(" · "));
    },
    [showToast]
  );

  return (
    <ToastContext.Provider value={{ toasts, showToast, showErrorToast }}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
