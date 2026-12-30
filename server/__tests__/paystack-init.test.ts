// Unit test for payments initialize route using mocked storage and Paystack responses
process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'testsecret';

import express from 'express';
import cookieParser from 'cookie-parser';
import { registerRoutes } from '../routes';
import * as storageModule from '../storage';
import { generateToken } from '../auth';
import processPaystackChargeSuccess from '../payments';
import { paystackService } from '../paystack';

async function run() {
  const calls: string[] = [];

  // Mock platform settings
  storageModule.storage.getPlatformSettings = async () => ({ isMultiVendor: false, primaryStoreId: 'store1', paystackSecretKey: 'sk_test_fakekeyforunittests000000', paystackPublicKey: 'pk_test_fakekeyforunittests000000', defaultCommissionRate: '10' } as any);
  storageModule.storage.getUser = async (id: string) => ({ id, email: `${id}@example.com`, role: 'buyer', isActive: true, isApproved: true, emailVerified: true } as any);

  // Mock store and order
  // Seller paid by Mobile Money through a Paystack subaccount (owner decision, 29 Nov 2026).
  let checkoutStore: any = { id: 'store1', primarySellerId: 'seller1', name: 'Primary Store', paystackSubaccountId: 'ACCT_test123', isPayoutVerified: true, payoutType: 'mobile_money', payoutDetails: { provider: 'mtn', mobileNumber: '0241234567' } };
  storageModule.storage.getStore = async (id: string) => checkoutStore;

  const order = {
    id: 'order1',
    buyerId: 'u1',
    orderNumber: 'ORD-1',
    subtotal: '100.00',
    couponDiscount: '0.00',
    total: '105.00',
    processingFee: '5.00',
    currency: 'GHS',
    storeId: 'store1',
    sellerId: 'seller1',
    paymentStatus: 'pending'
  } as any;
  storageModule.storage.getOrder = async (id: string) => id === 'order1' ? order : undefined;

  storageModule.storage.updateOrder = async (id: string, data: any) => { calls.push(`updateOrder:${id}`); Object.assign(order, data); return order; };
  storageModule.storage.createTransaction = async (t: any) => { calls.push('createTransaction'); return t; };
  storageModule.storage.getTransactionByReference = async (ref: string) => null;
  storageModule.storage.createIdempotencyKey = async (key: string, payload: any) => ({ key: `idem-${Date.now()}` });
  storageModule.storage.markIdempotencyUsed = async (key: string, reference: string) => ({ key, reference });
  storageModule.storage.createCommissionWithEarning = async (orderId: string) => { calls.push(`commission:${orderId}`); return { commission: {}, earning: {} }; };
  storageModule.storage.createNotification = async (n: any) => { calls.push('notify'); return n; };

  // Mock fetch to capture Paystack initialize payload
  const realFetch = (globalThis as any).fetch ? (globalThis as any).fetch.bind(globalThis) : undefined;
  (globalThis as any).fetch = async (url: any, opts: any) => {
    if (typeof url === 'string' && url.startsWith('http://localhost')) {
      if (realFetch) return realFetch(url, opts);
      return { ok: false, status: 404, json: async () => ({}) } as any;
    }
    if (typeof url === 'string' && url.includes('/subaccount/ACCT_test123')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: true,
          data: {
            active: true,
            is_verified: true,
            currency: 'GHS',
            account_number: '0241234567',
            settlement_bank: 'MTN',
          },
        }),
      } as any;
    }
    if (typeof url === 'string' && url.includes('/subaccount/ACCT_inactive123')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: true,
          data: {
            active: false,
            is_verified: true,
            currency: 'GHS',
            account_number: '0241234567',
            settlement_bank: 'MTN',
          },
        }),
      } as any;
    }
    if (typeof url === 'string' && url.includes('/transaction/initialize')) {
      try {
        const body = JSON.parse(opts.body as string);
        calls.push(`initialize:transaction_charge=${body.transaction_charge}`);
        if (body.split) {
          calls.push(`initialize:split=${body.split.type}/${body.split.bearer_type}`);
          for (const sub of body.split.subaccounts || []) calls.push(`initialize:split_share=${sub.subaccount}:${sub.share}`);
        }
        calls.push(`initialize:splitOrderIds=${JSON.stringify(body.metadata?.splitOrderIds || [])}`);
      } catch (e) {}
      return { ok: true, status: 200, json: async () => ({ status: true, data: { authorization_url: 'https://paystack/checkout', reference: 'mock-ref' } }) } as any;
    }
    if (typeof url === 'string' && url.includes('/transaction/verify/mock-ref')) {
      return { ok: true, status: 200, json: async () => ({ status: true, data: { status: 'success', amount: 1000, currency: 'GHS', reference: 'mock-ref', metadata: { orderId: 'order1', userId: 'u1' } } }) } as any;
    }
    return { ok: false, status: 502, json: async () => ({}) } as any;
  };

  const app = express();
  app.use(express.json({ verify: (req: any, _res: any, buf: any) => { req.rawBody = buf; } }));
  app.use(cookieParser());

  

  const server = await registerRoutes(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  // @ts-ignore
  const port = (server.address() as any).port;

  const token = generateToken({ id: 'u1', email: 'u1@example.com', role: 'buyer' });

  const initResp = await fetch(`http://localhost:${port}/api/payments/initialize`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ orderId: 'order1' })
  });
  const initJson = await initResp.json();
  if (!initJson || (!initJson.reference && !initJson.authorization_url)) {
    throw new Error(`Initialize failed: ${JSON.stringify(initJson)}`);
  }
  // Call verify endpoint (server will call mocked Paystack verify)
    console.log('calls:', calls);

    if (!calls.some(c => c.startsWith('updateOrder:'))) throw new Error('Order not updated');
    // Paystack split: the seller's subaccount gets 100.00 − 10% commission = 90.00 (9000);
    // KiyuMart's main account keeps the rest (commission + processing fee) and bears Paystack's fee.
    if (!calls.includes('initialize:split=flat/account')) throw new Error('Flat split with KiyuMart bearing the fee was not sent to Paystack');
    if (!calls.includes('initialize:split_share=ACCT_test123:9000')) throw new Error('Seller share (9000) to ACCT_test123 missing from the split');
    if (!calls.includes('initialize:transaction_charge=undefined')) throw new Error('transaction_charge must not be sent with a split');
    if (!calls.includes('initialize:splitOrderIds=["order1"]')) throw new Error('Split-paid order ids missing from payment metadata');

    const originalCreateSubaccount = paystackService.createSubaccount;
    const inactiveAccountOrder = {
      ...order,
      id: 'order-inactive-subaccount',
      orderNumber: 'ORD-INACTIVE',
      paymentStatus: 'pending',
      paymentReference: null,
    };
    checkoutStore = {
      ...checkoutStore,
      paystackSubaccountId: 'ACCT_inactive123',
    };
    storageModule.storage.getOrder = async (id: string) =>
      id === inactiveAccountOrder.id ? inactiveAccountOrder as any : id === 'order1' ? order : undefined;
    const initializeCallsBeforeInactiveSeller = calls.filter((entry) => entry.startsWith('initialize:')).length;
    const inactiveResponse = await fetch(`http://localhost:${port}/api/payments/initialize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ orderId: inactiveAccountOrder.id, forceRetry: true }),
    });
    const inactiveBody = await inactiveResponse.json();
    if (inactiveResponse.status !== 409 || !String(inactiveBody.userMessage || '').includes("payout account isn't ready")) {
      throw new Error(`Payment was not blocked for an inactive seller subaccount: ${JSON.stringify(inactiveBody)}`);
    }
    if (calls.filter((entry) => entry.startsWith('initialize:')).length !== initializeCallsBeforeInactiveSeller) {
      throw new Error('Paystack initialization was attempted for an inactive seller subaccount');
    }

    const missingAccountOrder = {
      ...order,
      id: 'order-without-subaccount',
      orderNumber: 'ORD-2',
      paymentStatus: 'pending',
      paymentReference: null,
    };
    checkoutStore = {
      ...checkoutStore,
      paystackSubaccountId: null,
    };
    storageModule.storage.getOrder = async (id: string) =>
      id === 'order1' ? order : id === missingAccountOrder.id ? missingAccountOrder as any : undefined;
    (paystackService as any).createSubaccount = async () => {
      throw new Error('Simulated Paystack subaccount setup failure');
    };
    const initializeCallsBeforeUnconfiguredSeller = calls.filter((entry) => entry.startsWith('initialize:')).length;
    const blockedResponse = await fetch(`http://localhost:${port}/api/payments/initialize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ orderId: missingAccountOrder.id, forceRetry: true }),
    });
    const blockedBody = await blockedResponse.json();
    if (blockedResponse.status !== 409 || !String(blockedBody.userMessage || "").includes("payout account isn't ready")) {
      throw new Error(`Payment was not clearly blocked for a seller without a Paystack subaccount: ${JSON.stringify(blockedBody)}`);
    }
    if (calls.filter((entry) => entry.startsWith('initialize:')).length !== initializeCallsBeforeUnconfiguredSeller) {
      throw new Error('Paystack charged an order without a confirmed seller subaccount split');
    }
    (paystackService as any).createSubaccount = originalCreateSubaccount;

    console.log('✅ paystack-init.test passed');

  server.close(() => process.exit(0));
}

run().catch(err => { console.error('❌ paystack-init.test failed', err); throw err; });
