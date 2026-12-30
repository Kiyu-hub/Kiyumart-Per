export type SellerPayoutType = "mobile_money" | "bank_account";

export function normalizeSellerPayoutType(value: unknown): SellerPayoutType | null {
  const normalized = String(value || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (normalized.includes("mobile") || normalized.includes("momo")) return "mobile_money";
  if (normalized.includes("bank")) return "bank_account";
  return null;
}

export function calculateSellerPayoutTransferAmounts(
  amount: unknown,
  payoutType: SellerPayoutType,
  configuredFee?: unknown,
) {
  const share = Number(amount);
  if (!Number.isFinite(share) || share <= 0) {
    throw new Error("Payout amount must be greater than zero.");
  }

  const shareKobo = Math.round(share * 100);
  const defaultFee = payoutType === "mobile_money" ? 1 : 8;
  const providedFee = Number(configuredFee);
  const feeGhs = Number.isFinite(providedFee) && providedFee > 0 ? providedFee : defaultFee;
  const feeKobo = Math.round(feeGhs * 100);
  const amountKobo = shareKobo - feeKobo;
  if (amountKobo <= 0) {
    throw new Error("Payout amount is too small to cover the transfer fee.");
  }

  return {
    shareKobo,
    feeKobo,
    amountKobo,
    shareGhs: (shareKobo / 100).toFixed(2),
    feeGhs: (feeKobo / 100).toFixed(2),
    amountSentGhs: (amountKobo / 100).toFixed(2),
  };
}
