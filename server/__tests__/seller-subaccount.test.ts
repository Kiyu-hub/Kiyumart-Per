import assert from "node:assert/strict";
import axios from "axios";
import { paystackService } from "../paystack";
import { isExactMomoSubaccountMatch, upsertMomoSubaccount, verifyMomoSubaccount } from "../sellerSubaccount";

async function run() {
  const originalPost = axios.post;
  const originalPut = axios.put;
  const originalCreate = paystackService.createSubaccount;
  const originalUpdate = paystackService.updateSubaccount;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalFetch = globalThis.fetch;

  try {
    const expectedWallet = { provider: "mtn", mobileNumber: "0241234567" };
    assert.equal(isExactMomoSubaccountMatch({
      active: true,
      currency: "GHS",
      account_number: "0241234567",
      settlement_bank: "MTN",
    }, expectedWallet), true);
    assert.equal(isExactMomoSubaccountMatch({
      active: true,
      currency: "",
      account_number: "0241234567",
      settlement_bank: "MTN",
    }, expectedWallet), true, "Paystack may omit currency");
    assert.equal(isExactMomoSubaccountMatch({
      active: false,
      currency: "GHS",
      account_number: "0241234567",
      settlement_bank: "MTN",
    }, expectedWallet), false);
    assert.equal(isExactMomoSubaccountMatch({
      active: true,
      currency: "GHS",
      account_number: "0241234567",
      settlement_bank: "TVL",
    }, expectedWallet), false);

    (axios as any).post = async () => ({ data: { status: false, message: "Invalid Mobile Money account" } });
    await assert.rejects(
      paystackService.createSubaccount({
        business_name: "Seller",
        settlement_bank: "MTN",
        account_number: "0241234567",
        percentage_charge: 3,
      }),
      /Invalid Mobile Money account/,
    );

    (axios as any).put = async () => ({ data: { status: false, message: "Update rejected" } });
    await assert.rejects(
      paystackService.updateSubaccount("ACCT_existing", { percentage_charge: 3 }),
      /Update rejected/,
    );

    process.env.NODE_ENV = "test";
    (paystackService as any).createSubaccount = async () => ({
      status: true,
      data: { subaccount_code: "ACCT_created123" },
    });
    const code = await upsertMomoSubaccount({
      store: { id: "store-1", name: "Seller Store" },
      details: { provider: "mtn", mobileNumber: "0241234567" },
      commissionRatePercent: 3,
      secretKey: "sk_test_configured",
    });
    assert.equal(code, "ACCT_created123");

    let updateCalls = 0;
    (paystackService as any).updateSubaccount = async () => {
      updateCalls += 1;
      return { status: true, data: { subaccount_code: "ACCT_existing123" } };
    };
    const existingCode = await upsertMomoSubaccount({
      store: {
        id: "store-2",
        name: "Existing Seller",
        paystackSubaccountId: "ACCT_existing123",
        payoutDetails: { provider: "mtn", mobileNumber: "0241234567" },
      },
      details: { provider: "mtn", mobileNumber: "0241234567" },
      commissionRatePercent: 3,
      secretKey: "sk_test_configured",
    });
    assert.equal(existingCode, "ACCT_existing123");
    assert.equal(updateCalls, 1, "an unverified existing account must be confirmed by an update call");

    const fetchWithAccount = (account: Record<string, unknown>, status = 200) => {
      globalThis.fetch = (async () => ({
        ok: status >= 200 && status < 300,
        status,
        json: async () => ({ status: status >= 200 && status < 300, data: account }),
      })) as typeof fetch;
    };
    const mtnAccount = {
      active: true,
      is_verified: true,
      currency: "GHS",
      account_number: "0241234567",
      settlement_bank: "MTN",
    };
    fetchWithAccount(mtnAccount);
    assert.deepEqual(
      await verifyMomoSubaccount("ACCT_verified456", { provider: "mtn", mobileNumber: "0241234567" }, "sk_live_verify"),
      { verified: true },
    );

    fetchWithAccount({ ...mtnAccount, is_verified: false });
    const paystackFlagNotVerified = await verifyMomoSubaccount(
      "ACCT_flag456",
      { provider: "mtn", mobileNumber: "0241234567" },
      "sk_live_verify",
    );
    assert.deepEqual(paystackFlagNotVerified, { verified: true });

    const { currency: _currency, ...accountWithoutCurrency } = mtnAccount;
    fetchWithAccount(accountWithoutCurrency);
    assert.deepEqual(
      await verifyMomoSubaccount(
        "ACCT_withoutcurrency456",
        { provider: "mtn", mobileNumber: "0241234567" },
        "sk_live_verify",
      ),
      { verified: true },
    );

    fetchWithAccount({
      ...mtnAccount,
      account_number: "0201234567",
      settlement_bank: "TVL",
    });
    assert.deepEqual(
      await verifyMomoSubaccount(
        "ACCT_telecel456",
        { provider: "vod", mobileNumber: "0201234567" },
        "sk_live_verify",
      ),
      { verified: true },
    );

    fetchWithAccount({ ...mtnAccount, account_number: "0501234567" });
    const wrongWallet = await verifyMomoSubaccount(
      "ACCT_wrongwallet456",
      { provider: "mtn", mobileNumber: "0241234567" },
      "sk_live_verify",
    );
    assert.equal(wrongWallet.verified, false);
    if (!wrongWallet.verified) assert.equal(wrongWallet.issue, "wallet");

    fetchWithAccount({ ...mtnAccount, currency: "USD" });
    const wrongCurrency = await verifyMomoSubaccount(
      "ACCT_wrongcurrency456",
      { provider: "mtn", mobileNumber: "0241234567" },
      "sk_live_verify",
    );
    assert.equal(wrongCurrency.verified, false);
    if (!wrongCurrency.verified) assert.equal(wrongCurrency.issue, "currency");

    process.env.NODE_ENV = "development";
    globalThis.fetch = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        status: true,
        data: {
          active: true,
          is_verified: false,
          currency: "GHS",
          account_number: "0501234567",
          settlement_bank: "MTN",
        },
      }),
    })) as typeof fetch;
    let mismatchUpdateCalls = 0;
    (paystackService as any).updateSubaccount = async () => {
      mismatchUpdateCalls += 1;
      return { status: true, data: { subaccount_code: "ACCT_mismatch457" } };
    };
    await upsertMomoSubaccount({
      store: {
        id: "store-3",
        name: "Mismatch Store",
        paystackSubaccountId: "ACCT_mismatch457",
        payoutDetails: { provider: "mtn", mobileNumber: "0241234567" },
      },
      details: { provider: "mtn", mobileNumber: "0241234567" },
      commissionRatePercent: 3,
      secretKey: "sk_live_mismatch",
    });
    assert.equal(mismatchUpdateCalls, 1, "saving unchanged local details should repair a Paystack wallet/network mismatch");
  } finally {
    (axios as any).post = originalPost;
    (axios as any).put = originalPut;
    (paystackService as any).createSubaccount = originalCreate;
    (paystackService as any).updateSubaccount = originalUpdate;
    globalThis.fetch = originalFetch;
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  }

  console.log("seller-subaccount.test passed");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
