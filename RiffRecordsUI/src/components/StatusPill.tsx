import { getStatusInfo } from "../utils/format";

export function StatusPill({ status }: { status: string }) {
  const { className, label } = getStatusInfo(status);
  return <span className={`status-pill ${className}`}>{label}</span>;
}
