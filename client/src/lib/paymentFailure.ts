import { isInsufficientFundsReason } from "@shared/paymentFailure";

const GENERIC_PAYMENT_FAILURE =
  "The payment provider didn't share a specific reason. Check your balance, payment details, and network, then try again. If you were charged, contact support before retrying.";

export { isInsufficientFundsReason };

export function getPaymentFailureMessage(reason?: string | null): string {
  return isInsufficientFundsReason(reason)
    ? "Your payment method reports insufficient funds. Add funds or choose another payment method."
    : GENERIC_PAYMENT_FAILURE;
}
