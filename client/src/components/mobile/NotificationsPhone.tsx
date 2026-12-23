/**
 * Notifications v2 on phones (approved 6 Dec 2026) for staff pages: unread rows
 * coloured, a picture or icon per notice, filter pills, Today / Earlier,
 * swipe left to delete. Same look as the seller and shopper notifications.
 */
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MobileSellerShell, Pills, Spinner, EmptyState, Ico, MI, MTEAL, sellerPalette, shortWhen } from "@/components/mobile/MobileSellerShell";
import { SwipeableRow } from "@/components/mobile/SwipeableRow";

export type PhoneNotice = { id: string; type: string; title: string; message: string; isRead: boolean; createdAt: string; metadata?: any };

export function NotificationsPhone({ notifications, isLoading, filters, kindOf, onOpen, canOpen, onMarkRead, onMarkAll, onDelete, testId }: {
  notifications: PhoneNotice[];
  isLoading: boolean;
  filters: { value: string; label: string }[];
  kindOf: (n: PhoneNotice) => string;
  onOpen: (n: PhoneNotice) => void;
  canOpen?: (n: PhoneNotice) => boolean;
  onMarkRead: (id: string) => void;
  onMarkAll: () => void;
  onDelete: (id: string) => void;
  testId?: string;
}) {
  const p = sellerPalette();
  const [filter, setFilter] = useState("all");
  const [selectedNotification, setSelectedNotification] = useState<PhoneNotice | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const iconFor = (type: string) => ({ order: MI.package, product: MI.bag, delivery: MI.truck, message: MI.message, payout: MI.wallet, payment: MI.wallet, review: MI.star, coupon: MI.tag, user: MI.store, system: MI.bell } as Record<string, any>)[type] || MI.bell;
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const list = notifications.filter((n) => filter === "all" ? true : filter === "unread" ? !n.isRead : kindOf(n) === filter);
  const openPreview = useCallback((notification: PhoneNotice) => {
    setSelectedNotification(notification);
    setPreviewOpen(true);
    if (!notification.isRead) onMarkRead(notification.id);
  }, [onMarkRead]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const previewId = url.searchParams.get("previewNotification");
    if (!previewId || isLoading) return;
    const notification = notifications.find((item) => item.id === previewId);
    if (notification) openPreview(notification);
    url.searchParams.delete("previewNotification");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, [isLoading, notifications, openPreview]);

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
                    <button type="button" onClick={() => openPreview(n)} data-testid={`phone-notification-${n.id}`}
                      style={{ width: "100%", boxSizing: "border-box", display: "flex", alignItems: "flex-start", gap: 12, padding: "16px", border: n.isRead ? `1px solid ${p.line}` : `2px solid ${MTEAL}`, borderRadius: 16, background: n.isRead ? p.bg : unreadBg, textAlign: "left", color: p.ink, cursor: "pointer", fontFamily: "inherit" }}>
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
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{selectedNotification?.title || "Notification"}</DialogTitle>
            <DialogDescription className="sr-only">Notification preview</DialogDescription>
          </DialogHeader>
          {selectedNotification && (!canOpen || canOpen(selectedNotification)) && (
            <div className="space-y-4">
              {(() => {
                const metadata = selectedNotification.metadata || {};
                const image = metadata.productImage || metadata.image || metadata.imageUrl;
                const price = Number(metadata.productPrice);
                return (
                  <div className="space-y-3">
                    {image && <img src={image} alt="" className="max-h-56 w-full rounded-xl bg-muted object-contain" />}
                    {metadata.productName && <p className="font-semibold text-foreground">{metadata.productName}</p>}
                    {metadata.productPrice != null && (
                      <p className="text-sm font-semibold text-primary">
                        GHS {Number.isFinite(price) ? price.toFixed(2) : String(metadata.productPrice)}
                      </p>
                    )}
                  </div>
                );
              })()}
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{selectedNotification.message}</p>
              <p className="text-xs text-muted-foreground">{shortWhen(selectedNotification.createdAt)}</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewOpen(false)}>Close</Button>
            {selectedNotification && (
              <Button onClick={() => {
                const notification = selectedNotification;
                setPreviewOpen(false);
                onOpen(notification);
              }}>
                View details
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </MobileSellerShell>
  );
}

export default NotificationsPhone;
