/**
 * Relay (TURN) servers for in-app calls. Phones on mobile data usually can't
 * reach each other directly, so calls need a relay. Set ONE of these on the
 * server (never in the app):
 *   METERED_TURN_APP + METERED_TURN_API_KEY   (free Metered account, 20 GB/month)
 *   TURN_URLS (comma separated) + TURN_USERNAME + TURN_CREDENTIAL
 * Without either, calls fall back to Google STUN (works on most Wi-Fi only).
 */
type IceServer = { urls: string | string[]; username?: string; credential?: string };

const STUN: IceServer = { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] };
let cache: { at: number; servers: IceServer[] } | null = null;
const CACHE_MS = 60 * 60_000;

export function iceServersFromEnv(env: NodeJS.ProcessEnv = process.env): IceServer[] | null {
  const urls = String(env.TURN_URLS || "").split(",").map((u) => u.trim()).filter(Boolean);
  if (urls.length && env.TURN_USERNAME && env.TURN_CREDENTIAL) {
    return [STUN, { urls, username: env.TURN_USERNAME, credential: env.TURN_CREDENTIAL }];
  }
  return null;
}

export async function getIceServers(env: NodeJS.ProcessEnv = process.env, fetchImpl: typeof fetch = fetch): Promise<{ iceServers: IceServer[]; relay: boolean }> {
  const fixed = iceServersFromEnv(env);
  if (fixed) return { iceServers: fixed, relay: true };

  const app = String(env.METERED_TURN_APP || "").trim().replace(/\.metered\.live$/i, "");
  const key = String(env.METERED_TURN_API_KEY || "").trim();
  if (app && key && /^[a-z0-9-]+$/i.test(app)) {
    if (cache && Date.now() - cache.at < CACHE_MS) return { iceServers: cache.servers, relay: true };
    try {
      const res = await fetchImpl(`https://${app}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const list = (await res.json()) as IceServer[];
        if (Array.isArray(list) && list.length) {
          cache = { at: Date.now(), servers: [STUN, ...list] };
          return { iceServers: cache.servers, relay: true };
        }
      }
      console.warn("[calls] Metered TURN credentials request failed:", res.status);
    } catch (e: any) {
      console.warn("[calls] Metered TURN credentials request failed:", e?.message || e);
    }
    if (cache) return { iceServers: cache.servers, relay: true };
  }
  return { iceServers: [STUN], relay: false };
}

export function clearIceCacheForTests() { cache = null; }
