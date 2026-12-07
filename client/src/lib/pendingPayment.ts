/**
 * Remembers the Paystack reference of a payment that is open or just finished,
 * so a page problem during payment never loses track of the buyer's money:
 * the safety screen can send them to the check page for that reference.
 */
const KEY = "kiyumart:pendingPayment";
const MAX_AGE_MS = 60 * 60 * 1000;

export function savePendingPayment(reference: string) {
  if (!reference) return;
  try { sessionStorage.setItem(KEY, JSON.stringify({ reference, at: Date.now() })); } catch { /* ignore */ }
}

export function getPendingPayment(): string | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.reference || Date.now() - Number(parsed.at || 0) > MAX_AGE_MS) return null;
    return String(parsed.reference);
  } catch {
    return null;
  }
}

export function clearPendingPayment() {
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}
