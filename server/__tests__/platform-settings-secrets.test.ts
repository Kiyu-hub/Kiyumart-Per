// Guards against platform secrets leaking through the settings endpoints,
// which are readable without signing in, and checks that saving the admin
// form with masked values keeps the stored secrets.
process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'testsecret';

import express from 'express';
import cookieParser from 'cookie-parser';
import { registerRoutes } from '../routes';
import * as storageModule from '../storage';
import { generateToken } from '../auth';

const SECRETS = {
  paystackSecretKey: 'sk_test_SECRET_paystack_123',
  cloudinaryApiSecret: 'SECRET_cloudinary_456',
  smtpPass: 'SECRET smtp app pass',
  geminiApiKey: 'SECRET_gemini_api_key',
  sentryAuthToken: 'SECRET_sentry_token_789',
  googleCredentialsJson: '{"private_key":"SECRET_google"}',
  renderDeployHookUrl: 'https://api.render.com/deploy/SECRET_hook',
};

async function run() {
  let stored: any = { id: 'ps1', isMultiVendor: true, platformName: 'KiyuMart', paystackPublicKey: 'pk_test_public', ...SECRETS };
  let lastUpdate: any = null;
  storageModule.storage.getPlatformSettings = async () => ({ ...stored } as any);
  storageModule.storage.updatePlatformSettings = async (data: any) => { lastUpdate = { ...data }; stored = { ...stored, ...data }; return { ...stored } as any; };
  storageModule.storage.getUser = async (id: string) => ({ id, email: `${id}@example.com`, name: 'Admin', role: 'super_admin', isActive: true, isApproved: true, emailVerified: true } as any);

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  const server = await registerRoutes(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as any).port;
  const base = `http://localhost:${port}`;

  const leaks = (body: string) => Object.values(SECRETS).filter((v) => body.includes(v) || body.includes(JSON.stringify(v).slice(1, -1)));

  for (const path of ['/api/platform-settings', '/api/settings', '/api/public/platform-settings']) {
    const res = await fetch(base + path);
    const text = await res.text();
    const found = leaks(text);
    if (found.length) throw new Error(`${path} leaked: ${found.join(', ')}`);
    if (res.status !== 200) throw new Error(`${path} returned ${res.status}`);
  }

  // Admin saves the form unchanged (secret fields still hold the masks).
  const token = generateToken({ id: 'admin1', email: 'admin1@example.com', role: 'super_admin' });
  const current = await (await fetch(base + '/api/settings')).json();
  const patch = await fetch(base + '/api/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      smtpPass: current.smtpPass,
      geminiApiKey: current.geminiApiKey,
      sentryAuthToken: current.sentryAuthToken,
      googleCredentialsJson: current.googleCredentialsJson,
      renderDeployHookUrl: current.renderDeployHookUrl,
      platformName: 'KiyuMart',
    }),
  });
  const patchText = await patch.text();
  if (patch.status !== 200) throw new Error(`PATCH /api/settings returned ${patch.status}: ${patchText.slice(0, 200)}`);
  const patchLeaks = leaks(patchText);
  if (patchLeaks.length) throw new Error(`PATCH response leaked: ${patchLeaks.join(', ')}`);
  for (const key of ['smtpPass', 'geminiApiKey', 'sentryAuthToken', 'googleCredentialsJson', 'renderDeployHookUrl'] as const) {
    if (stored[key] !== SECRETS[key]) throw new Error(`Saving the masked form overwrote ${key} (now ${JSON.stringify(lastUpdate?.[key])})`);
  }

  const encryptionKey = process.env.SETTINGS_ENCRYPTION_KEY;
  delete process.env.SETTINGS_ENCRYPTION_KEY;
  try {
    const newKeyResponse = await fetch(base + '/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ geminiApiKey: 'new-gemini-secret' }),
    });
    if (newKeyResponse.status !== 503 || stored.geminiApiKey !== SECRETS.geminiApiKey) {
      throw new Error('A new Gemini key was stored without settings encryption being configured');
    }
  } finally {
    if (encryptionKey === undefined) delete process.env.SETTINGS_ENCRYPTION_KEY;
    else process.env.SETTINGS_ENCRYPTION_KEY = encryptionKey;
  }

  const originalFetch = globalThis.fetch;
  const renderRequests: Array<{ url: string; method: string; body?: any }> = [];
  const firstPage = Array.from({ length: 100 }, (_, index) => ({
    envVar: { key: `EXISTING_${index}`, value: `value-${index}` },
    cursor: `cursor-${index}`,
  }));
  firstPage[firstPage.length - 1].cursor = 'next-page';
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (!url.startsWith('https://api.render.com/v1/')) return originalFetch(input, init);

    const method = init?.method || 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    renderRequests.push({ url, method, body });
    if (method === 'GET') {
      const cursor = new URL(url).searchParams.get('cursor');
      return new Response(JSON.stringify(cursor
        ? [{ envVar: { key: 'SETTINGS_ENCRYPTION_KEY', value: 'old-key' }, cursor: 'last-page' }]
        : firstPage), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (method === 'PUT') {
      return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (method === 'POST') {
      return new Response(JSON.stringify({ id: 'deploy-1' }), { status: 201, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response('Unexpected Render request', { status: 405 });
  };
  try {
    const renderPush = await fetch(base + '/api/admin/push-to-render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        renderApiKey: 'render-test-key',
        renderServiceId: 'srv-test',
        envKey: 'SETTINGS_ENCRYPTION_KEY',
        envValue: 'new-encryption-key',
      }),
    });
    if (renderPush.status !== 200) {
      throw new Error(`Render environment update returned ${renderPush.status}: ${await renderPush.text()}`);
    }
    const getRequests = renderRequests.filter((request) => request.method === 'GET');
    const putRequest = renderRequests.find((request) => request.method === 'PUT');
    if (getRequests.length !== 2 || !getRequests[1].url.includes('cursor=next-page')) {
      throw new Error('Render environment update did not fetch every page');
    }
    if (!Array.isArray(putRequest?.body) || putRequest.body.length !== 101) {
      throw new Error('Render environment update did not preserve all existing variables');
    }
    if (putRequest.body.some((envVar: any) => typeof envVar.key !== 'string' || !envVar.key)) {
      throw new Error('Render environment update submitted an environment variable without a key');
    }
    if (putRequest.body.filter((envVar: any) => envVar.key === 'SETTINGS_ENCRYPTION_KEY').length !== 1 ||
        putRequest.body.find((envVar: any) => envVar.key === 'SETTINGS_ENCRYPTION_KEY')?.value !== 'new-encryption-key') {
      throw new Error('Render environment update did not correctly replace SETTINGS_ENCRYPTION_KEY');
    }
  } finally {
    globalThis.fetch = originalFetch;
  }

  console.log('✅ platform-settings-secrets.test passed');
  server.close(() => process.exit(0));
}

run().catch((err) => { console.error('❌ platform-settings-secrets.test failed', err); process.exit(1); });
