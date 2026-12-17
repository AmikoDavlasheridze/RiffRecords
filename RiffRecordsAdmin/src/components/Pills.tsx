import { getStatusPillInfo, getStockPillInfo } from "../utils/format";

export function StatusPill({ status }: { status: string }) {
  const { className, label } = getStatusPillInfo(status);
  return <span className={`pill ${className}`}>{label}</span>;
}

export function StockPill({ stock }: { stock: number }) {
  const { className, label } = getStockPillInfo(stock);
  return <span className={`pill ${className}`}>{label}</span>;
}
