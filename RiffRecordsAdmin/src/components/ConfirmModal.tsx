import { useEffect, useRef, useState } from "react";
import { useAdmin } from "../context/AdminContext";
import { useToast } from "../context/ToastContext";

export function ConfirmModal() {
  const { confirmModal, closeConfirmModal } = useAdmin();
  const { showErrorToast } = useToast();
  const [busy, setBusy] = useState(false);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!confirmModal) return;
    const timer = window.setTimeout(() => confirmBtnRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [confirmModal]);

  if (!confirmModal) return null;

  async function handleConfirm() {
    if (!confirmModal) return;
    setBusy(true);
    try {
      await confirmModal.onConfirm();
      closeConfirmModal();
    } catch (err) {
      showErrorToast(err);
      closeConfirmModal();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-wrap"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirmModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) closeConfirmModal();
      }}
    >
      <div className="modal-card">
        <div className="modal-head">
          <h2 id="confirmModalTitle">{confirmModal.title}</h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={busy}
            onClick={closeConfirmModal}
          >
            Close
          </button>
        </div>
        <div className="modal-body">
          <p style={{ color: "var(--color-muted)" }}>{confirmModal.message}</p>
        </div>
        <div className="modal-foot">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={busy}
            onClick={closeConfirmModal}
          >
            Cancel
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            className="btn btn-danger-solid btn-sm"
            disabled={busy}
            onClick={() => void handleConfirm()}
          >
            {confirmModal.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
