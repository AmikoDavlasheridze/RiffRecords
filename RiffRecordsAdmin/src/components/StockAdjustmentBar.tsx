import { useRef, useState } from "react";
import { useAdmin } from "../context/AdminContext";
import { useToast } from "../context/ToastContext";

interface StockAdjustmentBarProps {
  vinyl: { vinylId: number; albumTitle: string; stock: number };
  showExtraButtons?: boolean;
}

export function StockAdjustmentBar({
  vinyl,
  showExtraButtons = false,
}: StockAdjustmentBarProps) {
  const { adjustStock } = useAdmin();
  const { showToast } = useToast();
  const [customQty, setCustomQty] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function runAdjust(quantity: number, direction: "increase" | "decrease", clear = false) {
    setBusy(true);
    try {
      const ok = await adjustStock(vinyl, quantity, direction);
      if (ok && clear) setCustomQty("");
    } finally {
      setBusy(false);
    }
  }

  function readCustomQty(): number | null {
    const qty = Number.parseInt(customQty, 10);
    if (!Number.isInteger(qty) || qty <= 0) {
      showToast("Enter a positive whole number.", "error");
      inputRef.current?.focus();
      return null;
    }
    return qty;
  }

  return (
    <div className="restock-bar">
      <button
        type="button"
        className="btn btn-danger btn-xs"
        disabled={busy || vinyl.stock < 5}
        onClick={() => void runAdjust(5, "decrease")}
      >
        -5
      </button>
      <button
        type="button"
        className="btn btn-danger btn-xs"
        disabled={busy || vinyl.stock < 1}
        onClick={() => void runAdjust(1, "decrease")}
      >
        -1
      </button>
      {showExtraButtons && (
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          disabled={busy}
          onClick={() => void runAdjust(1, "increase")}
        >
          +1
        </button>
      )}
      <button
        type="button"
        className="btn btn-ghost btn-xs"
        disabled={busy}
        onClick={() => void runAdjust(5, "increase")}
      >
        +5
      </button>
      <button
        type="button"
        className="btn btn-outline btn-xs"
        disabled={busy}
        onClick={() => void runAdjust(10, "increase")}
      >
        +10
      </button>

      <input
        ref={inputRef}
        type="number"
        min={1}
        step={1}
        placeholder="Qty"
        className="restock-input"
        aria-label={`Stock adjustment quantity for ${vinyl.albumTitle}`}
        value={customQty}
        onChange={(e) => setCustomQty(e.target.value)}
      />

      <button
        type="button"
        className="btn btn-primary btn-xs"
        disabled={busy}
        onClick={() => {
          const qty = readCustomQty();
          if (qty) void runAdjust(qty, "increase", true);
        }}
      >
        + Add
      </button>
      <button
        type="button"
        className="btn btn-danger btn-xs"
        disabled={busy || vinyl.stock < 1}
        onClick={() => {
          const qty = readCustomQty();
          if (qty) void runAdjust(qty, "decrease", true);
        }}
      >
        - Sub
      </button>
    </div>
  );
}
