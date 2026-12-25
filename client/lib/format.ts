// Lightweight relative time formatter (avoids extra deps).
export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime()
  const now = Date.now()
  const diff = Math.max(0, now - then)
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return "just now"
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  const months = Math.floor(days / 30)
  return `${months}mo ago`
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

export function formatCurrency(subunits: number, currency: string = "INR"): string {
  if (subunits === 0) return "Free";
  const value = subunits / 100;
  const code = (currency || "").toUpperCase();
  // USD, CAD and GBP use one explicit symbol each ("$", "C$", "£") so a
  // Canadian price can never be mistaken for a US one.
  const symbol = code === "USD" ? "$" : code === "CAD" ? "C$" : code === "GBP" ? "£" : null;
  if (symbol) {
    const digits = Number.isInteger(value) ? 0 : 2;
    return `${symbol}${value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}
