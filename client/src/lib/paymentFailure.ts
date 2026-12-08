import { isInsufficientFundsReason } from "@shared/paymentFailure";

const GENERIC_PAYMENT_FAILURE = "No money was taken. You can try again.";

export { isInsufficientFundsReason };

export function getPaymentFailureMessage(reason?: string | null): string {
  return isInsufficientFundsReason(reason)
    ? "Your Mobile Money balance is insufficient to complete this payment. Add funds or choose another payment method."
    : GENERIC_PAYMENT_FAILURE;
}
