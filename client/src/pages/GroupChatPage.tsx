import { useEffect, useRef, useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { fetchApiJson } from "@/lib/queryClient";
import DashboardLayout from "@/components/DashboardLayout";
import UserAvatar from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Send, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Socket } from "socket.io-client";
import { connectRealtime } from "@/lib/realtimeSocket";
import { useLocation } from "wouter";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { MobileAdminDrawer } from "@/components/mobile/MobileAdminDrawer";
import { MobileSellerDrawer } from "@/components/mobile/MobileSellerDrawer";
import { EmptyState, Spinner, Ico, MI, MF, MTEAL, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { useToast } from "@/hooks/use-toast";
import { getCustomerFacingRoleLabel } from "@/lib/roleLabels";

interface GroupMessage {
  id: string;
  groupName: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  senderProfileImage?: string | null;
  message: string;
  messageType: string;
  fileUrl?: string | null;
  createdAt: string;
}

const GROUP_LABELS: Record<string, string> = {
  staff:   "Staff Chat",
  sellers: "Seller Chat",
  riders:  "Rider Chat",
};

const ALLOWED_ROLES: Record<string, string[]> = {
  staff:   ["super_admin", "admin", "agent", "pickup_agent"],
  sellers: ["super_admin", "admin", "agent", "pickup_agent", "seller"],
  riders:  ["super_admin", "rider"],
};

function formatTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  if (isToday) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" }) + " " + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

interface GroupChatPageProps {
  group: "staff" | "sellers" | "riders";
}

export default function GroupChatPage({ group }: GroupChatPageProps) {
  const { user, isAuthenticated } = useAuth();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [text, setText] = useState("");
  const { isMobile } = useMobileDevice();
  const [phoneMenuOpen, setPhoneMenuOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);

  const role = user?.role as string;
  const dashRole = role as "admin" | "super_admin" | "seller" | "rider" | "agent" | "pickup_agent";

  // Redirect if role not allowed
  useEffect(() => {
    if (!isAuthenticated || !role) return;
    if (!ALLOWED_ROLES[group]?.includes(role)) {
      navigate("/");
    }
  }, [isAuthenticated, role, group, navigate]);

  const { data: messages = [], isLoading } = useQuery<GroupMessage[]>({
    queryKey: [`/api/group-chat/${group}/messages`],
    queryFn: () => fetchApiJson<GroupMessage[]>(`/api/group-chat/${group}/messages?limit=50`),
    enabled: isAuthenticated && !!ALLOWED_ROLES[group]?.includes(role),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  // Socket real-time
  useEffect(() => {
    if (!isAuthenticated) return;
    const socket = connectRealtime({ path: "/socket.io", withCredentials: true });
    socketRef.current = socket;

    socket.on("group_chat_message", (msg: GroupMessage) => {
      if (msg.groupName !== group) return;
      qc.setQueryData<GroupMessage[]>([`/api/group-chat/${group}/messages`], (prev = []) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [isAuthenticated, group, qc]);

  // Auto-scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const sendMutation = useMutation({
    mutationFn: (message: string) =>
      fetchApiJson<GroupMessage>(`/api/group-chat/${group}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      }),
    onSuccess: (msg: GroupMessage) => {
      qc.setQueryData<GroupMessage[]>([`/api/group-chat/${group}/messages`], (prev = []) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    },
    onError: (error, submittedMessage) => {
      setText((current) => current || submittedMessage);
      toast({
        title: "Message could not be sent",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleSend = useCallback(() => {
    const trimmed = text.trim();
    if (!trimmed || sendMutation.isPending) return;
    setText("");
    sendMutation.mutate(trimmed);
  }, [text, sendMutation]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const groupLabel = GROUP_LABELS[group] || "Group Chat";

  // ── Phone layout for sellers (approved design, 6 Dec 2026): full-screen chat ──
  if (isMobile && group === "sellers") {
    const p = sellerPalette();
    return (
      <div data-testid="m-seller-chat" style={{ height: "100dvh", display: "flex", flexDirection: "column", background: p.bg, color: p.ink, fontFamily: MF }}>
        <header style={{ display: "flex", alignItems: "center", gap: 8, padding: "max(6px, env(safe-area-inset-top, 0px)) 8px 6px", borderBottom: `1px solid ${p.line}`, flexShrink: 0 }}>
          <button type="button" aria-label="Open menu" onClick={() => setPhoneMenuOpen(true)} style={{ width: 44, height: 44, border: "none", background: "transparent", color: p.ink, display: "grid", placeItems: "center", cursor: "pointer" }}>
            <Ico d={MI.menu} w={2} />
          </button>
          <Ico d={Users} size={22} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700 }}>{groupLabel}</div>
            <div style={{ fontSize: 12, color: p.soft }}>
              {group === "sellers"
                ? "Sellers · Support Staff"
                : ALLOWED_ROLES[group]
                    .map((r) => getCustomerFacingRoleLabel(r))
                    .filter((label, index, labels) => labels.indexOf(label) === index)
                    .join(" · ")}
            </div>
          </div>
        </header>
        <div style={{ flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", padding: "12px 0 16px" }}>
          {isLoading ? <Spinner /> : messages.length === 0 ? (
            <EmptyState icon={Users} title="No messages yet" text="Start the conversation." />
          ) : messages.map((msg) => {
            const mine = msg.senderId === user?.id;
            return mine ? (
              <div key={msg.id} style={{ display: "flex", justifyContent: "flex-end", padding: "4px 16px" }}>
              <div style={{ maxWidth: "86%", background: MTEAL, color: "#fff", borderRadius: "18px 18px 4px 18px", padding: "10px 14px", fontSize: 15, lineHeight: 1.5, wordBreak: "break-word", whiteSpace: "pre-wrap" }}>
                  {msg.message}
                <div style={{ fontSize: 11, color: "rgba(255,255,255,.75)", textAlign: "right", marginTop: 4 }}>{formatTime(msg.createdAt)}</div>
                </div>
              </div>
            ) : (
              <div key={msg.id} style={{ padding: "5px 16px" }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: p.soft, margin: "0 0 4px 4px" }}>{msg.senderName} · {getCustomerFacingRoleLabel(msg.senderRole)}</div>
              <div style={{ maxWidth: "86%", display: "inline-block", background: p.chip, border: `1px solid ${p.line}`, borderRadius: "18px 18px 18px 4px", padding: "10px 14px", fontSize: 15, lineHeight: 1.5, wordBreak: "break-word", whiteSpace: "pre-wrap" }}>
                  {msg.message}
                <div style={{ fontSize: 11, color: p.faint, marginTop: 4 }}>{formatTime(msg.createdAt)}</div>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px calc(8px + env(safe-area-inset-bottom, 0px))", borderTop: `1px solid ${p.line}`, flexShrink: 0 }}>
          <input aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={handleKeyDown} placeholder="Message the seller community…" maxLength={2000} enterKeyHint="send" data-testid="m-seller-chat-input"
            style={{ flex: 1, minWidth: 0, height: 44, borderRadius: 22, border: "none", background: p.chip, color: p.ink, padding: "0 16px", fontSize: 16, outline: "none", fontFamily: "inherit" }} />
          <button type="button" aria-label="Send" onClick={handleSend} disabled={!text.trim() || sendMutation.isPending}
            style={{ width: 44, height: 44, borderRadius: 22, border: "none", background: MTEAL, opacity: text.trim() ? 1 : 0.5, display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
            <Ico d={MI.send} size={20} color="#fff" />
          </button>
        </div>
        {["admin", "super_admin", "agent", "pickup_agent"].includes(role)
          ? <MobileAdminDrawer open={phoneMenuOpen} onClose={() => setPhoneMenuOpen(false)} role={role} />
          : <MobileSellerDrawer open={phoneMenuOpen} onClose={() => setPhoneMenuOpen(false)} />}
      </div>
    );
  }

  return (
    <DashboardLayout role={dashRole}>
      <div className="flex min-h-0 flex-col overflow-hidden h-[calc(100dvh-4rem)] md:h-[calc(100dvh-5rem)]">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b bg-card shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10">
            <Users className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h2 className="font-semibold text-sm">{groupLabel}</h2>
            <p className="text-xs text-muted-foreground">
              {ALLOWED_ROLES[group]?.map((r) => getCustomerFacingRoleLabel(r)).filter((label, index, labels) => labels.indexOf(label) === index).join(", ")}
            </p>
          </div>
        </div>

        {/* Messages */}
        <ScrollArea className="min-h-0 flex-1 px-4 py-3">
          {isLoading ? (
            <div className="flex justify-center py-12 text-muted-foreground text-sm">Loading messages...</div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Users className="h-10 w-10 mb-2 opacity-30" />
              <p className="text-sm">No messages yet. Start the conversation!</p>
            </div>
          ) : (
            <div className="space-y-3 pb-2">
              {messages.map((msg) => {
                const isMine = msg.senderId === user?.id;
                return (
                  <div key={msg.id} className={cn("flex gap-2 items-end", isMine ? "flex-row-reverse" : "flex-row")}>
                    {!isMine && (
                      <UserAvatar
                        name={msg.senderName}
                        profileImage={msg.senderProfileImage}
                        size="sm"
                      />
                    )}
                    <div className={cn("max-w-[70%] flex flex-col", isMine ? "items-end" : "items-start")}>
                      {!isMine && (
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="text-xs font-medium">{msg.senderName}</span>
                          <Badge variant="outline" className="text-[10px] px-1 py-0 h-4">
                            {getCustomerFacingRoleLabel(msg.senderRole)}
                          </Badge>
                        </div>
                      )}
                      <div
                        className={cn(
                          "rounded-2xl px-3 py-2 text-sm break-words whitespace-pre-wrap",
                          isMine
                            ? "bg-primary text-primary-foreground rounded-br-sm"
                            : "bg-muted text-foreground rounded-bl-sm"
                        )}
                      >
                        {msg.message}
                      </div>
                      <span className="text-[10px] text-muted-foreground mt-0.5 px-1">{formatTime(msg.createdAt)}</span>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </ScrollArea>

        {/* Input */}
        <div className="border-t bg-card px-4 py-3 shrink-0">
          <div className="flex gap-2">
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type a message..."
              className="flex-1"
              maxLength={2000}
              aria-label="Message the group"
              data-testid="input-group-message"
            />
            <Button size="icon" onClick={handleSend} disabled={!text.trim() || sendMutation.isPending} aria-label="Send message" data-testid="button-group-send">
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
