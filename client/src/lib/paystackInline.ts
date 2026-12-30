/**
 * Paystack payment popup — uses Paystack's official inline library
 * (@paystack/inline-js) to resume the transaction our server initialized.
 *
 * Used by checkout, the payment page, seller plan upgrades and promotions.
 *
 * Why the official library: the previous home-made iframe was blocked on the
 * live site by our Content-Security-Policy (frame-src did not allow
 * checkout.paystack.com), and it had to guess success from Paystack's internal
 * messages or a redirect inside the frame. The library reports onSuccess with
 * the reference, handles card and Mobile Money approval, and onCancel.
 *
 * If the popup can't load (blocked, offline, timed out), pay() throws an error
 * whose message matches "could not load paystack payment tools" so callers fall
 * back to Paystack's full-page checkout (authorization_url).
 */
export interface InlinePaystackConfig {
  publicKey: string;
  email: string;
  amount: number;
  currency?: string;
  reference: string;
  accessCode?: string;
  channels?: string[];
  metadata?: Record<string, unknown>;
  onOpen?: () => void;
  /** Called just before Paystack's window starts opening (it shows its own loader). */
  onStart?: () => void;
}

import { savePendingPayment, clearPendingPayment } from "@/lib/pendingPayment";
import { fetchSameOriginJson } from "@/lib/queryClient";

const LOAD_FAILED = "Could not load Paystack payment tools.";
const LOAD_TIMEOUT_MS = 15_000;
const SESSION_TIMEOUT_MS = 30 * 60 * 1000;

let paystackPaymentInProgress = false;
let libraryPromise: Promise<any> | null = null;

function loadLibrary(): Promise<any> {
  if (!libraryPromise) {
    libraryPromise = import("@paystack/inline-js")
      .then((mod: any) => mod?.default ?? mod)
      .catch((error) => {
        libraryPromise = null; // allow a retry next time
        throw error;
      });
  }
  return libraryPromise;
}

/** Preloads the Paystack library so the popup opens quickly. Never throws. */
export function loadPaystackInlineScript(): Promise<void> {
  return loadLibrary().then(() => undefined, () => undefined);
}

export function resetPaystackGuard() {
  paystackPaymentInProgress = false;
}

export async function verifyPublicPaystackPayment(reference: string, expectedOrderId: string): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    let result: {
      verified?: boolean;
      orderId?: string;
      message?: string;
      transaction?: { orderId?: string };
    };
    try {
      result = await fetchSameOriginJson<{
        verified?: boolean;
        orderId?: string;
        message?: string;
        transaction?: { orderId?: string };
      }>(
        `/api/payments/verify-public/${encodeURIComponent(reference)}`,
        { cache: "no-store" },
        { timeoutMs: 30_000 },
      );
    } catch {
      if (attempt === 3) break;
      await new Promise((resolve) => setTimeout(resolve, 1500));
      continue;
    }

    if (result.verified) {
      const verifiedOrderId = String(result.orderId || result.transaction?.orderId || "");
      if (verifiedOrderId !== expectedOrderId) {
        throw new Error("Payment confirmation did not match this order. Contact support before trying again.");
      }
      return;
    }
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1500));
  }

  throw new Error("Payment was received, but confirmation is taking longer than expected. Please don't retry the payment yet; contact support with your payment reference.");
}

export class PaystackInlineService {
  static async pay(config: InlinePaystackConfig): Promise<string> {
    if (paystackPaymentInProgress) {
      throw new Error("A payment is already open. Please complete or close it before starting a new one.");
    }
    if (!config.accessCode) {
      throw new Error("Payment cannot be opened: no access code was returned by the server. Please try again.");
    }

    let PaystackPop: any;
    try {
      PaystackPop = await loadLibrary();
    } catch {
      throw new Error(LOAD_FAILED);
    }
    if (typeof PaystackPop !== "function") throw new Error(LOAD_FAILED);

    paystackPaymentInProgress = true;
    savePendingPayment(config.reference);

    return new Promise<string>((resolve, reject) => {
      let settled = false;
      let loaded = false;
      let popup: any = null;
      let transaction: any = null;

      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        paystackPaymentInProgress = false;
        clearTimeout(loadTimer);
        clearTimeout(sessionTimer);
        fn();
      };

      // The form never appeared: close what we can and let the caller fall back
      // to the full-page checkout.
      const loadTimer = setTimeout(() => {
        if (loaded) return;
        // Settle first: closing the transaction makes the library fire onCancel,
        // which must not be mistaken for the buyer cancelling.
        finish(() => reject(new Error(`${LOAD_FAILED} The payment window took too long to load.`)));
        try { if (transaction && popup?.cancelTransaction) popup.cancelTransaction(transaction); } catch { /* ignore */ }
      }, LOAD_TIMEOUT_MS);

      const sessionTimer = setTimeout(() => {
        finish(() => reject(new Error("Payment session timed out.")));
      }, SESSION_TIMEOUT_MS);

      try {
        popup = new PaystackPop();
        try { config.onStart?.(); } catch { /* ignore */ }
        transaction = popup.resumeTransaction(config.accessCode, {
          onLoad: () => {
            loaded = true;
            clearTimeout(loadTimer);
            try { config.onOpen?.(); } catch { /* ignore */ }
          },
          onSuccess: (result: { reference?: string; trxref?: string } | undefined) => {
            const reference = String(result?.reference || result?.trxref || config.reference || "");
            savePendingPayment(reference);
            finish(() => resolve(reference));
          },
          onCancel: () => {
            if (!settled) clearPendingPayment();
            finish(() => reject(new Error("Payment was cancelled before completion.")));
          },
          onError: (error: { message?: string } | undefined) => {
            const message = String(error?.message || "").trim();
            finish(() => reject(new Error(loaded ? message || "Payment could not be completed." : `${LOAD_FAILED} ${message}`.trim())));
          },
        });
      } catch {
        finish(() => reject(new Error(LOAD_FAILED)));
      }
    });
  }
}
