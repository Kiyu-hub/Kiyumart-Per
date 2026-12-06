/**
 * One shared query for the unread-notification count.
 *
 * Several screens (header bell, sidebars, phone home, phone profile, seller
 * drawer) show this number. They must all use this same query: if one of them
 * stores the raw `{ count }` reply under the shared key, any screen that shows
 * the number crashes with React error #31 ("object with keys {count}").
 */
export const unreadCountKey = (userId?: string | null) => ["/api/notifications/unread-count", userId || "anonymous"] as const;

/** Turns any reply shape (number, { count }, junk) into a safe whole number. */
export function toUnreadCount(value: unknown): number {
  const raw = typeof value === "object" && value !== null ? (value as { count?: unknown }).count : value;
  const n = Number(raw ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export async function fetchUnreadCount(): Promise<number> {
  try {
    const res = await fetch("/api/notifications/unread-count", { credentials: "include", cache: "no-store" });
    if (!res.ok) return 0;
    return toUnreadCount(await res.json());
  } catch {
    return 0;
  }
}

export function unreadCountQuery(userId?: string | null, enabled = true) {
  return {
    queryKey: unreadCountKey(userId),
    queryFn: fetchUnreadCount,
    enabled: Boolean(userId) && enabled,
    // Even if an older cached value has the wrong shape, hand screens a number.
    select: toUnreadCount,
  };
}
