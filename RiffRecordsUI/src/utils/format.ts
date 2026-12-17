export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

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

// Seconds -> "m:ss". Albums never pass an hour, so minutes can go above 59 ("74:12").
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function getStatusInfo(status: string): { className: string; label: string } {
  const normalized = String(status || "").toLowerCase();
  const map: Record<string, { className: string; label: string }> = {
    placed: { className: "status-placed", label: "Placed" },
    intransit: { className: "status-intransit", label: "In Transit" },
    delivered: { className: "status-delivered", label: "Delivered" },
    cancelled: { className: "status-cancelled", label: "Cancelled" },
  };
  return map[normalized] || { className: "status-placed", label: status || "Unknown" };
}
