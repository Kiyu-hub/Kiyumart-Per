/**
 * Frontend URL Resolution Utility
 * Resolves the public frontend URL, preferring platform settings over the environment.
 */

import axios from 'axios';

const DEFAULT_LOCAL_URL = 'http://localhost:5173';
// Official live address (owner bought kiyumart.com, 6 Dec 2026). Used in
// production when neither Settings → Hosting nor FRONTEND_URL is set, and in
// place of the retired Netlify addresses below wherever those are still saved.
export const OFFICIAL_FRONTEND_URL = 'https://kiyumart.com';
const RETIRED_FRONTEND_HOSTS = new Set([
  'kiyumartofficial.netlify.app',
  'kiyumart1.netlify.app',
  'kiyumart.netlify.app',
  'www.kiyumart.com',
]);
/** An old saved address (Netlify, www) becomes the official https://kiyumart.com. */
export function officialFrontendUrl(url: string): string {
  const normalized = String(url || '').trim().replace(/\/$/, '');
  try {
    if (RETIRED_FRONTEND_HOSTS.has(new URL(normalized).host.toLowerCase())) return OFFICIAL_FRONTEND_URL;
  } catch { /* not a URL — leave as is */ }
  return normalized;
}
const DEFAULT_URL = process.env.NODE_ENV === 'production' ? OFFICIAL_FRONTEND_URL : DEFAULT_LOCAL_URL;
const ENV_FRONTEND_URL = officialFrontendUrl(process.env.FRONTEND_URL || '');
const URL_CACHE = {
  url: null as string | null,
  source: null as 'env' | 'db' | 'cache' | null,
  timestamp: 0,
  cacheDuration: 60000, // 1 minute cache
};

function getUrlHost(value: string): string | null {
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return null;
  }
}

function isValidFrontendUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (parsed.protocol === "https:" || parsed.protocol === "http:") && !!parsed.host;
  } catch {
    return false;
  }
}

export function isBackendLikeUrl(url: string): boolean {
  const host = getUrlHost(String(url || "").trim());
  if (!host) return false;

  const knownBackendHosts = new Set([
    "localhost:5000",
    "127.0.0.1:5000",
    "localhost:5001",
    "127.0.0.1:5001",
    "kiyumart-api.onrender.com",
  ]);
  if (knownBackendHosts.has(host)) return true;

  const renderHosts = [process.env.RENDER_EXTERNAL_URL, process.env.RENDER_EXTERNAL_HOSTNAME]
    .filter((value): value is string => !!value)
    .map((value) => getUrlHost(value.startsWith("http") ? value : `https://${value}`))
    .filter((value): value is string => !!value);
  return renderHosts.includes(host);
}

export function buildPaymentCallbackUrl(frontendUrl: string): string {
  const normalized = officialFrontendUrl(frontendUrl);
  if (!isValidFrontendUrl(normalized) || isBackendLikeUrl(normalized)) {
    throw new Error("Payment callback URL must use the configured public frontend host");
  }
  return `${normalized.replace(/\/+$/, "")}/payment/verify`;
}

async function checkUrlAccessibility(url: string): Promise<boolean> {
  if (!url) return false;

  try {
    await axios.head(url, {
      timeout: 5000,
      validateStatus: (status: number) => status < 500, // Treat 4xx as accessible
    });
    return true;
  } catch (error) {
    // URL is not accessible
    return false;
  }
}

/**
 * Get the public frontend URL with automatic fallback.
 * - Uses the database setting when it is a valid, non-backend URL
 * - Otherwise validates FRONTEND_URL from the environment
 * - Falls back to the official production domain or localhost in development
 * - Caches result for 1 minute to avoid repeated health checks
 */
