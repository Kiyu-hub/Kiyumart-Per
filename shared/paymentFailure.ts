export function isInsufficientFundsReason(reason?: unknown): boolean {
  return /insufficient[\s_-]*(?:funds?|balance|money|credit)|not enough(?:\s+available)?\s+(?:funds?|balance|money|credit)|\b(?:low|too low)\s+(?:funds?|balance|money|credit)\b|\b(?:funds?|balance|money|credit)\s+(?:is\s+)?too low\b/i.test(
    String(reason ?? ""),
  );
}
