import { useToast } from "../context/ToastContext";

export function ToastStack() {
  const { toasts } = useToast();

  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="true">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast is-${toast.type}`}>
          <div className="toast-title">{toast.message}</div>
          {toast.meta && <div className="toast-meta">{toast.meta}</div>}
        </div>
      ))}
    </div>
  );
}
