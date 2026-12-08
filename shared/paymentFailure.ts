export function isInsufficientFundsReason(reason?: unknown): boolean {
  const message = String(reason ?? "");
  const mentionsPaymentBalance = /\b(?:funds?|balance|money|credit|wallet|cash|account)\b/i.test(message);
  const reportsShortage = /\b(?:insufficient|inadequate|not enough|not sufficient|does not have enough|doesn't have enough|too low|low|short)\b|\b(?:below|less than)\s+(?:the\s+)?required\b/i.test(message);
  return mentionsPaymentBalance && reportsShortage;
}
