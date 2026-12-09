/**
 * Notifications v2 on phones (approved 6 Dec 2026) for staff pages: unread rows
 * coloured, a picture or icon per notice, filter pills, Today / Earlier,
 * swipe left to delete. Same look as the seller and shopper notifications.
 */
import { useState } from "react";
import { MobileSellerShell, Pills, Spinner, EmptyState, Ico, MI, MTEAL, sellerPalette, shortWhen } from "@/components/mobile/MobileSellerShell";
import { SwipeableRow } from "@/components/mobile/SwipeableRow";

export type PhoneNotice = { id: string; type: string; title: string; message: string; isRead: boolean; createdAt: string; metadata?: any };

export function NotificationsPhone({ notifications, isLoading, filters, kindOf, onOpen, onMarkAll, onDelete, testId }: {
  notifications: PhoneNotice[];
  isLoading: boolean;
  filters: { value: string; label: string }[];
  kindOf: (n: PhoneNotice) => string;
  onOpen: (n: PhoneNotice) => void;
  onMarkAll: () => void;
  onDelete: (id: string) => void;
  testId?: string;
}) {
  const p = sellerPalette();
  const [filter, setFilter] = useState("all");
  const iconFor = (type: string) => ({ order: MI.package, product: MI.bag, delivery: MI.truck, message: MI.message, payout: MI.wallet, payment: MI.wallet, review: MI.star, coupon: MI.tag, user: MI.store, system: MI.bell } as Record<string, any>)[type] || MI.bell;
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const list = notifications.filter((n) => filter === "all" ? true : filter === "unread" ? !n.isRead : kindOf(n) === filter);
  const today = new Date().toDateString();
  const groups = [
    { label: "Today", items: list.filter((n) => new Date(n.createdAt).toDateString() === today) },
    { label: "Earlier", items: list.filter((n) => new Date(n.createdAt).toDateString() !== today) },
  ].filter((g) => g.items.length > 0);
  const unreadBg = p.dark ? "#10302C" : "#EEF6F5";
  const pictureOf = (n: PhoneNotice) => { const m: any = n.metadata || {}; return m.productImage || m.image || m.imageUrl || null; };

  return (
    <MobileSellerShell title="Notifications" testId={testId}>
      <Pills items={[{ value: "all", label: "All" }, { value: "unread", label: "Unread", count: unreadCount }, ...filters]} value={filter} onChange={setFilter} />
      {notifications.length > 0 && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 20px 4px", minHeight: 24 }}>
          <span style={{ fontSize: 13, color: p.soft }}>{unreadCount ? `${unreadCount} unread` : "All read"}</span>
          {unreadCount > 0 && (
            <button type="button" onClick={onMarkAll} style={{ border: "none", background: "transparent", color: MTEAL, fontWeight: 700, fontSize: 14, fontFamily: "inherit", cursor: "pointer", padding: 0 }}>Mark all as read</button>
          )}
        </div>
      )}
      {isLoading ? <Spinner /> : list.length === 0 ? (
        <EmptyState icon={MI.bell} title={filter === "all" ? "No notifications" : "Nothing here"} text={filter === "all" ? "You're all caught up." : undefined} />
      ) : (
        <div style={{ width: "calc(100% - 32px)", maxWidth: 560, margin: "0 auto" }}>
          {groups.map((g) => (
            <div key={g.label}>
              <div style={{ padding: "14px 4px 6px", fontSize: 13, fontWeight: 600, color: p.faint }}>{g.label}</div>
              {g.items.map((n) => {
                const pic = pictureOf(n);
                return (
                  <SwipeableRow key={n.id} className="mb-2 rounded-2xl" rightAction={{ label: "Delete", color: "destructive", icon: <Ico d={MI.trash} size={18} />, onPress: () => onDelete(n.id) }}>
                    <button type="button" onClick={() => onOpen(n)} data-testid={`phone-notification-${n.id}`}
                      style={{ width: "100%", boxSizing: "border-box", display: "flex", alignItems: "flex-start", gap: 12, padding: "16px", border: `1px solid ${n.isRead ? p.line : (p.dark ? "rgba(77,182,172,.35)" : "rgba(0,121,107,.22)")}`, borderLeft: n.isRead ? undefined : `3px solid ${MTEAL}`, borderRadius: 16, background: n.isRead ? p.bg : unreadBg, textAlign: "left", color: p.ink, cursor: "pointer", fontFamily: "inherit" }}>
                      {pic
                        ? <img src={pic} alt="" style={{ width: 42, height: 42, borderRadius: 12, objectFit: "cover", flexShrink: 0 }} />
                        : <span style={{ width: 42, height: 42, display: "grid", placeItems: "center", flexShrink: 0, color: n.isRead ? p.soft : MTEAL }}><Ico d={iconFor(n.type)} size={22} /></span>}
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 15, fontWeight: n.isRead ? 600 : 700, lineHeight: 1.4, overflowWrap: "anywhere" }}>{n.title}</span>
                        <span style={{ display: "-webkit-box", fontSize: 14, color: n.isRead ? p.soft : p.ink, marginTop: 6, lineHeight: 1.5, WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" }}>{n.message}</span>
                        <span style={{ display: "block", fontSize: 12, color: n.isRead ? p.faint : MTEAL, fontWeight: n.isRead ? 500 : 700, marginTop: 8 }}>{shortWhen(n.createdAt)}</span>
                      </span>
                      {!n.isRead && <span aria-label="Unread" style={{ width: 8, height: 8, borderRadius: 5, background: MTEAL, marginTop: 5, flexShrink: 0 }} />}
                    </button>
                  </SwipeableRow>
                );
              })}
            </div>
          ))}
          <div style={{ textAlign: "center", margin: "16px 0", fontSize: 13, color: p.soft }}>Swipe left on a notification to delete it.</div>
        </div>
      )}
    </MobileSellerShell>
  );
}

export default NotificationsPhone;
