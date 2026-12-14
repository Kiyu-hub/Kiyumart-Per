import { isPhoneScreen } from "@/hooks/useMobileDevice";
import { canGoBackInApp, goBack } from "@/lib/navigation";
import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/lib/auth";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { Loader2, MessageSquare, Send, ArrowLeft, Phone, Pencil, Trash2, X } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { MessageStatusTicks } from "@/components/MessageStatusTicks";
import { TypingIndicator } from "@/components/TypingIndicator";
import { useSocket } from "@/contexts/NotificationContext";
import { usePresence, useBatchPresence, formatLastSeen } from "@/hooks/usePresence";
import VoiceRecorderControls from "@/components/VoiceRecorderControls";
import ChatAttachmentButton from "@/components/ChatAttachmentButton";
import MessageAttachmentContent from "@/components/MessageAttachmentContent";
import { uploadAndSendChatAttachment } from "@/lib/chatAttachmentUpload";
import UserAvatar from "@/components/UserAvatar";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { useSellerProfileGuard } from "@/hooks/useSellerProfileGuard";
import { MobileSellerDrawer } from "@/components/mobile/MobileSellerDrawer";
import { EmptyState, Spinner, Ico, MI, MF, MTEAL, sellerPalette } from "@/components/mobile/MobileSellerShell";

interface UserData {
  id: string;
  username: string;
  name: string;
  email: string;
  role: string;
  phone: string | null;
  profileImage?: string | null;
  isActive: boolean;
}

interface Message {
  id: string;
  senderId: string;
  receiverId: string;
  message: string;
  messageType?: string;
  createdAt: string;
  isRead: boolean;
  status: 'sent' | 'delivered' | 'read';
  deliveredAt?: string | null;
  readAt?: string | null;
  isDeleted?: boolean;
  isEdited?: boolean;
  editedAt?: string | null;
  pending?: boolean;
}

// On phones this page skips DashboardLayout, so it runs the seller profile check itself.
const isMobileWidth = () => typeof window !== "undefined" && isPhoneScreen();

