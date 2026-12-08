import { test, expect } from '@playwright/test';

// When Paystack redirects a user (unauthenticated) to /payment/verify?reference=..., the
// app should call the public verify endpoint and then redirect to success/failure accordingly.

test('Guest verify redirects to success page when verified', async ({ page }) => {
  const ref = 'guest-mock-ref';

  page.on('console', (msg) => console.log('PAGE LOG:', msg.text()));
  page.on('request', (req) => console.log('REQ:', req.url()));
  page.on('response', (res) => console.log('RESP:', res.url(), res.status()));

  // Stub the public verify endpoint response
  await page.route(`**/api/payments/verify-public/${ref}`, (route) => {
    route.fulfill({
      status: 200,
      body: JSON.stringify({
        verified: true,
        orderId: 'order-guest-1',
        order: {
          id: 'order-guest-1',
          orderNumber: 'KM-001',
          total: '100.00',
          currency: 'GHS',
          status: 'processing',
          deliveryMethod: 'rider',
          deliveryAddress: 'Accra',
          createdAt: new Date().toISOString(),
        },
        transaction: { id: 'tx-1', orderId: 'order-guest-1', amount: '100.00', status: 'completed' }
      }),
      headers: { 'Content-Type': 'application/json' }
    });
  });

  await page.goto(`/payment/verify?reference=${ref}`);

  // Should navigate to success page with orderId
  await page.waitForURL('**/payment/success?orderId=order-guest-1&reference=guest-mock-ref', { timeout: 10000 });
  const url = page.url();
  expect(url).toContain('/payment/success?orderId=order-guest-1');
  await expect(page).toHaveURL(/\/payment\/success\?orderId=order-guest-1&reference=guest-mock-ref/);
});

test('Guest success URL loads a paid order confirmation without a reference', async ({ page }) => {
  const orderId = '92636098-ae6d-45c9-94c0-ce1b2bc682a1';

  await page.route(`**/api/orders/${orderId}/payment-confirmation`, (route) => {
    route.fulfill({
      status: 200,
      body: JSON.stringify({
        id: orderId,
        orderNumber: 'KM-001',
        total: '100.00',
        currency: 'GHS',
        status: 'processing',
        deliveryMethod: 'rider',
        deliveryAddress: 'Accra',
        createdAt: new Date().toISOString(),
      }),
      headers: { 'Content-Type': 'application/json' },
    });
  });

  await page.goto(`/payment/success?orderId=${orderId}`);
  await expect(page).toHaveURL(new RegExp(`/payment/success\\?orderId=${orderId}`));
});

test('Guest verify redirects to failure page when verification fails', async ({ page }) => {
  const ref = 'guest-mock-fail';

  page.on('console', (msg) => console.log('PAGE LOG:', msg.text()));
  page.on('request', (req) => console.log('REQ:', req.url()));
  page.on('response', (res) => console.log('RESP:', res.url(), res.status()));

  await page.route(`**/api/payments/verify-public/${ref}`, (route) => {
    route.fulfill({
      status: 400,
      body: JSON.stringify({ verified: false, message: 'Payment not found' }),
      headers: { 'Content-Type': 'application/json' }
    });
  });

  await page.goto(`/payment/verify?reference=${ref}`);

  await page.waitForURL('**/payment/failure?reason=*', { timeout: 10000 });
  const url = page.url();
  expect(url).toContain('/payment/failure');
});
