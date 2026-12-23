import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import DashboardLayout from "@/components/DashboardLayout";
import ThemeToggle from "@/components/ThemeToggle";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Bell, Check, Trash2, ChevronLeft, Info, AlertCircle, CheckCircle } from "lucide-react";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { NotificationsPhone, type PhoneNotice } from "@/components/mobile/NotificationsPhone";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface Notification {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  metadata?: Record<string, any>;
}

export default function AgentNotifications() {
  const [, navigate] = useLocation();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const { isMobile } = useMobileDevice();
  const [selectedNotification, setSelectedNotification] = useState<Notification | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || user?.role !== "agent")) {
      navigate("/");
    }
  }, [isAuthenticated, authLoading, user, navigate]);

  const { data: notifications = [], isLoading } = useQuery<Notification[]>({
    queryKey: ["/api/notifications", user?.id],
    queryFn: async () => {
      const res = await fetch("/api/notifications?limit=500", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch notifications");
      return res.json();
    },
    enabled: isAuthenticated && user?.role === "agent",
  });

  const markAsReadMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("PATCH", `/api/notifications/${id}/read`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications", user?.id] });
    },
  });

  const deleteNotificationMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/notifications/${id}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications", user?.id] });
      toast({
        title: "Notification deleted",
        description: "The notification has been removed",
      });
    },
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("PATCH", "/api/notifications/mark-all-read", {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications", user?.id] });
      toast({
        title: "All marked as read",
        description: "All notifications have been marked as read",
      });
    },
  });

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.isRead) {
      markAsReadMutation.mutate(notification.id);
    }
    setSelectedNotification(notification);
    setPreviewOpen(true);
  };

  const openTarget = (notification: Notification) => {
    const metadata = notification.metadata || {};
    if (metadata.link) {
      navigate(metadata.link);
      return;
    }

    if (metadata.conversationId) {
      navigate(`/agent/tickets?conversationId=${encodeURIComponent(String(metadata.conversationId))}`);
      return;
    }

    if (metadata.orderId) {
      navigate(`/agent/tickets?orderId=${encodeURIComponent(String(metadata.orderId))}`);
      return;
    }

    if (metadata.productId) {
      navigate(`/product/${encodeURIComponent(String(metadata.productId))}`);
      return;
    }

    if (metadata.senderId) {
      navigate(`/agent/messages?userId=${encodeURIComponent(String(metadata.senderId))}`);
      return;
    }
  };

  const hasTarget = (notification: Notification) => {
    const metadata = notification.metadata || {};
    return Boolean(metadata.link || metadata.conversationId || metadata.orderId || metadata.productId || metadata.senderId);
  };

  useEffect(() => {
    if (isMobile || isLoading) return;
    const url = new URL(window.location.href);
    const previewId = url.searchParams.get("previewNotification");
    if (!previewId) return;
    const notification = notifications.find((item) => item.id === previewId);
    if (notification) {
      setSelectedNotification(notification);
      setPreviewOpen(true);
      if (!notification.isRead) markAsReadMutation.mutate(notification.id);
    }
    url.searchParams.delete("previewNotification");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, [isMobile, isLoading, notifications]);

  if (authLoading || !isAuthenticated || user?.role !== "agent") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" data-testid="loader-agent-notifications" />
      </div>
    );
  }

  // Phone: the same notifications page as everyone else (v2).
  if (isMobile) {
    const kindOf = (n: PhoneNotice) => {
      const m = n.metadata || {};
      if (m.conversationId || /ticket|support/i.test(`${n.type} ${n.title}`)) return "tickets";
      if (m.senderId || n.type === "message") return "messages";
      return "other";
    };
    return (
      <NotificationsPhone testId="m-agent-notifications" notifications={notifications as PhoneNotice[]} isLoading={isLoading}
        filters={[{ value: "tickets", label: "Tickets" }, { value: "messages", label: "Messages" }]}
        kindOf={kindOf}
        onOpen={(n) => openTarget(n as Notification)}
        canOpen={(n) => hasTarget(n as Notification)}
        onMarkRead={(id) => markAsReadMutation.mutate(id)}
        onMarkAll={() => markAllAsReadMutation.mutate()}
        onDelete={(id) => deleteNotificationMutation.mutate(id)} />
    );
  }

  const unreadNotifications = notifications.filter(n => !n.isRead);
  const readNotifications = notifications.filter(n => n.isRead);

  const getNotificationIcon = (type: string) => {
    switch(type) {
      case "info": return <Info className="h-5 w-5 text-blue-500" />;
      case "warning": return <AlertCircle className="h-5 w-5 text-yellow-500" />;
      case "success": return <CheckCircle className="h-5 w-5 text-green-500" />;
      default: return <Bell className="h-5 w-5 text-primary" />;
    }
  };

  const NotificationCard = ({ notification }: { notification: Notification }) => (
    <Card
      className={`${!notification.isRead ? "border-primary" : ""} cursor-pointer transition-colors hover:border-primary/30 hover:bg-primary/5`}
      data-testid={`notification-${notification.id}`}
      onClick={() => handleNotificationClick(notification)}
    >
      <CardContent className="p-4">
        <div className="flex items-start gap-4">
          <div className="mt-1">
            {getNotificationIcon(notification.type)}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-semibold">{notification.title}</h3>
              {!notification.isRead && (
                <Badge variant="default" className="text-xs">New</Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground mb-2">{notification.message}</p>
            <p className="text-xs text-muted-foreground">
              {new Date(notification.createdAt).toLocaleString()}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!notification.isRead && (
              <Button
                variant="ghost"
                size="icon"
                onClick={(e) => {
                  e.stopPropagation();
                  markAsReadMutation.mutate(notification.id);
                }}
                data-testid={`button-mark-read-${notification.id}`}
              >
                <Check className="h-4 w-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => {
                e.stopPropagation();
                deleteNotificationMutation.mutate(notification.id);
              }}
              data-testid={`button-delete-${notification.id}`}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <DashboardLayout role="agent" showBackButton>
      <div className="p-6">
            <Tabs defaultValue="unread" className="space-y-4">
              <TabsList>
                <TabsTrigger value="unread" data-testid="tab-unread">
                  Unread ({unreadNotifications.length})
                </TabsTrigger>
                <TabsTrigger value="read" data-testid="tab-read">
                  Read ({readNotifications.length})
                </TabsTrigger>
                <TabsTrigger value="all" data-testid="tab-all">
                  All ({notifications.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="unread" className="space-y-4">
                {isLoading ? (
                  <div className="flex justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  </div>
                ) : unreadNotifications.length === 0 ? (
                  <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12">
                      <Bell className="h-12 w-12 text-muted-foreground mb-4" />
                      <p className="text-muted-foreground">No unread notifications</p>
                    </CardContent>
                  </Card>
                ) : (
                  unreadNotifications.map(notification => (
                    <NotificationCard key={notification.id} notification={notification} />
                  ))
                )}
              </TabsContent>

              <TabsContent value="read" className="space-y-4">
                {isLoading ? (
                  <div className="flex justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  </div>
                ) : readNotifications.length === 0 ? (
                  <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12">
                      <Bell className="h-12 w-12 text-muted-foreground mb-4" />
                      <p className="text-muted-foreground">No read notifications</p>
                    </CardContent>
                  </Card>
                ) : (
                  readNotifications.map(notification => (
                    <NotificationCard key={notification.id} notification={notification} />
                  ))
                )}
              </TabsContent>

              <TabsContent value="all" className="space-y-4">
                {isLoading ? (
                  <div className="flex justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  </div>
                ) : notifications.length === 0 ? (
                  <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12">
                      <Bell className="h-12 w-12 text-muted-foreground mb-4" />
                      <p className="text-muted-foreground">No notifications</p>
                    </CardContent>
                  </Card>
                ) : (
                  notifications.map(notification => (
                    <NotificationCard key={notification.id} notification={notification} />
                  ))
                )}
              </TabsContent>
            </Tabs>
          </div>
          <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{selectedNotification?.title || "Notification"}</DialogTitle>
                <DialogDescription className="sr-only">Notification preview</DialogDescription>
              </DialogHeader>
              {selectedNotification && (
                <div className="space-y-4">
                  {(selectedNotification.metadata?.productImage || selectedNotification.metadata?.image || selectedNotification.metadata?.imageUrl) && (
                    <img
                      src={selectedNotification.metadata.productImage || selectedNotification.metadata.image || selectedNotification.metadata.imageUrl}
                      alt=""
                      className="max-h-56 w-full rounded-xl bg-muted object-contain"
                    />
                  )}
                  <p className="whitespace-pre-wrap text-sm text-foreground">{selectedNotification.message}</p>
                  <p className="text-xs text-muted-foreground">{new Date(selectedNotification.createdAt).toLocaleString()}</p>
                </div>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setPreviewOpen(false)}>Close</Button>
                {selectedNotification && hasTarget(selectedNotification) && (
                  <Button onClick={() => {
                    const notification = selectedNotification;
                    setPreviewOpen(false);
                    openTarget(notification);
                  }}>View details</Button>
                )}
              </DialogFooter>
            </DialogContent>
          </Dialog>
    </DashboardLayout>
  );
}
