process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-secret";

import express from "express";
import cookieParser from "cookie-parser";
import { registerRoutes } from "../routes";
import { storage } from "../storage";
import { generateToken } from "../auth";
import { paystackService } from "../paystack";
import { db } from "../../db";
import { deactivateSubaccountIfOrphaned } from "../sellerAccountReconciliation";

const admin = {
  id: "super-admin",
  email: "super@example.invalid",
  role: "super_admin",
  isApproved: true,
  isActive: true,
  emailVerified: true,
};
const account = {
  subaccount_code: "ACCT_MTN001",
  active: true,
  currency: "GHS",
  account_number: "0241234567",
  settlement_bank: "MTN",
  description: "KiyuMart seller: Prime Spot",
};

async function run() {
  const storageAny = storage as any;
  const originalGetUser = storageAny.getUser;
  const originalGetPlatformSettings = storageAny.getPlatformSettings;
  const originalGetStores = storageAny.getStores;
  const originalUpdateStore = storageAny.updateStore;
  const originalUpdateSubaccount = paystackService.updateSubaccount;
  const originalFetch = globalThis.fetch;
  const dbAny = db as any;
  const originalDbSelect = dbAny.select;
  let stores: any[] = [];
  let remoteAccounts = [account];
  let paystackDeactivationCalls = 0;
  const updates: Array<{ id: string; values: Record<string, unknown> }> = [];

  storageAny.getUser = async (id: string) => id === admin.id ? admin : null;
  storageAny.getPlatformSettings = async () => ({
    paystackSecretKey: "sk_test_reconciliation",
    paystackPublicKey: "pk_test_reconciliation",
  });
  storageAny.getStores = async () => stores;
  storageAny.updateStore = async (id: string, values: Record<string, unknown>) => {
    updates.push({ id, values });
    const store = stores.find((candidate) => candidate.id === id);
    if (store) Object.assign(store, values);
    return store;
  };
  (paystackService as any).updateSubaccount = async (code: string, data: Record<string, unknown>) => {
    paystackDeactivationCalls += 1;
    if (data.active === false) {
      remoteAccounts = remoteAccounts.map((candidate) =>
        candidate.subaccount_code === code ? { ...candidate, active: false } : candidate,
      );
    }
    return { status: true, data: { subaccount_code: code, active: data.active } };
  };
  globalThis.fetch = (async (input, init) => {
    const url = String(input);
    if (url === "https://api.paystack.co/balance") {
      return new Response(JSON.stringify({
        status: true,
        data: [{ currency: "GHS", balance: 10000 }],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url.endsWith("/subaccount/ACCT_HEALTHONLY")) {
      return new Response(JSON.stringify({
        status: true,
        data: { ...account, subaccount_code: "ACCT_HEALTHONLY" },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url.startsWith("https://api.paystack.co/")) {
      return new Response(JSON.stringify({
        status: true,
        data: remoteAccounts,
        meta: { total: remoteAccounts.length },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  const server = await registerRoutes(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${(server.address() as any).port}`;
  const headers = {
    Authorization: `Bearer ${generateToken({ id: admin.id, email: admin.email, role: admin.role } as any)}`,
  };

  try {
    stores = [
      {
        id: "store-match",
        name: "Matching Store",
        payoutType: "mobile_money",
        payoutDetails: { provider: "mtn", mobileNumber: "0241234567" },
        paystackSubaccountId: null,
        isPayoutVerified: false,
        isActive: true,
        isApproved: true,
        deletedAt: null,
      },
      {
        id: "store-inactive",
        payoutType: "mobile_money",
        payoutDetails: { provider: "mtn", mobileNumber: "0241234567" },
        isActive: false,
        isApproved: true,
        deletedAt: null,
      },
      {
        id: "store-deleted",
        payoutType: "mobile_money",
        payoutDetails: { provider: "mtn", mobileNumber: "0241234567" },
        isActive: true,
        isApproved: true,
        deletedAt: new Date(),
      },
    ];
    let response = await fetch(`${base}/api/admin/paystack/reconcile-seller-accounts`, {
      method: "POST",
      headers,
    });
    let body: any = await response.json();
    if (response.status !== 200 || body.checked !== 1 || body.matched !== 1) {
      throw new Error(`Expected one active store to be auto-linked to its unique exact wallet match; received ${response.status}: ${JSON.stringify(body)}`);
    }
    if (stores[0].paystackSubaccountId !== account.subaccount_code || stores[0].isPayoutVerified !== true) {
      throw new Error("Unique wallet match was not saved and marked verified.");
    }
    if (updates.some(({ id }) => id === "store-inactive" || id === "store-deleted")) {
      throw new Error("Inactive or deleted stores must not be reconciled.");
    }

    updates.length = 0;
    stores = ["store-a", "store-b"].map((id) => ({
      id,
      name: id,
      payoutType: "mobile_money",
      payoutDetails: { provider: "mtn", mobileNumber: "0241234567" },
      paystackSubaccountId: null,
      isPayoutVerified: true,
      isActive: true,
      isApproved: true,
      deletedAt: null,
    }));
    response = await fetch(`${base}/api/admin/paystack/reconcile-seller-accounts`, {
      method: "POST",
      headers,
    });
    body = await response.json();
    if (response.status !== 200 || body.matched !== 0 || body.needsAttention !== 2) {
      throw new Error("Stores sharing a wallet must remain unmatched for manual review.");
    }
    if (stores.some((store) => store.paystackSubaccountId || store.isPayoutVerified)) {
      throw new Error("Ambiguous wallet matches must not be linked or marked verified.");
    }

    stores = [{
      id: "store-still-using-code",
      paystackSubaccountId: account.subaccount_code,
      isActive: true,
      isApproved: true,
      deletedAt: null,
    }];
    const stillUsed = await deactivateSubaccountIfOrphaned(account.subaccount_code);
    if (stillUsed.deactivated || !stillUsed.stillUsed || paystackDeactivationCalls !== 0) {
      throw new Error("A subaccount referenced by another active store must not be deactivated.");
    }

    stores = [{
      id: "store-remote-ambiguous",
      payoutType: "mobile_money",
      payoutDetails: { provider: "mtn", mobileNumber: "0241234567" },
      paystackSubaccountId: null,
      isPayoutVerified: false,
      isActive: true,
      isApproved: true,
      deletedAt: null,
    }];
    remoteAccounts = [account, { ...account, subaccount_code: "ACCT_MTN002" }];
    response = await fetch(`${base}/api/admin/paystack/reconcile-seller-accounts`, {
      method: "POST",
      headers,
    });
    body = await response.json();
    if (response.status !== 200 || body.matched !== 0 || stores[0].paystackSubaccountId) {
      throw new Error("Multiple exact Paystack account matches must be left for manual review.");
    }

    remoteAccounts = [account];
    stores = [
      {
        id: "store-claiming-code",
        payoutType: "mobile_money",
        payoutDetails: { provider: "mtn", mobileNumber: "0201234567" },
        paystackSubaccountId: account.subaccount_code,
        isPayoutVerified: true,
        isActive: true,
        isApproved: true,
        deletedAt: null,
      },
      {
        id: "store-target",
        payoutType: "mobile_money",
        payoutDetails: { provider: "mtn", mobileNumber: "0241234567" },
        paystackSubaccountId: null,
        isPayoutVerified: false,
        isActive: true,
        isApproved: true,
        deletedAt: null,
      },
    ];
    response = await fetch(`${base}/api/admin/paystack/reconcile-seller-accounts`, {
      method: "POST",
      headers,
    });
    body = await response.json();
    if (response.status !== 200 || body.matched !== 0 || stores[1].paystackSubaccountId) {
      throw new Error("A subaccount already assigned to another active store must not be reused.");
    }

    const duplicateRemoteAccount = { ...account, subaccount_code: "ACCT_MTN002" };
    remoteAccounts = [account, duplicateRemoteAccount];
    stores = [
      {
        id: "prime-spot-active",
        payoutType: "mobile_money",
        payoutDetails: { provider: "mtn", mobileNumber: "0241234567" },
        paystackSubaccountId: account.subaccount_code,
        isPayoutVerified: false,
        isActive: true,
        isApproved: true,
        deletedAt: null,
      },
      {
        id: "prime-spot-deleted",
        payoutType: "mobile_money",
        payoutDetails: { provider: "mtn", mobileNumber: "0241234567" },
        paystackSubaccountId: duplicateRemoteAccount.subaccount_code,
        isPayoutVerified: true,
        isActive: false,
        isApproved: false,
        deletedAt: new Date(),
      },
    ];
    response = await fetch(`${base}/api/admin/paystack/reconcile-seller-accounts`, {
      method: "POST",
      headers,
    });
    body = await response.json();
    if (response.status !== 200 || body.matched !== 1 || body.deactivated !== 1 || stores[0].isPayoutVerified !== true) {
      throw new Error("The active Prime Spot account should remain verified while the deleted duplicate account is disabled.");
    }
    if (remoteAccounts.find((candidate) => candidate.subaccount_code === duplicateRemoteAccount.subaccount_code)?.active !== false) {
      throw new Error("The deleted duplicate store's Paystack account was not disabled.");
    }

    remoteAccounts = [account];
    stores = [];
    response = await fetch(`${base}/api/admin/paystack/reconcile-seller-accounts`, {
      method: "POST",
      headers,
    });
    body = await response.json();
    if (response.status !== 200 || body.deactivated !== 1 || remoteAccounts[0].active !== false) {
      throw new Error("An unlinked KiyuMart seller subaccount should be deactivated.");
    }

    stores = [
      {
        id: "store-health-active",
        payoutType: "mobile_money",
        payoutDetails: { provider: "mtn", mobileNumber: "0241234567" },
        paystackSubaccountId: " ACCT_HEALTHONLY ",
        isPayoutVerified: true,
        isActive: true,
        isApproved: true,
        deletedAt: null,
      },
      {
        id: "store-health-inactive",
        payoutType: "mobile_money",
        paystackSubaccountId: "ACCT_INACTIVE",
        isPayoutVerified: false,
        isActive: false,
        isApproved: true,
        deletedAt: null,
      },
      {
        id: "store-health-deleted",
        payoutType: "mobile_money",
        paystackSubaccountId: "ACCT_DELETED",
        isPayoutVerified: false,
        isActive: true,
        isApproved: true,
        deletedAt: new Date(),
      },
    ];
    remoteAccounts = [];
    dbAny.select = () => ({
      from() { return this; },
      where() { return this; },
      orderBy() { return this; },
      limit: async () => [],
    });
    response = await fetch(`${base}/api/admin/paystack/health`, { headers });
    body = await response.json();
    if (
      response.status !== 200 ||
      body.sellersWithMomo !== 1 ||
      body.sellersConfiguredForSplit !== 1 ||
      body.sellersReadyForSplit !== 1 ||
      body.sellersMissingPaystackSubaccount !== 0
    ) {
      throw new Error(`Paystack health should ignore inactive/deleted stores and directly verify listed-code misses: ${response.status} ${JSON.stringify(body)}`);
    }
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await new Promise<void>((resolve) => setTimeout(resolve, 200));
    storageAny.getUser = originalGetUser;
    storageAny.getPlatformSettings = originalGetPlatformSettings;
    storageAny.getStores = originalGetStores;
    storageAny.updateStore = originalUpdateStore;
    (paystackService as any).updateSubaccount = originalUpdateSubaccount;
    globalThis.fetch = originalFetch;
    dbAny.select = originalDbSelect;
  }

  console.log("seller-account-reconciliation.test passed");
  process.exit(0);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
