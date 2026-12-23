/**
 * Phone and browser notifications that arrive even when KiyuMart is closed
 * (Web Push). Used for new messages, incoming calls and every in-app notice.
 *
 * Keys: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY from the environment when set;
 * otherwise a pair is made once and kept in the database (private key
 * encrypted with SETTINGS_ENCRYPTION_KEY), so it survives restarts.
 */
import webpush from "web-push";
import { sql } from "drizzle-orm";
import { db } from "../db";
import { encryptField, decryptField } from "./utils/sensitiveEncrypt";
import { CALL_RING_TIMEOUT_MS } from "@shared/callTiming";

export interface PushPayload {
  title: string;
  body: string;
  /** Page to open when tapped. */
  url?: string;
  /** Same tag replaces the earlier notice on the device (no piles of duplicates). */
  tag?: string;
  /** "call" rings and stays on screen until answered or dismissed. */
  kind?: "message" | "call" | "notice";
  icon?: string;
}

let ready: Promise<{ publicKey: string } | null> | null = null;

async function ensureTables() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id VARCHAR PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id VARCHAR NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      last_used_at TIMESTAMP DEFAULT NOW()
    )
  `);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions(user_id)`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS app_secrets (
      name TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);
}

async function loadKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  if (envPublic && envPrivate) return { publicKey: envPublic, privateKey: envPrivate };

  const rows: any = await db.execute(sql`SELECT value FROM app_secrets WHERE name = 'web_push_vapid'`);
  const row = (rows?.rows ?? rows)?.[0];
  if (row?.value) {
    try {
      const parsed = JSON.parse(decryptField(String(row.value)) || "{}");
      if (parsed.publicKey && parsed.privateKey) return parsed;
    } catch { /* make a new pair below */ }
  }
  const keys = webpush.generateVAPIDKeys();
  await db.execute(sql`
    INSERT INTO app_secrets (name, value) VALUES ('web_push_vapid', ${encryptField(JSON.stringify(keys))})
    ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value
  `);
  return keys;
}

export function initWebPush(): Promise<{ publicKey: string } | null> {
  if (!ready) {
    ready = (async () => {
      try {
        await ensureTables();
        const keys = await loadKeys();
        const contact = process.env.VAPID_CONTACT || "mailto:support@kiyumart.com";
        webpush.setVapidDetails(contact, keys.publicKey, keys.privateKey);
        return { publicKey: keys.publicKey };
      } catch (error: any) {
        console.error("[PUSH] Could not start phone notifications:", error?.message || error);
        ready = null; // try again next time
        return null;
      }
    })();
  }
  return ready;
}

export async function getPushPublicKey(): Promise<string | null> {
  return (await initWebPush())?.publicKey ?? null;
}

export async function savePushSubscription(userId: string, sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }, userAgent?: string) {
  const endpoint = String(sub?.endpoint || "");
  const p256dh = String(sub?.keys?.p256dh || "");
  const auth = String(sub?.keys?.auth || "");
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !p256dh || !auth) throw new Error("Invalid subscription");
  await initWebPush();
  await db.execute(sql`
    INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
    VALUES (${userId}, ${endpoint}, ${p256dh}, ${auth}, ${String(userAgent || "").slice(0, 300)})
    ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh,
      auth = EXCLUDED.auth, user_agent = EXCLUDED.user_agent, last_used_at = NOW()
  `);
}

export async function removePushSubscription(userId: string, endpoint: string) {
  await initWebPush();
  await db.execute(sql`DELETE FROM push_subscriptions WHERE user_id = ${userId} AND endpoint = ${String(endpoint || "")}`);
}

/** Sends to every device the person allowed. Never throws. */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<number> {
  if (!userId || process.env.NODE_ENV === "test") return 0;
  try {
    if (!(await initWebPush())) return 0;
    const result: any = await db.execute(sql`SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ${userId} LIMIT 10`);
    const subs: any[] = result?.rows ?? result ?? [];
    if (!subs.length) return 0;
    const body = JSON.stringify({
      title: String(payload.title || "KiyuMart").slice(0, 120),
      body: String(payload.body || "").slice(0, 240),
      url: payload.url && payload.url.startsWith("/") ? payload.url : "/",
      tag: payload.tag,
      kind: payload.kind || "notice",
      icon: payload.icon,
    });
    let sent = 0;
    await Promise.all(subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          body,
          { TTL: payload.kind === "call" ? Math.ceil(CALL_RING_TIMEOUT_MS / 1000) : 60 * 60 * 24, urgency: payload.kind === "call" || payload.kind === "message" ? "high" : "normal" },
        );
        sent++;
      } catch (error: any) {
        const code = Number(error?.statusCode || 0);
        if (code === 404 || code === 410) {
          await db.execute(sql`DELETE FROM push_subscriptions WHERE id = ${s.id}`).catch(() => undefined);
        } else {
          console.error("[PUSH] Delivery failed:", { statusCode: code || null, message: error?.message || "Unknown push delivery error" });
        }
      }
    }));
    return sent;
  } catch (error: any) {
    console.error("[PUSH] Send failed:", error?.message || error);
    return 0;
  }
}

export async function sendPushToUsers(userIds: string[], payload: PushPayload) {
  await Promise.all(Array.from(new Set(userIds.filter(Boolean))).map((id) => sendPushToUser(id, payload)));
}
