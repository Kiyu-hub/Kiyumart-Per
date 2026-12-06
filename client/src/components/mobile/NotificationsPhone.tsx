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
        <>
          {groups.map((g) => (
            <div key={g.label}>
              <div style={{ padding: "14px 20px 6px", fontSize: 13, fontWeight: 600, color: p.faint }}>{g.label}</div>
              {g.items.map((n, i) => {
                const pic = pictureOf(n);
                return (
                  <SwipeableRow key={n.id} rightAction={{ label: "Delete", color: "destructive", icon: <Ico d={MI.trash} size={18} />, onPress: () => onDelete(n.id) }}>
                    <button type="button" onClick={() => onOpen(n)}
                      style={{ width: "100%", display: "flex", gap: 14, padding: "14px 20px", border: "none", borderBottom: i === g.items.length - 1 ? "none" : `1px solid ${p.line}`, background: n.isRead ? p.bg : unreadBg, textAlign: "left", color: p.ink, cursor: "pointer", fontFamily: "inherit" }}>
                      {pic
                        ? <img src={pic} alt="" style={{ width: 46, height: 46, borderRadius: 12, objectFit: "cover", flexShrink: 0 }} />
                        : <span style={{ width: 46, height: 46, display: "grid", placeItems: "center", flexShrink: 0 }}><Ico d={iconFor(n.type)} size={24} /></span>}
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                          <span style={{ fontSize: 15, fontWeight: n.isRead ? 500 : 700 }}>{n.title}</span>
                          <span style={{ fontSize: 12, whiteSpace: "nowrap", color: n.isRead ? p.faint : MTEAL, fontWeight: n.isRead ? 400 : 700 }}>{shortWhen(n.createdAt)}</span>
                        </span>
                        <span style={{ display: "block", fontSize: 13.5, color: n.isRead ? p.soft : p.ink, marginTop: 3, lineHeight: 1.45 }}>{n.message}</span>
                      </span>
                      {!n.isRead && <span aria-label="Unread" style={{ width: 9, height: 9, borderRadius: 5, background: MTEAL, marginTop: 6, flexShrink: 0 }} />}
                    </button>
                  </SwipeableRow>
                );
              })}
            </div>
          ))}
          <div style={{ textAlign: "center", marginTop: 16, fontSize: 13, color: p.soft }}>Swipe left on a notification to delete it.</div>
        </>
      )}
    </MobileSellerShell>
  );
}

export default NotificationsPhone;
