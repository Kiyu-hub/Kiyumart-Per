import { resolvePaystackKeys } from "../paystackKeys";
import { reconcileSellerSubaccounts } from "../sellerAccountReconciliation";
import { storage } from "../storage";

const POLL_INTERVAL = 15 * 60 * 1000;
let intervalHandle: ReturnType<typeof setInterval> | null = null;
let batchRunning = false;

async function reconcileSellerAccounts() {
  try {
    const settings = await storage.getPlatformSettings();
    const { secretKey } = resolvePaystackKeys(settings);
    if (!secretKey) {
      console.warn("[SELLER-SUBACCOUNT-WORKER] Skipping check: Paystack keys are not configured.");
      return;
    }

    const result = await reconcileSellerSubaccounts(secretKey);
    if (result.deactivationFailures.length > 0 || result.needsAttention > 0) {
      console.warn(
        `[SELLER-SUBACCOUNT-WORKER] ${result.message}`,
        result.deactivationFailures.length ? result.deactivationFailures : "",
      );
    } else {
      console.info(`[SELLER-SUBACCOUNT-WORKER] ${result.message}`);
    }
  } catch (error) {
    console.error(
      "[SELLER-SUBACCOUNT-WORKER] Reconciliation failed:",
      error instanceof Error ? error.message : error,
    );
  }
}

export function runSellerSubaccountWorker() {
  if (intervalHandle) return;
  const runCycle = async () => {
    if (batchRunning) return;
    batchRunning = true;
    try {
      await reconcileSellerAccounts();
    } finally {
      batchRunning = false;
    }
  };
  intervalHandle = setInterval(() => void runCycle(), POLL_INTERVAL);
  void runCycle();
  console.log(`[BOOT] Seller Paystack account reconciliation worker started (every ${POLL_INTERVAL / 60000} minutes)`);
}
