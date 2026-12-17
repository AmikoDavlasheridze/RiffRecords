import { LOW_STOCK_THRESHOLD } from "../types/models";

export function formatMoney(value: number | string | null | undefined): string {
  const num = Number(value);
  return Number.isFinite(num) ? `$${num.toFixed(2)}` : "$0.00";
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDuration(seconds: number | string | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds === "") return "—";
  const total = Number(seconds);
  if (!Number.isFinite(total) || total <= 0) return "—";
  const mins = Math.floor(total / 60);
  const secs = Math.floor(total % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

// Accepts blank -> null, "4:59" -> 299, or "299" -> 299. Returns NaN on invalid input.
export function parseDurationInput(raw: string): number | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;

  if (trimmed.includes(":")) {
    const parts = trimmed.split(":");
    if (parts.length !== 2) return Number.NaN;
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (
      !Number.isInteger(mins) ||
      !Number.isInteger(secs) ||
      mins < 0 ||
      secs < 0 ||
      secs >= 60
    ) {
      return Number.NaN;
    }
    const total = mins * 60 + secs;
    return total > 0 ? total : Number.NaN;
  }

  const total = Number(trimmed);
  return Number.isInteger(total) && total > 0 ? total : Number.NaN;
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function initials(text: string | null | undefined): string {
  return (
    (text || "RR")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || "")
      .join("") || "RR"
  );
}

export function getStatusPillInfo(status: string): { className: string; label: string } {
  const normalized = String(status || "").toLowerCase();
  const map: Record<string, { className: string; label: string }> = {
    placed: { className: "pill-placed", label: "Placed" },
    intransit: { className: "pill-intransit", label: "In Transit" },
    delivered: { className: "pill-delivered", label: "Delivered" },
    cancelled: { className: "pill-cancelled", label: "Cancelled" },
  };
  return map[normalized] || { className: "pill-placed", label: status || "Unknown" };
}

export function getStockPillInfo(stock: number): { className: string; label: string } {
  const qty = Number(stock) || 0;
  if (qty <= 0) return { className: "pill-stock-out", label: "Out (0)" };
  if (qty <= LOW_STOCK_THRESHOLD) {
    return { className: "pill-stock-low", label: `Low (${qty})` };
  }
  return { className: "pill-stock-ok", label: `${qty} in stock` };
}