export async function getValidFrontendUrl(): Promise<string> {
  const now = Date.now();

  // Return cached result if still valid
  const cachedUrl = URL_CACHE.url;
  if (cachedUrl && now - URL_CACHE.timestamp < URL_CACHE.cacheDuration) {
    return cachedUrl;
  }

  // 1) Try DB-configured value (platform settings) — trusted without HTTP check
  try {
    const { storage } = await import('./storage');
    const settings = await storage.getPlatformSettings();
    const dbUrl = (settings as any).frontendUrl || '';
    if (dbUrl) {
      const normalized = officialFrontendUrl(dbUrl);
      if (isBackendLikeUrl(normalized)) {
        console.warn(`[FRONTEND_URL] Ignoring DB-configured frontendUrl because it points to the backend: ${normalized}`);
      } else if (!isValidFrontendUrl(normalized)) {
        console.warn('[FRONTEND_URL] Ignoring invalid DB-configured frontendUrl');
      } else {
        URL_CACHE.url = normalized;
        URL_CACHE.source = 'db';
        URL_CACHE.timestamp = now;
        console.log(`[FRONTEND_URL] Using DB-configured URL: ${URL_CACHE.url}`);
        return normalized;
      }
    }
  } catch (err) {
    // If storage is unavailable, continue to env fallback
    console.warn('[FRONTEND_URL] Could not read DB-configured frontendUrl:', (err as any)?.message || String(err));
  }

  // 2) Try environment FRONTEND_URL
  if (ENV_FRONTEND_URL && isValidFrontendUrl(ENV_FRONTEND_URL) && !isBackendLikeUrl(ENV_FRONTEND_URL)) {
    const normalized = ENV_FRONTEND_URL.replace(/\/$/, '');
    const isAccessible = await checkUrlAccessibility(normalized);
    if (isAccessible) {
      URL_CACHE.url = normalized;
      URL_CACHE.source = 'env';
      URL_CACHE.timestamp = now;
      console.log(`[FRONTEND_URL] Using environment URL: ${URL_CACHE.url}`);
      return normalized;
    }
    console.warn(`[FRONTEND_URL] Environment URL (${ENV_FRONTEND_URL}) is not accessible, using the default frontend URL`);
  }

  // 3) Fallback: official address in production, localhost in development
  URL_CACHE.url = DEFAULT_URL;
  URL_CACHE.source = 'cache';
  URL_CACHE.timestamp = now;
  console.log(`[FRONTEND_URL] Using fallback: ${DEFAULT_URL}`);
  return DEFAULT_URL;
}

/**
 * Get the public frontend URL synchronously when a cached value is needed.
 * The request host is only a local fallback; API service origins are rejected.
 */
export function getFrontendUrlSync(requestHost?: string): string {
  // If cache is still valid, use it
  const cachedUrl = URL_CACHE.url;
  if (
    cachedUrl &&
    Date.now() - URL_CACHE.timestamp < URL_CACHE.cacheDuration &&
    isValidFrontendUrl(cachedUrl) &&
    !isBackendLikeUrl(cachedUrl)
  ) {
    return cachedUrl;
  }

  // Fall back to environment variable if present
  if (isValidFrontendUrl(ENV_FRONTEND_URL) && !isBackendLikeUrl(ENV_FRONTEND_URL)) {
    return ENV_FRONTEND_URL.replace(/\/$/, '');
  }

  // Use request host if provided
  const normalizedRequestHost = String(requestHost || "").replace(/\/+$/, "");
  if (isValidFrontendUrl(normalizedRequestHost) && !isBackendLikeUrl(normalizedRequestHost)) {
    return normalizedRequestHost;
  }

  // Final fallback
  return DEFAULT_URL;
}

/**
 * Validate and set frontend URL on server startup
 */
export async function validateFrontendUrlOnStartup(): Promise<string> {
  console.log('[STARTUP] Validating FRONTEND_URL...');

  const validUrl = await getValidFrontendUrl();
  console.log(`[STARTUP] Frontend URL resolved to: ${validUrl}`);

  return validUrl;
}

/**
 * Clear the URL cache to force re-validation on next check
 */
export function clearFrontendUrlCache(): void {
  URL_CACHE.url = null;
  URL_CACHE.timestamp = 0;
  console.log('[FRONTEND_URL] Cache cleared, will re-validate on next request');
}
