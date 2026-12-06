import { useState } from "react";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { SwipeableRow } from "@/components/mobile/SwipeableRow";
import type { IconSource } from "@/components/mobile/MobileSellerDrawer";
import { MobileSellerShell, Pills, EmptyState, Spinner, Ico, MI, MTEAL, sellerPalette, shortWhen } from "@/components/mobile/MobileSellerShell";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Loader2, Bell, Check, Trash2, ExternalLink, Package, ShoppingCart, MessageSquare, AlertCircle, Tag, Truck } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { formatDistanceToNow } from "date-fns";

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
  metadata?: Record<string, any>;
}

export default function SellerNotifications() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [selectedNotification, setSelectedNotification] = useState<Notification | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const { isMobile } = useMobileDevice();
  const [phoneFilter, setPhoneFilter] = useState<"all" | "unread" | "orders" | "payments" | "messages">("all");

  const { data: notifications = [], isLoading } = useQuery<Notification[]>({
    queryKey: ["/api/notifications", user?.id],
    queryFn: async () => {
      const res = await fetch("/api/notifications?limit=500", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch notifications");
      return res.json();
    },
    enabled: !!user,
  });

  const markAsReadMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("PATCH", `/api/notifications/${id}/read`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  const deleteNotificationMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/notifications/${id}`);
    },
    onSuccess: () => {
      toast({ title: "Notification deleted" });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("PATCH", "/api/notifications/mark-all-read");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  const getTypeColor = (type: string) => {
    switch (type) {
      case "order": return "bg-blue-500";
      case "product": return "bg-primary";
      case "payment": return "bg-green-500";
      case "payout": return "bg-emerald-500";
      case "delivery": return "bg-purple-500";
      case "message": return "bg-teal-500";
      case "system": return "bg-orange-500";
      case "alert": return "bg-red-500";
      default: return "bg-gray-500";
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case "order": return <ShoppingCart className="h-4 w-4" />;
      case "product": return <Package className="h-4 w-4" />;
      case "delivery": return <Truck className="h-4 w-4" />;
      case "message": return <MessageSquare className="h-4 w-4" />;
      case "system": return <AlertCircle className="h-4 w-4" />;
      case "payout": return <Tag className="h-4 w-4" />;
      default: return <Bell className="h-4 w-4" />;
    }
  };

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.isRead) {
      markAsReadMutation.mutate(notification.id);
    }
    setSelectedNotification(notification);
    setDialogOpen(true);
  };

  const handleAction = () => {
    if (!selectedNotification) return;
    setDialogOpen(false);
    openTarget(selectedNotification);
  };

  // Opens the page a notification is about (same routes on desktop and phone).
  const openTarget = (notification: Notification) => {
    const { metadata, type } = notification;

    switch (type) {
      case "order":
        if (metadata?.orderId) {
          navigate(`/seller/orders/${encodeURIComponent(String(metadata.orderId))}?context=seller`);
        } else if (metadata?.link) {
          navigate(metadata.link);
        } else {
          navigate("/seller/orders");
        }
        break;
      case "product":
        if (metadata?.productId) {
          navigate(`/seller/products?productId=${encodeURIComponent(String(metadata.productId))}`);
        } else if (metadata?.link) {
          navigate(metadata.link);
        } else {
          navigate("/seller/products");
        }
        break;
      case "message":
        // Navigate to messages with sender ID for direct chat
        if (metadata?.senderId) {
          navigate(`/seller/messages?userId=${metadata.senderId}`);
        } else if (metadata?.conversationId) {
          navigate(`/seller/messages?conversationId=${encodeURIComponent(String(metadata.conversationId))}`);
        } else if (metadata?.link) {
          navigate(metadata.link);
        } else {
          navigate("/seller/messages");
        }
        break;
      case "user":
      case "system":
        if (metadata?.promotionApplicationId) {
          navigate(`/seller/promotions?applicationId=${encodeURIComponent(String(metadata.promotionApplicationId))}`);
        } else if (metadata?.productId) {
          navigate(`/seller/products?productId=${encodeURIComponent(String(metadata.productId))}`);
        } else if (metadata?.orderId) {
          navigate(`/seller/orders/${encodeURIComponent(String(metadata.orderId))}?context=seller`);
        } else if (metadata?.link) {
          navigate(metadata.link);
        }
        break;
      case "payout":
        navigate("/seller/payouts");
        break;
      default:
        if (metadata?.productId) {
          navigate(`/seller/products?productId=${encodeURIComponent(String(metadata.productId))}`);
        } else if (metadata?.orderId) {
          navigate(`/seller/orders/${encodeURIComponent(String(metadata.orderId))}?context=seller`);
        } else if (metadata?.promotionApplicationId) {
          navigate(`/seller/promotions?applicationId=${encodeURIComponent(String(metadata.promotionApplicationId))}`);
        } else if (metadata?.link) {
          navigate(metadata.link);
        }
        break;
    }
  };

  // ── Phone layout (approved Notifications v2, 6 Dec 2026): unread rows coloured, filters ──
  if (isMobile) {
    const p = sellerPalette();
    const iconFor = (type: string) => ({ order: MI.package, product: MI.bag, delivery: MI.truck, message: MI.message, payout: MI.wallet, payment: MI.wallet, review: MI.star, coupon: MI.tag } as Record<string, IconSource>)[type] || MI.bell;
    const kindOf = (n: Notification) => {
      const t = String(n.type || "").toLowerCase();
      if (["order", "delivery", "product"].includes(t)) return "orders";
      if (["payout", "payment", "wallet"].includes(t)) return "payments";
      if (["message", "chat", "support"].includes(t)) return "messages";
      return "other";
    };
    const unreadCount = notifications.filter((n) => !n.isRead).length;
    const list = notifications.filter((n) =>
      phoneFilter === "all" ? true : phoneFilter === "unread" ? !n.isRead : kindOf(n) === phoneFilter);
    const today = new Date().toDateString();
    const groups = [
      { label: "Today", items: list.filter((n) => new Date(n.createdAt).toDateString() === today) },
      { label: "Earlier", items: list.filter((n) => new Date(n.createdAt).toDateString() !== today) },
    ].filter((g) => g.items.length > 0);
    const open = (n: Notification) => {
      if (!n.isRead) markAsReadMutation.mutate(n.id);
      setSelectedNotification(n);
      openTarget(n);
    };
    const unreadBg = p.dark ? "#10302C" : "#EEF6F5";
    const pictureOf = (n: Notification) => {
      const m: any = n.metadata || {};
      return m.productImage || m.image || m.imageUrl || null;
    };
    return (
      <MobileSellerShell title="Notifications" testId="m-seller-notifications">
        <Pills items={[
          { value: "all", label: "All" },
          { value: "unread", label: "Unread", count: unreadCount },
          { value: "orders", label: "Orders" },
          { value: "payments", label: "Payments" },
          { value: "messages", label: "Messages" },
        ]} value={phoneFilter} onChange={setPhoneFilter} />
        {notifications.length > 0 && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 20px 4px", minHeight: 24 }}>
            <span style={{ fontSize: 13, color: p.soft }}>{unreadCount ? `${unreadCount} unread` : "All read"}</span>
            {unreadCount > 0 && (
              <button type="button" onClick={() => markAllAsReadMutation.mutate()} data-testid="m-notif-read-all"
                style={{ border: "none", background: "transparent", color: MTEAL, font: "700 14px inherit", fontFamily: "inherit", cursor: "pointer", padding: 0 }}>Mark all as read</button>
            )}
          </div>
        )}
        {isLoading ? <Spinner /> : list.length === 0 ? (
          <EmptyState icon={MI.bell} title={phoneFilter === "all" ? "No notifications" : "Nothing here"} text={phoneFilter === "all" ? "You're all caught up." : undefined} />
        ) : (
          <>
            {groups.map((g) => (
              <div key={g.label}>
                <div style={{ padding: "14px 20px 6px", fontSize: 13, fontWeight: 600, color: p.faint }}>{g.label}</div>
                {g.items.map((n, i) => {
                  const pic = pictureOf(n);
                  return (
                    <SwipeableRow key={n.id} rightAction={{ label: "Delete", color: "destructive", icon: <Ico d={MI.trash} size={18} />, onPress: () => deleteNotificationMutation.mutate(n.id) }}>
                      <button type="button" onClick={() => open(n)} data-testid={`m-notif-${n.id}`}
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

  return (
    <DashboardLayout role="seller">
      <div className="p-6">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-3xl font-bold" data-testid="text-page-title">Notifications</h1>
            <p className="text-muted-foreground">Stay updated with your store activities</p>
          </div>
          {notifications.some(n => !n.isRead) && (
            <Button
              variant="outline"
              onClick={() => markAllAsReadMutation.mutate()}
              data-testid="button-mark-all-read"
            >
              <Check className="h-4 w-4 mr-2" />
              Mark All as Read
            </Button>
          )}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : notifications.length === 0 ? (
          <Card className="p-12">
            <div className="text-center">
              <Bell className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">No notifications</h3>
              <p className="text-muted-foreground">You're all caught up!</p>
            </div>
          </Card>
        ) : (
          <div className="space-y-3">
            {notifications.map((notification) => (
              <Card
                key={notification.id}
                className={`p-4 cursor-pointer hover:shadow-md hover:bg-emerald-500/10 transition-all ${!notification.isRead ? "border-l-4 border-l-emerald-500 bg-emerald-500/5" : ""}`}
                onClick={() => handleNotificationClick(notification)}
                data-testid={`card-notification-${notification.id}`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 flex-1">
                    <div className={`p-2 rounded-full ${getTypeColor(notification.type)} text-white shrink-0`}>
                      {getIcon(notification.type)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h3 className={`font-semibold ${!notification.isRead ? "text-foreground" : "text-muted-foreground"}`}>
                          {notification.title}
                        </h3>
                        {!notification.isRead && (
                          <Badge className="text-xs bg-emerald-500 text-white">New</Badge>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground mb-2 line-clamp-2">{notification.message}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {!notification.isRead && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 hover:bg-emerald-500/15 hover:text-emerald-600"
                        onClick={() => markAsReadMutation.mutate(notification.id)}
                        data-testid={`button-mark-read-${notification.id}`}
                        title="Mark as read"
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => deleteNotificationMutation.mutate(notification.id)}
                      data-testid={`button-delete-${notification.id}`}
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Notification Detail Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selectedNotification && (
                <>
                  <span className={`p-1.5 rounded-full ${getTypeColor(selectedNotification.type)} text-white`}>
                    {getIcon(selectedNotification.type)}
                  </span>
                  <span className="capitalize">{selectedNotification.type} Notification</span>
                </>
              )}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Notification details
            </DialogDescription>
          </DialogHeader>
          
          {selectedNotification && (
            <div className="space-y-4">
              <div>
                <h4 className="font-semibold text-base">{selectedNotification.title}</h4>
                <p className="text-sm text-muted-foreground mt-2 whitespace-pre-wrap">
                  {selectedNotification.message}
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Badge className={`text-xs text-white ${getTypeColor(selectedNotification.type)}`}>
                  {selectedNotification.type}
                </Badge>
                <span>•</span>
                <span>{formatDistanceToNow(new Date(selectedNotification.createdAt), { addSuffix: true })}</span>
                {selectedNotification.isRead && (
                  <>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Check className="h-3 w-3" /> Read
                    </span>
                  </>
                )}
              </div>

              <div className="flex justify-between gap-2 pt-4 border-t">
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    if (selectedNotification) {
                      deleteNotificationMutation.mutate(selectedNotification.id);
                      setDialogOpen(false);
                    }
                  }}
                  data-testid="button-delete-notification"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </Button>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setDialogOpen(false)}
                  >
                    Close
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleAction}
                    data-testid="button-go-to-action"
                  >
                    View Details
                    <ExternalLink className="h-3 w-3 ml-2" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
