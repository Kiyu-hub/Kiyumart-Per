const GENERIC_PAYMENT_FAILURE = "No money was taken. You can try again.";

export function isInsufficientFundsReason(reason?: string | null): boolean {
  return /insufficient[\s_-]*(?:funds?|balance|money)|not enough (?:funds?|money|balance)|low balance/i.test(
    String(reason || ""),
  );
}

export function getPaymentFailureMessage(reason?: string | null): string {
  return isInsufficientFundsReason(reason)
    ? "Your Mobile Money balance is too low to complete this payment. Add funds or choose another payment method."
    : GENERIC_PAYMENT_FAILURE;
}
