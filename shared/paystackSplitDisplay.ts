export function getPaystackMainAccountShare(type: string, shares: Array<number | null>): string {
  const normalizedType = type.toLowerCase();
  if (normalizedType === "flat") return "Transaction remainder";
  if (normalizedType !== "percentage" || shares.some((share) => share === null)) return "Unavailable";

  const remaining = Number((100 - shares.reduce<number>((total, share) => total + (share ?? 0), 0)).toFixed(2));
  return remaining < 0 ? "Invalid split" : `${remaining.toLocaleString("en-GH", { maximumFractionDigits: 2 })}%`;
}

export function formatPaystackSplitShare(type: string, share: number | null, currency: string): string {
  if (share === null) return "Share unavailable";
  if (type.toLowerCase() !== "flat") {
    return `${share.toLocaleString("en-GH", { maximumFractionDigits: 2 })}%`;
  }

  return new Intl.NumberFormat("en-GH", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(share / 100);
}
