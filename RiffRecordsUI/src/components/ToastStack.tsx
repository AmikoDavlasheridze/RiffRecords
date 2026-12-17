import { useToast } from "../context/ToastContext";

export function ToastStack() {
  const { toasts } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div className="store-toast-stack" aria-live="polite" aria-atomic="true">
      {toasts.map((toast) => (
        <div key={toast.id} className={`store-toast is-${toast.type}`}>
          <div className="store-toast-title">{toast.message}</div>
          {toast.meta && <div className="store-toast-meta">{toast.meta}</div>}
        </div>
      ))}
    </div>
  );
}