export default function SellerMessages() {
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [currentPath, navigate] = useLocation();
  useSellerProfileGuard(isMobileWidth() ? currentPath : "/seller/settings"); // desktop: DashboardLayout runs it
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { allowSellerDirectSupportMessages, hasResolvedSettings } = usePlatformSettings();
  const { toast } = useToast();
  const socket = useSocket();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [isPeerTyping, setIsPeerTyping] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isTypingRef = useRef(false);
  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [activeMsgId, setActiveMsgId] = useState<string | null>(null);
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const { isMobile } = useMobileDevice();
  const [phoneMenuOpen, setPhoneMenuOpen] = useState(false);

  const startLongPress = useCallback((msgId: string) => {
    longPressTimerRef.current = setTimeout(() => setActiveMsgId(msgId), 500);
  }, []);

  const cancelLongPress = useCallback(() => {
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
  }, []);

  const deleteMessageMutation = useMutation({
    mutationFn: (messageId: string) =>
      fetch(`/api/messages/${messageId}`, { method: "DELETE", credentials: "include" }).then(async (r) => {
        if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e?.error || "Could not delete message"); }
        return r.json();
      }),
    onError: (err: any) => toast({ title: "Delete Failed", description: err.message, variant: "destructive" }),
  });

  const editMessageMutation = useMutation({
    mutationFn: ({ messageId, message }: { messageId: string; message: string }) =>
      fetch(`/api/messages/${messageId}/edit`, {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      }).then(async (r) => {
        if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e?.error || "Could not edit message"); }
        return r.json();
      }),
    onSuccess: () => setEditingMessageId(null),
    onError: (err: any) => toast({ title: "Edit Failed", description: err.message, variant: "destructive" }),
  });

  // Dismiss message action menu on outside click
  useEffect(() => {
    const handleClickOutside = () => setActiveMsgId(null);
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, []);

  // Get userId from URL search params
  const urlParams = new URLSearchParams(window.location.search);
  const userIdFilter = urlParams.get("userId");

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || user?.role !== "seller")) {
      navigate("/auth");
    }
  }, [isAuthenticated, authLoading, user, navigate]);

  useEffect(() => {
    if (authLoading || user?.role !== "seller" || !hasResolvedSettings) return;
    if (allowSellerDirectSupportMessages === false) {
      navigate("/support");
    }
  }, [allowSellerDirectSupportMessages, authLoading, hasResolvedSettings, navigate, user?.role]);

  // Listen for real-time messages
  useEffect(() => {
    if (!socket || !selectedUserId) return;

    const handleNewMessage = (msg: Message) => {
      if (msg.receiverId === user?.id) {
        socket.emit("message_delivered", { messageId: msg.id });
      }
      if (msg.senderId === selectedUserId || msg.receiverId === selectedUserId) {
        if (!seenMessageIdsRef.current.has(msg.id)) {
          seenMessageIdsRef.current.add(msg.id);
          queryClient.setQueryData<Message[]>(["/api/messages", selectedUserId], (old) => {
            if (!old) return [msg];
            if (old.some((m) => m.id === msg.id)) return old;
            return [...old, msg];
          });
        }
      }
    };

    const handleMessageStatusUpdated = (data: { messageId: string; status: "sent" | "delivered" | "read"; deliveredAt?: string; readAt?: string }) => {
      queryClient.setQueryData<Message[]>(["/api/messages", selectedUserId], (old) => {
        if (!old) return old;
        return old.map((m) =>
          m.id === data.messageId
            ? {
                ...m,
                status: data.status,
                deliveredAt: data.deliveredAt ?? m.deliveredAt ?? null,
                readAt: data.readAt ?? m.readAt ?? null,
                isRead: data.status === "read" ? true : m.isRead,
              }
            : m
        );
      });
    };

    const handleMessageDeleted = (data: { messageId: string; isDeleted: boolean; message: string }) => {
      queryClient.setQueryData<Message[]>(["/api/messages", selectedUserId], (old) => {
        if (!old) return old;
        return old.map((m) => m.id === data.messageId ? { ...m, isDeleted: true, message: "This message was deleted" } : m);
      });
    };

    const handleMessageEdited = (data: { messageId: string; message: string; isEdited: boolean; editedAt: string }) => {
      queryClient.setQueryData<Message[]>(["/api/messages", selectedUserId], (old) => {
        if (!old) return old;
        return old.map((m) => m.id === data.messageId ? { ...m, message: data.message, isEdited: true, editedAt: data.editedAt } : m);
      });
    };

    socket.on("new_message", handleNewMessage);
    socket.on("message_status_updated", handleMessageStatusUpdated);
    socket.on("message_deleted", handleMessageDeleted);
    socket.on("message_edited", handleMessageEdited);
    return () => {
      socket.off("new_message", handleNewMessage);
      socket.off("message_status_updated", handleMessageStatusUpdated);
      socket.off("message_deleted", handleMessageDeleted);
      socket.off("message_edited", handleMessageEdited);
    };
  }, [socket, selectedUserId, user?.id]);

  useEffect(() => {
    if (!socket || !selectedUserId) return;

    const resolveUserId = (payload: any) => (typeof payload === "string" ? payload : payload?.userId);

    const handleUserTyping = (payload: any) => {
      if (resolveUserId(payload) === selectedUserId) {
        setIsPeerTyping(true);
      }
    };

    const handleUserStopTyping = (payload: any) => {
      if (resolveUserId(payload) === selectedUserId) {
        setIsPeerTyping(false);
      }
    };

    socket.on("user_typing", handleUserTyping);
    socket.on("user_stop_typing", handleUserStopTyping);

    return () => {
      socket.off("user_typing", handleUserTyping);
      socket.off("user_stop_typing", handleUserStopTyping);
    };
  }, [socket, selectedUserId]);

  useEffect(() => {
    setIsPeerTyping(false);
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    isTypingRef.current = false;
    seenMessageIdsRef.current.clear();
  }, [selectedUserId]);

  // Fetch contacts:
  // - always-open masked support channel
  // - active stakeholders + existing non-support conversation partners
  const { data: users = [], isLoading: usersLoading } = useQuery<UserData[]>({
    queryKey: ["/api/seller/message-contacts"],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/seller/message-contacts");
      if (!res.ok) throw new Error("Failed to load contacts");
      return res.json();
    },
    enabled: isAuthenticated && user?.role === "seller",
    refetchInterval: 10000,
  });

  const supportUsers = users.filter(
    (u) => String(u.role || "").toLowerCase() === "support_agent",
  );

  // Default to unified support contact first
  useEffect(() => {
    if (!supportUsers.length || selectedUserId) return;
    setSelectedUserId(supportUsers[0].id);
  }, [supportUsers, selectedUserId]);

  // Auto-select user when coming from notification with userId
  useEffect(() => {
    if (userIdFilter && users.length > 0 && !selectedUserId) {
      const targetUser = supportUsers.find(u => u.id === userIdFilter);
      if (targetUser) {
        setSelectedUserId(targetUser.id);
      }
    }
  }, [userIdFilter, supportUsers, selectedUserId]);

  const { data: messages = [], isLoading: messagesLoading } = useQuery<Message[]>({
    queryKey: ["/api/messages", selectedUserId],
    queryFn: async () => {
      if (!selectedUserId) return [];
      const res = await apiRequest("GET", `/api/messages/${selectedUserId}`);
      if (!res.ok) throw new Error("Failed to load messages");
      return res.json();
    },
    enabled: !!selectedUserId,
  });

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedUserId, messages.length]);

  const sendMessageMutation = useMutation({
    mutationFn: async (data: { receiverId: string; message: string }) => {
      const res = await apiRequest("POST", "/api/messages", {
        receiverId: data.receiverId,
        message: data.message,
      });
      const savedMessage = await res.json() as Partial<Message>;
      if (
        typeof savedMessage.id !== "string" ||
        typeof savedMessage.senderId !== "string" ||
        typeof savedMessage.receiverId !== "string" ||
        typeof savedMessage.message !== "string" ||
        typeof savedMessage.createdAt !== "string"
      ) {
        throw new Error("Support didn't confirm your message. Please try again.");
      }
      return {
        id: savedMessage.id,
        senderId: savedMessage.senderId,
        receiverId: savedMessage.receiverId,
        message: savedMessage.message,
        messageType: savedMessage.messageType,
        createdAt: savedMessage.createdAt,
        isRead: savedMessage.isRead ?? false,
        status: savedMessage.status || "sent",
        deliveredAt: savedMessage.deliveredAt ?? null,
        readAt: savedMessage.readAt ?? null,
        isDeleted: savedMessage.isDeleted,
        isEdited: savedMessage.isEdited,
        editedAt: savedMessage.editedAt ?? null,
      };
    },
    onMutate: async ({ receiverId, message: sentMessage }) => {
      const queryKey = ["/api/messages", receiverId] as const;
      await queryClient.cancelQueries({ queryKey });
      if (!user?.id) return;

      const optimisticId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const optimisticMessage: Message = {
        id: optimisticId,
        senderId: user.id,
        receiverId,
        message: sentMessage,
        createdAt: new Date().toISOString(),
        isRead: false,
        status: "sent",
        pending: true,
      };
      queryClient.setQueryData<Message[]>(queryKey, (current = []) => [...current, optimisticMessage]);
      return { queryKey, optimisticId };
    },
    onSuccess: (savedMessage, variables, context) => {
      if (context) {
        queryClient.setQueryData<Message[]>(context.queryKey, (current = []) => [
          ...current.filter((message) => message.id !== context.optimisticId && message.id !== savedMessage.id),
          { ...savedMessage, pending: false },
        ]);
      }
      queryClient.invalidateQueries({ queryKey: context?.queryKey || ["/api/messages", variables.receiverId] });
    },
    onError: (error: any, _variables, context) => {
      if (context) {
        queryClient.setQueryData<Message[]>(context.queryKey, (current) =>
          current?.filter((message) => message.id !== context.optimisticId)
        );
      }
      toast({
        title: "Error",
        description: error.message || "Failed to send message",
        variant: "destructive",
      });
    },
  });

  const markConversationReadMutation = useMutation({
    mutationFn: async (peerUserId: string) => {
      return apiRequest("PATCH", `/api/messages/${peerUserId}/read`);
    },
  });

  const requestCallMutation = useMutation({
    mutationFn: async (callType: "voice" | "video") => {
      const res = await apiRequest("POST", "/api/calls/request", { callType });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Call requested", description: "Our Support Team has been notified and will call you back shortly." });
    },
    onError: () => {
      toast({ title: "Request failed", description: "Could not send call request.", variant: "destructive" });
    },
  });

  useEffect(() => {
    if (!socket || !selectedUserId || messages.length === 0) return;

    const incoming = messages.filter((m) => m.senderId !== user?.id);
    const undelivered = incoming.filter((m) => !m.deliveredAt && m.status === "sent");
    const unread = incoming.filter((m) => !m.readAt && !m.isRead);

    undelivered.forEach((m) => socket.emit("message_delivered", { messageId: m.id }));

    if (unread.length > 0 && !markConversationReadMutation.isPending) {
      markConversationReadMutation.mutate(selectedUserId, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/messages", selectedUserId] });
        },
      });
    }
  }, [socket, selectedUserId, messages, markConversationReadMutation.isPending, user?.id]);

  const handleSendMessage = () => {
    const submittedMessage = message.trim();
    if (submittedMessage && selectedUserId) {
      if (isTypingRef.current) {
        socket?.emit("stop_typing", { receiverId: selectedUserId });
        isTypingRef.current = false;
      }
      setMessage("");
      sendMessageMutation.mutate({
        receiverId: selectedUserId,
        message: submittedMessage,
      }, {
        onError: () => {
          setMessage((current) => current || submittedMessage);
        },
      });
    }
  };

  const handleSendAudio = async (file: File) => {
    await handleSendAttachment(file, "Voice note failed");
  };

  const handleSendAttachment = async (file: File, title = "Attachment failed") => {
    if (!selectedUserId || !user?.id) return;
    try {
      setUploadingAudio(true);
      await uploadAndSendChatAttachment({
        file,
        senderId: user.id,
        receiverId: selectedUserId,
        queryClient,
        queryKey: ["/api/messages", selectedUserId],
        send: (attachmentMessage, messageType) => apiRequest("POST", "/api/messages", {
          receiverId: selectedUserId,
          message: attachmentMessage,
          messageType,
        }),
      });
    } catch (error: any) {
      toast({
        title,
        description: error?.message || "Could not send attachment",
        variant: "destructive",
      });
    } finally {
      setUploadingAudio(false);
    }
  };

  const selectedUser = supportUsers.find(u => u.id === selectedUserId) || supportUsers[0];
  const selectedUserPresence = usePresence(selectedUserId || undefined);
  const userIds = supportUsers.map((u) => u.id);
  useBatchPresence(userIds);

  const handleTypingChange = (value: string) => {
    setMessage(value);
    if (!socket || !selectedUserId) return;
    if (value.trim().length > 0 && !isTypingRef.current) {
      socket.emit("typing", { receiverId: selectedUserId });
      isTypingRef.current = true;
    }
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      if (isTypingRef.current) {
        socket.emit("stop_typing", { receiverId: selectedUserId });
        isTypingRef.current = false;
      }
    }, 1200);
  };

  const handleBack = () => {
    if (canGoBackInApp()) {
      goBack();
      return;
    }
    navigate("/seller");
  };

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      if (socket && selectedUserId && isTypingRef.current) {
        socket.emit("stop_typing", { receiverId: selectedUserId });
      }
    };
  }, [socket, selectedUserId]);

  const getPresenceMeta = (presence: { status?: "online" | "offline" | "away"; lastSeen?: string | null } | null | undefined) => {
    const status = presence?.status ?? "offline";
    if (status === "online") {
      return {
        label: "Online",
        textClass: "text-emerald-500 font-medium",
        dotClass: "bg-emerald-500",
      };
    }
    if (status === "away") {
      return {
        label: "Away",
        textClass: "text-amber-500 font-medium",
        dotClass: "bg-amber-500",
      };
    }
    const label = presence?.lastSeen ? `Last seen ${formatLastSeen(presence.lastSeen)}` : "Offline";
    return {
      label,
      textClass: "text-muted-foreground",
      dotClass: "bg-muted-foreground/60",
    };
  };

  if (authLoading) {
    return (
      <DashboardLayout role="seller">
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  // ── Phone layout (approved design, 5 Dec 2026): one support chat, full screen ──
  if (isMobile) {
    const p = sellerPalette();
    const presence = getPresenceMeta(selectedUserPresence.presence);
    const list = Array.from(new Map(messages.map((m) => [m.id, m])).values());
    const dayOf = (iso: string) => {
      const d = new Date(iso); const now = new Date();
      if (d.toDateString() === now.toDateString()) return "Today";
      const y = new Date(now); y.setDate(now.getDate() - 1);
      if (d.toDateString() === y.toDateString()) return "Yesterday";
      return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
    };
    const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    let lastDay = "";
    return (
      <div data-testid="m-seller-messages" style={{ height: "100dvh", display: "flex", flexDirection: "column", background: p.bg, color: p.ink, fontFamily: MF }}>
        <header style={{ display: "flex", alignItems: "center", gap: 8, padding: "max(6px, env(safe-area-inset-top, 0px)) 8px 6px", borderBottom: `1px solid ${p.line}`, flexShrink: 0 }}>
          <button type="button" aria-label="Open menu" onClick={() => setPhoneMenuOpen(true)} data-testid="m-seller-menu"
            style={{ width: 44, height: 44, border: "none", background: "transparent", color: p.ink, display: "grid", placeItems: "center", cursor: "pointer" }}>
            <Ico d={MI.menu} w={2} />
          </button>
          <Ico d={MI.headphones} size={22} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700 }}>KiyuMart Support</div>
            <div style={{ fontSize: 12, color: isPeerTyping ? MTEAL : presence.label === "Online" ? "#1E7E34" : p.soft }}>{isPeerTyping ? "typing…" : presence.label}</div>
          </div>
          <button type="button" aria-label="Request a call with support" title="Request a call" disabled={requestCallMutation.isPending || !selectedUserId}
            onClick={() => requestCallMutation.mutate("voice")} data-testid="m-msg-call"
            style={{ width: 44, height: 44, border: "none", background: "transparent", color: p.ink, display: "grid", placeItems: "center", cursor: "pointer", opacity: requestCallMutation.isPending ? 0.5 : 1 }}>
            <Ico d={MI.phone} />
          </button>
        </header>

        <div style={{ flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden", padding: "12px 0 16px", overscrollBehavior: "contain" }} onClick={() => setActiveMsgId(null)}>
          {(messagesLoading || usersLoading) ? <Spinner /> : !selectedUserId ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "24px 20px" }}>
              <EmptyState icon={MI.headphones} title="Support chat is unavailable" text="Open a support ticket and our team will get back to you." />
              <button type="button" onClick={() => navigate("/support")}
                style={{ border: "none", borderRadius: 22, background: MTEAL, color: "#fff", padding: "11px 18px", fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: "pointer" }}>
                Open a support ticket
              </button>
            </div>
          ) : list.length === 0 ? (
            <EmptyState icon={MI.message} title="No messages yet" text="Ask the KiyuMart team anything about your shop." />
          ) : list.map((msg) => {
            const mine = msg.senderId === user?.id;
            const day = dayOf(msg.createdAt);
            const showDay = day !== lastDay; lastDay = day;
            const editing = editingMessageId === msg.id;
            return (
              <div key={msg.id}>
                {showDay && <div style={{ textAlign: "center", padding: "12px 0 6px", fontSize: 12, color: p.faint }}>{day}</div>}
                <div style={{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start", padding: "3px 16px", position: "relative" }}>
                  <div
                    onTouchStart={() => mine && !msg.isDeleted && startLongPress(msg.id)} onTouchEnd={cancelLongPress} onTouchMove={cancelLongPress}
                    onContextMenu={(e) => { if (mine && !msg.isDeleted) { e.preventDefault(); setActiveMsgId(msg.id); } }}
                    style={{ maxWidth: "min(88%, 420px)", minWidth: 0, boxSizing: "border-box", overflowWrap: "anywhere", background: mine ? MTEAL : p.chip, border: mine ? "none" : `1px solid ${p.line}`, color: mine ? "#fff" : p.ink, borderRadius: mine ? "18px 18px 4px 18px" : "18px 18px 18px 4px", padding: "12px 15px", fontSize: 15, lineHeight: 1.55, wordBreak: "break-word" }}>
                    {msg.isDeleted ? <span style={{ fontStyle: "italic", opacity: 0.6 }}>This message was deleted</span>
                      : editing ? (
                        <span style={{ display: "flex", gap: 8, alignItems: "center", minWidth: 180 }}>
                          <input autoFocus value={editText} onChange={(e) => setEditText(e.target.value)}
                            onKeyDown={(e) => { if (e.key === "Enter") editMessageMutation.mutate({ messageId: msg.id, message: editText }); if (e.key === "Escape") setEditingMessageId(null); }}
                            style={{ flex: 1, width: 0, minWidth: 0, border: "none", borderBottom: "1px solid currentColor", background: "transparent", color: "inherit", fontSize: 16, outline: "none", fontFamily: "inherit" }} />
                          <button type="button" onClick={() => editMessageMutation.mutate({ messageId: msg.id, message: editText })} style={{ border: "none", background: "transparent", color: "inherit", fontWeight: 700, fontSize: 13 }}>Save</button>
                        </span>
                      ) : <MessageAttachmentContent message={msg.message} className="text-[15px] whitespace-pre-wrap" />}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 4, marginTop: 3, fontSize: 11, opacity: mine ? 0.8 : 0.6 }}>
                      {msg.isEdited && !msg.isDeleted && <span style={{ fontStyle: "italic" }}>edited</span>}
                      <span>{msg.pending ? "Sending…" : timeOf(msg.createdAt)}</span>
                      {mine && <MessageStatusTicks status={msg.status || "sent"} deliveredAt={msg.deliveredAt} readAt={msg.readAt} isRead={msg.isRead} variant="primary" />}
                    </div>
                  </div>
                  {activeMsgId === msg.id && mine && !msg.isDeleted && (
                    <div onClick={(e) => e.stopPropagation()} style={{ position: "absolute", right: 16, top: -38, zIndex: 5, display: "flex", gap: 4, background: p.bg, border: `1px solid ${p.line}`, borderRadius: 20, boxShadow: "0 4px 16px rgba(0,0,0,.12)", padding: 4 }}>
                      {msg.messageType !== "audio" && (
                        <button type="button" onClick={() => { setEditingMessageId(msg.id); setEditText(msg.message); setActiveMsgId(null); }} style={{ border: "none", background: "transparent", color: p.ink, padding: "6px 12px", fontSize: 13, fontWeight: 600 }}>Edit</button>
                      )}
                      <button type="button" onClick={() => { if (window.confirm("Delete this message for everyone?")) deleteMessageMutation.mutate(msg.id); setActiveMsgId(null); }} style={{ border: "none", background: "transparent", color: "#B3261E", padding: "6px 12px", fontSize: 13, fontWeight: 600 }}>Delete</button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {isPeerTyping && <div style={{ padding: "4px 16px" }}><TypingIndicator /></div>}
          <div ref={messagesEndRef} />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px calc(8px + env(safe-area-inset-bottom, 0px))", borderTop: `1px solid ${p.line}`, flexShrink: 0, background: p.bg }}>
          <ChatAttachmentButton
            onSelect={(file) => handleSendAttachment(file)}
            disabled={!selectedUserId || sendMessageMutation.isPending || uploadingAudio}
            className="h-11 w-11 shrink-0 rounded-full"
          />
          <input value={message} onChange={(e) => handleTypingChange(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
            placeholder={selectedUserId ? "Type a message…" : "Support chat unavailable"} disabled={!selectedUserId} data-testid="m-msg-input" enterKeyHint="send"
            style={{ flex: 1, minWidth: 0, height: 44, borderRadius: 22, border: "none", background: p.chip, color: p.ink, padding: "0 16px", fontSize: 16, outline: "none", fontFamily: "inherit" }} />
          {message.trim() ? (
            <button type="button" aria-label="Send" onClick={handleSendMessage} disabled={sendMessageMutation.isPending || uploadingAudio} data-testid="m-msg-send"
              style={{ width: 44, height: 44, borderRadius: 22, border: "none", background: MTEAL, color: "#fff", display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
              <Ico d={MI.send} size={20} color="#fff" />
            </button>
          ) : (
            <VoiceRecorderControls onSendAudio={handleSendAudio} disabled={sendMessageMutation.isPending || uploadingAudio || !selectedUserId} />
          )}
        </div>
        <MobileSellerDrawer open={phoneMenuOpen} onClose={() => setPhoneMenuOpen(false)} />
      </div>
    );
  }

  return (
    <DashboardLayout role="seller">
      <div className="flex flex-col h-[calc(100vh-56px)] overflow-hidden">
        <div className="flex items-center gap-4 p-4 md:p-6 flex-shrink-0">
          <Button variant="ghost" size="icon" onClick={handleBack}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1">
            <h1 className="text-xl md:text-2xl font-bold">Messages</h1>
            <p className="text-muted-foreground text-sm">
              Use this chat for operational support conversations. Account appeals must be submitted through Support tickets.
            </p>
          </div>
        </div>

        <div className="flex flex-1 min-h-0 flex-col p-4 pt-0 md:hidden md:p-6 md:pt-0">
          <Card className="h-full flex flex-col">
              <div className="flex items-center gap-3 p-3 border-b">
                <div className="relative">
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={selectedUser?.profileImage || undefined} alt={selectedUser?.name || "Support"} />
                    <AvatarFallback>
                      {(selectedUser?.name || "S").charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-background ${getPresenceMeta(selectedUserPresence.presence).dotClass}`} />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-sm">{selectedUser?.name || "Support Agent"}</h3>
                    <Badge className="bg-emerald-600 text-white text-[10px] px-1.5 py-0">support</Badge>
                  </div>
                  <p className={`text-xs ${isPeerTyping ? "text-primary font-medium" : getPresenceMeta(selectedUserPresence.presence).textClass}`}>
                    {isPeerTyping ? (
                      <span className="inline-flex items-center gap-0.5">
                        typing
                        <span className="inline-flex gap-px ml-0.5">
                          <span className="h-1 w-1 rounded-full bg-current animate-bounce" style={{animationDelay:"0ms",animationDuration:"900ms"}}/>
                          <span className="h-1 w-1 rounded-full bg-current animate-bounce" style={{animationDelay:"200ms",animationDuration:"900ms"}}/>
                          <span className="h-1 w-1 rounded-full bg-current animate-bounce" style={{animationDelay:"400ms",animationDuration:"900ms"}}/>
                        </span>
                      </span>
                    ) : getPresenceMeta(selectedUserPresence.presence).label}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs shrink-0"
                  disabled={requestCallMutation.isPending}
                  onClick={() => requestCallMutation.mutate("voice")}
                  title="Request a voice call with support"
                >
                  {requestCallMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Phone className="h-3.5 w-3.5" />}
                  Request Call
                </Button>
              </div>

              <ScrollArea className="flex-1 p-3">
                {messagesLoading ? (
                  <div className="text-center py-12">
                    <Loader2 className="h-8 w-8 mx-auto animate-spin text-primary" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="text-center py-12">
                    <MessageSquare className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                    <p className="text-sm text-muted-foreground">No messages yet</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {Array.from(new Map(messages.map((m) => [m.id, m])).values()).map((msg) => {
                      const isSender = msg.senderId === user?.id;
                      const isBeingEdited = editingMessageId === msg.id;
                      const isMenuOpen = activeMsgId === msg.id;
                      return (
                        <div key={msg.id} className={`flex group ${isSender ? "justify-end" : "justify-start"}`}>
                          <div
                            className="relative max-w-[85%]"
                            onTouchStart={() => isSender && !msg.isDeleted && startLongPress(msg.id)}
                            onTouchEnd={cancelLongPress}
                            onTouchMove={cancelLongPress}
                            onContextMenu={(e) => { if (isSender && !msg.isDeleted) { e.preventDefault(); setActiveMsgId(msg.id); } }}
                          >
                            {isSender && !msg.isDeleted && (
                              <>
                                {/* Desktop hover buttons */}
                                <div className="absolute -left-8 top-1 hidden group-hover:flex flex-col gap-0.5 z-10">
                                  {msg.messageType !== "audio" && !isBeingEdited && (
                                    <button onClick={() => { setEditingMessageId(msg.id); setEditText(msg.message); setActiveMsgId(null); }} className="p-1 rounded bg-muted hover:bg-accent" title="Edit"><Pencil className="h-3 w-3" /></button>
                                  )}
                                  <button onClick={() => { if (window.confirm("Delete this message for everyone?")) deleteMessageMutation.mutate(msg.id); setActiveMsgId(null); }} className="p-1 rounded bg-muted hover:bg-destructive hover:text-destructive-foreground" title="Delete"><Trash2 className="h-3 w-3" /></button>
                                </div>
                                {/* Long-press action popup (mobile + fallback) */}
                                {isMenuOpen && (
                                  <div className="absolute -top-9 right-0 z-20 flex items-center gap-1 bg-popover border shadow-lg rounded-full px-2 py-1" onClick={(e) => e.stopPropagation()}>
                                    {msg.messageType !== "audio" && !isBeingEdited && (
                                      <button onClick={() => { setEditingMessageId(msg.id); setEditText(msg.message); setActiveMsgId(null); }} className="flex items-center gap-1 px-2 py-1 text-xs rounded-full hover:bg-muted transition-colors"><Pencil className="h-3 w-3" />Edit</button>
                                    )}
                                    <div className="w-px h-4 bg-border" />
                                    <button onClick={() => { if (window.confirm("Delete this message for everyone?")) deleteMessageMutation.mutate(msg.id); setActiveMsgId(null); }} className="flex items-center gap-1 px-2 py-1 text-xs rounded-full hover:bg-destructive hover:text-destructive-foreground transition-colors"><Trash2 className="h-3 w-3" />Delete</button>
                                    <div className="w-px h-4 bg-border" />
                                    <button onClick={() => setActiveMsgId(null)} className="p-1 rounded-full hover:bg-muted transition-colors"><X className="h-3 w-3" /></button>
                                  </div>
                                )}
                              </>
                            )}
                            <div className={`px-3 py-2 rounded-2xl ${isSender ? "bg-green-500 text-white rounded-br-sm" : "bg-muted rounded-bl-sm"}`}>
                              {msg.isDeleted ? (
                                <span className="text-sm italic opacity-50">This message was deleted</span>
                              ) : isBeingEdited ? (
                                <div className="flex gap-2 items-center min-w-[180px]">
                                  <input className="flex-1 text-sm bg-transparent border-b border-current outline-none" value={editText} onChange={(e) => setEditText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") editMessageMutation.mutate({ messageId: msg.id, message: editText }); if (e.key === "Escape") setEditingMessageId(null); }} autoFocus />
                                  <button onClick={() => editMessageMutation.mutate({ messageId: msg.id, message: editText })} className="text-xs font-semibold shrink-0">Save</button>
                                  <button onClick={() => setEditingMessageId(null)} className="text-xs opacity-60 shrink-0">✕</button>
                                </div>
                              ) : (
                                <MessageAttachmentContent message={msg.message} className="text-sm whitespace-pre-wrap" />
                              )}
                              <div className="flex items-center gap-1 mt-1">
                                {msg.isEdited && !msg.isDeleted && <span className="text-[9px] opacity-50 italic">edited</span>}
                                <span className="text-[10px] opacity-70">{msg.pending ? "Sending…" : formatDistanceToNow(new Date(msg.createdAt), { addSuffix: true })}</span>
                                {isSender && <MessageStatusTicks status={msg.status || "sent"} deliveredAt={msg.deliveredAt} readAt={msg.readAt} isRead={msg.isRead} variant="primary" />}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {isPeerTyping && (
                      <div className="flex justify-start">
                        <TypingIndicator />
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </ScrollArea>

              <div className="p-3 border-t flex gap-2">
                <ChatAttachmentButton
                  onSelect={(file) => handleSendAttachment(file)}
                  disabled={!selectedUserId || sendMessageMutation.isPending || uploadingAudio}
                  className="shrink-0"
                />
                <Input
                  placeholder="Type a message..."
                  value={message}
                  onChange={(e) => handleTypingChange(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
                  disabled={sendMessageMutation.isPending}
                  className="flex-1"
                />
                {message.trim() ? (
                  <Button
                    onClick={handleSendMessage}
                    disabled={sendMessageMutation.isPending || uploadingAudio}
                    size="icon"
                  >
                    {sendMessageMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </Button>
                ) : (
                  <VoiceRecorderControls
                    onSendAudio={handleSendAudio}
                    disabled={sendMessageMutation.isPending || uploadingAudio}
                  />
                )}
              </div>
            </Card>
        </div>
        <div className="hidden md:flex md:flex-col flex-1 min-h-0 p-6 pt-0">
            <Card className="p-4 flex flex-col flex-1 overflow-hidden">
              {selectedUser || selectedUserId ? (
                <>
                  <div className="flex items-center gap-3 pb-4 border-b mb-4">
                    <div className="relative">
                      <Avatar className="h-12 w-12">
                        <AvatarImage src={selectedUser?.profileImage || undefined} alt={selectedUser?.name || "Support"} />
                        <AvatarFallback>
                          {(selectedUser?.name || "S").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-background ${getPresenceMeta(selectedUserPresence.presence).dotClass}`} />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-semibold text-lg">{selectedUser?.name || "Support Agent"}</h3>
                      <p className={`text-xs ${isPeerTyping ? "text-primary font-medium" : getPresenceMeta(selectedUserPresence.presence).textClass}`}>
                        {isPeerTyping ? (
                          <span className="inline-flex items-center gap-0.5">
                            typing
                            <span className="inline-flex gap-px ml-0.5">
                              <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce" style={{animationDelay:"0ms",animationDuration:"900ms"}}/>
                              <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce" style={{animationDelay:"200ms",animationDuration:"900ms"}}/>
                              <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce" style={{animationDelay:"400ms",animationDuration:"900ms"}}/>
                            </span>
                          </span>
                        ) : getPresenceMeta(selectedUserPresence.presence).label}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-sm shrink-0"
                      disabled={requestCallMutation.isPending}
                      onClick={() => requestCallMutation.mutate("voice")}
                      title="Request a voice call with support"
                    >
                      {requestCallMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Phone className="h-4 w-4" />}
                      Request a Call
                    </Button>
                  </div>

                  <ScrollArea className="flex-1 mb-4">
                    {messagesLoading ? (
                      <div className="text-center py-12">
                        <Loader2 className="h-8 w-8 mx-auto animate-spin text-primary" />
                      </div>
                    ) : messages.length === 0 ? (
                      <div className="text-center py-12">
                        <MessageSquare className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                        <p className="text-sm text-muted-foreground">No messages yet. Start the conversation!</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {Array.from(new Map(messages.map((m) => [m.id, m])).values()).map((msg) => {
                          const isSender = msg.senderId === user?.id;
                          const isBeingEdited = editingMessageId === msg.id;
                          const isMenuOpen = activeMsgId === msg.id;
                          return (
                            <div key={msg.id} className={`flex gap-3 group ${isSender ? "flex-row-reverse" : ""}`}>
                              <UserAvatar
                                profileImage={isSender ? (user?.profileImage || null) : (selectedUser?.profileImage || null)}
                                name={isSender ? (user?.name || "You") : (selectedUser?.name || selectedUser?.username || "User")}
                                email={isSender ? user?.email : selectedUser?.email}
                                size="sm"
                                className="flex-shrink-0"
                              />
                              <div
                                className={`flex-1 relative ${isSender ? "text-right" : ""}`}
                                onTouchStart={() => isSender && !msg.isDeleted && startLongPress(msg.id)}
                                onTouchEnd={cancelLongPress}
                                onTouchMove={cancelLongPress}
                                onContextMenu={(e) => { if (isSender && !msg.isDeleted) { e.preventDefault(); setActiveMsgId(msg.id); } }}
                              >
                                {isSender && !msg.isDeleted && (
                                  <>
                                    {/* Desktop hover buttons */}
                                    <div className="absolute -left-8 top-0 hidden group-hover:flex flex-col gap-0.5 z-10">
                                      {msg.messageType !== "audio" && !isBeingEdited && (
                                        <button onClick={() => { setEditingMessageId(msg.id); setEditText(msg.message); setActiveMsgId(null); }} className="p-1 rounded bg-muted hover:bg-accent" title="Edit"><Pencil className="h-3 w-3" /></button>
                                      )}
                                      <button onClick={() => { if (window.confirm("Delete this message for everyone?")) deleteMessageMutation.mutate(msg.id); setActiveMsgId(null); }} className="p-1 rounded bg-muted hover:bg-destructive hover:text-destructive-foreground" title="Delete"><Trash2 className="h-3 w-3" /></button>
                                    </div>
                                    {/* Long-press action popup */}
                                    {isMenuOpen && (
                                      <div className="absolute -top-9 right-0 z-20 flex items-center gap-1 bg-popover border shadow-lg rounded-full px-2 py-1" onClick={(e) => e.stopPropagation()}>
                                        {msg.messageType !== "audio" && !isBeingEdited && (
                                          <button onClick={() => { setEditingMessageId(msg.id); setEditText(msg.message); setActiveMsgId(null); }} className="flex items-center gap-1 px-2 py-1 text-xs rounded-full hover:bg-muted transition-colors"><Pencil className="h-3 w-3" />Edit</button>
                                        )}
                                        <div className="w-px h-4 bg-border" />
                                        <button onClick={() => { if (window.confirm("Delete this message for everyone?")) deleteMessageMutation.mutate(msg.id); setActiveMsgId(null); }} className="flex items-center gap-1 px-2 py-1 text-xs rounded-full hover:bg-destructive hover:text-destructive-foreground transition-colors"><Trash2 className="h-3 w-3" />Delete</button>
                                        <div className="w-px h-4 bg-border" />
                                        <button onClick={() => setActiveMsgId(null)} className="p-1 rounded-full hover:bg-muted transition-colors"><X className="h-3 w-3" /></button>
                                      </div>
                                    )}
                                  </>
                                )}
                                <div className={`inline-block px-3 py-2 rounded-lg max-w-[80%] ${isSender ? "bg-green-500 text-white" : "bg-muted"}`}>
                                  {msg.isDeleted ? (
                                    <span className="text-sm italic opacity-50">This message was deleted</span>
                                  ) : isBeingEdited ? (
                                    <div className="flex gap-2 items-center min-w-[180px]">
                                      <input className="flex-1 text-sm bg-transparent border-b border-current outline-none" value={editText} onChange={(e) => setEditText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") editMessageMutation.mutate({ messageId: msg.id, message: editText }); if (e.key === "Escape") setEditingMessageId(null); }} autoFocus />
                                      <button onClick={() => editMessageMutation.mutate({ messageId: msg.id, message: editText })} className="text-xs font-semibold shrink-0">Save</button>
                                      <button onClick={() => setEditingMessageId(null)} className="text-xs opacity-60 shrink-0">✕</button>
                                    </div>
                                  ) : (
                                    <MessageAttachmentContent message={msg.message} className="text-sm whitespace-pre-wrap" />
                                  )}
                                  <div className="flex items-center gap-1 mt-1">
                                    {msg.isEdited && !msg.isDeleted && <span className="text-[9px] opacity-50 italic">edited</span>}
                                    <span className={`text-[10px] ${isSender ? 'opacity-70' : 'text-muted-foreground'}`}>{msg.pending ? "Sending…" : formatDistanceToNow(new Date(msg.createdAt), { addSuffix: true })}</span>
                                    {isSender && <MessageStatusTicks status={msg.status || "sent"} deliveredAt={msg.deliveredAt} readAt={msg.readAt} isRead={msg.isRead} variant="primary" />}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        {isPeerTyping && (
                          <div className="flex justify-start">
                            <TypingIndicator />
                          </div>
                        )}
                        <div ref={messagesEndRef} />
                      </div>
                    )}
                  </ScrollArea>

                  <div className="flex gap-2 pt-2 border-t">
                    <ChatAttachmentButton
                      onSelect={(file) => handleSendAttachment(file)}
                      disabled={!selectedUserId || sendMessageMutation.isPending || uploadingAudio}
                      className="shrink-0"
                    />
                    <Input
                      placeholder="Type a message..."
                      value={message}
                      onChange={(e) => handleTypingChange(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
                      disabled={sendMessageMutation.isPending}
                      className="flex-1"
                    />
                    {message.trim() ? (
                      <Button
                        onClick={handleSendMessage}
                        disabled={sendMessageMutation.isPending || uploadingAudio}
                      >
                        {sendMessageMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                      </Button>
                    ) : (
                      <VoiceRecorderControls
                        onSendAudio={handleSendAudio}
                        disabled={sendMessageMutation.isPending || uploadingAudio}
                      />
                    )}
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center">
                  <div className="text-center">
                    <MessageSquare className="h-16 w-16 mx-auto text-muted-foreground mb-3" />
                    <p className="text-muted-foreground">Select a conversation to start messaging</p>
                  </div>
                </div>
              )}
            </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
