import { useState, useEffect, useRef, useMemo } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/lib/auth";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Loader2, MessageSquare, Send, Search, ArrowLeft, Store, Bike } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { MessageStatusTicks } from "@/components/MessageStatusTicks";
import { TypingIndicator } from "@/components/TypingIndicator";
import { useSocket } from "@/contexts/NotificationContext";
import VoiceRecorderControls from "@/components/VoiceRecorderControls";
import ChatAttachmentButton from "@/components/ChatAttachmentButton";
import MessageAttachmentContent from "@/components/MessageAttachmentContent";
import { uploadAndSendChatAttachment } from "@/lib/chatAttachmentUpload";
import UserAvatar from "@/components/UserAvatar";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { MobileSellerShell, Pills, EmptyState, Spinner, MI } from "@/components/mobile/MobileSellerShell";
import { PhoneSearch, ListRow, Thumb, Initial, PhoneChat, ChatBubble, ChatComposer, shortDate, Muted } from "@/components/mobile/AdminPhone";

interface Contact {
  id: string;
  name: string;
  email: string;
  role: string;
  phone: string | null;
  profileImage: string | null;
  isActive: boolean;
  hasMessaged: boolean;
}

interface ContactsData {
  team?: Contact[];
  sellers: Contact[];
  riders: Contact[];
  customers?: Contact[];
}

type Tab = "team" | "sellers" | "customers" | "riders";

interface Message {
  id: string;
  senderId: string;
  receiverId: string;
  message: string;
  createdAt: string;
  isRead: boolean;
  status: "sent" | "delivered" | "read";
  deliveredAt?: string | null;
  readAt?: string | null;
  pending?: boolean;
}

function ContactList({
  contacts,
  selectedUserId,
  onSelect,
  emptyText,
}: {
  contacts: Contact[];
  selectedUserId: string | null;
  onSelect: (id: string) => void;
  emptyText: string;
}) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q));
  }, [contacts, search]);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="p-3 border-b shrink-0">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 h-9"
          />
        </div>
      </div>
      <ScrollArea className="flex-1 min-h-0">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center px-4">
            <MessageSquare className="h-10 w-10 text-muted-foreground mb-3" />
            <p className="text-sm text-muted-foreground">{emptyText}</p>
          </div>
        ) : (
          <div className="p-2 space-y-1">
            {filtered.map((contact) => (
              <button
                key={contact.id}
                onClick={() => onSelect(contact.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                  selectedUserId === contact.id ? "bg-primary/10 text-primary" : "hover:bg-muted"
                }`}
              >
                <Avatar className="h-9 w-9 shrink-0">
                  <AvatarImage src={contact.profileImage || undefined} />
                  <AvatarFallback className="text-xs">{contact.name.slice(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{contact.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{contact.email}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}

export default function AgentDirectMessages() {
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [isPeerTyping, setIsPeerTyping] = useState(false);
  const [phoneTab, setPhoneTab] = useState<Tab>("team");
  const [phoneSearch, setPhoneSearch] = useState("");
  const { isMobile } = useMobileDevice();
  const [, navigate] = useLocation();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const socket = useSocket();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isTypingRef = useRef(false);
  const seenMessageIdsRef = useRef<Set<string>>(new Set());

  const { isExternalRiderSystemEnabled, hasResolvedSettings } = usePlatformSettings();
  const showRidersTab = hasResolvedSettings ? !isExternalRiderSystemEnabled : false;

  const urlParams = new URLSearchParams(window.location.search);
  const userIdParam = urlParams.get("userId");

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || user?.role !== "agent")) navigate("/");
  }, [authLoading, isAuthenticated, navigate, user?.role]);

  const { data: contactsData, isLoading: contactsLoading } = useQuery<ContactsData>({
    queryKey: ["/api/agent/contacts"],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/agent/contacts");
      return res.json();
    },
    enabled: isAuthenticated && user?.role === "agent",
  });

  // Only contacts who have previously sent a message
  const sellerContacts = useMemo<Contact[]>(
    () => (contactsData?.sellers || []).filter((c) => c.hasMessaged),
    [contactsData]
  );
  const riderContacts = useMemo<Contact[]>(
    () => (contactsData?.riders || []).filter((c) => c.hasMessaged),
    [contactsData]
  );
  const teamContacts = useMemo<Contact[]>(() => contactsData?.team || [], [contactsData]);
  const customerContacts = useMemo<Contact[]>(() => contactsData?.customers || [], [contactsData]);
  const allContacts = useMemo<Contact[]>(
    () => [...teamContacts, ...sellerContacts, ...customerContacts, ...(showRidersTab ? riderContacts : [])],
    [teamContacts, sellerContacts, customerContacts, riderContacts, showRidersTab]
  );
  const contactsFor = (tab: Tab) =>
    tab === "team" ? teamContacts : tab === "customers" ? customerContacts : tab === "riders" ? riderContacts : sellerContacts;
  const emptyFor = (tab: Tab) =>
    tab === "team" ? "No team members yet." : tab === "customers" ? "No buyers have sent messages yet." : tab === "riders" ? "No riders have sent messages yet." : "No sellers have sent messages yet.";
  const tabItems = [
    { value: "team", label: "Team", count: teamContacts.length },
    { value: "sellers", label: "Sellers", count: sellerContacts.length },
    { value: "customers", label: "Buyers", count: customerContacts.length },
    ...(showRidersTab ? [{ value: "riders", label: "Riders", count: riderContacts.length }] : []),
  ];

  useEffect(() => {
    if (userIdParam && allContacts.length > 0 && !selectedUserId) {
      const found = allContacts.find((c) => c.id === userIdParam);
      if (found) setSelectedUserId(found.id);
      else setSelectedUserId(userIdParam);
    }
  }, [userIdParam, allContacts, selectedUserId]);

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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedUserId, messages.length]);

  useEffect(() => {
    if (!socket || !selectedUserId) return;
    const handleNewMessage = (msg: Message) => {
      if (msg.receiverId === user?.id) socket.emit("message_delivered", { messageId: msg.id });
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
    const handleStatusUpdated = (data: { messageId: string; status: "sent" | "delivered" | "read"; deliveredAt?: string; readAt?: string }) => {
      queryClient.setQueryData<Message[]>(["/api/messages", selectedUserId], (old) => {
        if (!old) return old;
        return old.map((m) => m.id === data.messageId ? { ...m, ...data } : m);
      });
    };
    const handleUserTyping = (payload: any) => {
      if ((typeof payload === "string" ? payload : payload?.userId) === selectedUserId) setIsPeerTyping(true);
    };
    const handleUserStopTyping = (payload: any) => {
      if ((typeof payload === "string" ? payload : payload?.userId) === selectedUserId) setIsPeerTyping(false);
    };
    socket.on("new_message", handleNewMessage);
    socket.on("message_status_updated", handleStatusUpdated);
    socket.on("user_typing", handleUserTyping);
    socket.on("user_stop_typing", handleUserStopTyping);
    return () => {
      socket.off("new_message", handleNewMessage);
      socket.off("message_status_updated", handleStatusUpdated);
      socket.off("user_typing", handleUserTyping);
      socket.off("user_stop_typing", handleUserStopTyping);
    };
  }, [socket, selectedUserId, user?.id]);

  useEffect(() => {
    setIsPeerTyping(false);
    seenMessageIdsRef.current.clear();
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    isTypingRef.current = false;
  }, [selectedUserId]);

  const sendMutation = useMutation({
    mutationFn: async (data: { receiverId: string; message: string }) => {
      return apiRequest("POST", "/api/messages", data);
    },
    onSuccess: (_, vars) => {
      setMessage("");
      queryClient.invalidateQueries({ queryKey: ["/api/messages", vars.receiverId] });
    },
    onError: () => toast({ title: "Send failed", variant: "destructive" }),
  });

  const handleSend = () => {
    if (message.trim() && selectedUserId) {
      if (isTypingRef.current) {
        socket?.emit("stop_typing", { receiverId: selectedUserId });
        isTypingRef.current = false;
      }
      sendMutation.mutate({ receiverId: selectedUserId, message: message.trim() });
    }
  };

  const handleTyping = (value: string) => {
    setMessage(value);
    if (!socket || !selectedUserId) return;
    if (value.trim() && !isTypingRef.current) {
      socket.emit("typing", { receiverId: selectedUserId });
      isTypingRef.current = true;
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      if (isTypingRef.current) {
        socket?.emit("stop_typing", { receiverId: selectedUserId });
        isTypingRef.current = false;
      }
    }, 1200);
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
      toast({ title, description: error?.message || "Could not send attachment", variant: "destructive" });
    } finally {
      setUploadingAudio(false);
    }
  };

  // "Message" on Customers can open someone who hasn't written yet: look in every contact.
  const selectedContact = allContacts.find((c) => c.id === selectedUserId)
    || [...(contactsData?.sellers || []), ...(contactsData?.customers || []), ...(showRidersTab ? contactsData?.riders || [] : [])].find((c) => c.id === selectedUserId)
    || null;
  const deduped = Array.from(new Map(messages.map((m) => [m.id, m])).values());

  if (authLoading || !isAuthenticated || user?.role !== "agent") {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Phone (approved design, 6 Dec 2026): contact list, then a full-screen chat.
  if (isMobile) {
    if (selectedUserId && selectedContact) {
      return (
        <PhoneChat testId="m-agent-dm-chat" scrollKey={`${selectedUserId}:${deduped.length}:${isPeerTyping}`}
          title={selectedContact.name} sub={isPeerTyping ? "typing…" : <span style={{ textTransform: "capitalize" }}>{selectedContact.role}</span>}
          onBack={() => { setSelectedUserId(null); if (userIdParam) navigate("/agent/direct-messages"); }}
          footer={<ChatComposer value={message} onChange={handleTyping} onSend={handleSend} sending={sendMutation.isPending || uploadingAudio}
            left={<ChatAttachmentButton onSelect={(file) => handleSendAttachment(file)} disabled={sendMutation.isPending || uploadingAudio} />}
            whenEmpty={<VoiceRecorderControls onSendAudio={handleSendAudio} disabled={sendMutation.isPending || uploadingAudio} />} />}>
          {messagesLoading ? <Spinner /> : deduped.length === 0 ? <Muted>No messages yet. Start the conversation.</Muted> : deduped.map((msg) => {
            const mine = msg.senderId === user?.id;
            return (
              <ChatBubble key={msg.id} mine={mine} when={msg.pending ? "Sending…" : shortDate(msg.createdAt)}
                ticks={mine ? <MessageStatusTicks status={msg.status || "sent"} deliveredAt={msg.deliveredAt} readAt={msg.readAt} isRead={msg.isRead} variant="primary" /> : undefined}>
                <MessageAttachmentContent message={msg.message} className="whitespace-pre-wrap" />
              </ChatBubble>
            );
          })}
          {isPeerTyping && <div style={{ padding: "4px 14px" }}><TypingIndicator /></div>}
        </PhoneChat>
      );
    }
    const tab: Tab = !showRidersTab && phoneTab === "riders" ? "sellers" : phoneTab;
    const base = contactsFor(tab);
    const q = phoneSearch.trim().toLowerCase();
    const list = q ? base.filter((c) => c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q)) : base;
    return (
      <MobileSellerShell title="Direct Messages" testId="m-agent-dm">
        <Pills items={tabItems} value={tab} onChange={(v) => setPhoneTab(v as Tab)} />
        <PhoneSearch value={phoneSearch} onChange={setPhoneSearch} placeholder="Search" />
        {contactsLoading ? <Spinner /> : list.length === 0 ? (
          <EmptyState icon={MI.message} title="No messages yet" text={emptyFor(tab)} />
        ) : (
          <div style={{ padding: "4px 24px 0" }}>
            {list.map((c, i) => (
              <ListRow key={c.id} last={i === list.length - 1} onClick={() => setSelectedUserId(c.id)} testId={`m-dm-${c.id}`}
                lead={c.profileImage ? <Thumb src={c.profileImage} size={42} round /> : <Initial name={c.name} />}
                title={c.name} sub={c.email} />
            ))}
          </div>
        )}
      </MobileSellerShell>
    );
  }

  const chatPanel = (
    <div className={`flex-1 flex flex-col min-w-0 ${selectedUserId ? "flex" : "hidden md:flex"}`}>
      {selectedUserId && selectedContact ? (
        <>
          <div className="flex items-center gap-3 px-4 py-3 border-b shrink-0 bg-card">
            <Button variant="ghost" size="icon" className="md:hidden h-8 w-8" onClick={() => setSelectedUserId(null)}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <Avatar className="h-9 w-9">
              <AvatarImage src={selectedContact.profileImage || undefined} />
              <AvatarFallback>{selectedContact.name.slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div>
              <p className="font-semibold text-sm">{selectedContact.name}</p>
              <p className="text-xs text-muted-foreground capitalize">{selectedContact.role}</p>
            </div>
          </div>

          <ScrollArea className="flex-1 p-4">
            {messagesLoading ? (
              <div className="flex justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : deduped.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <MessageSquare className="h-10 w-10 text-muted-foreground mb-3" />
                <p className="text-sm text-muted-foreground">No messages yet. Start the conversation.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {deduped.map((msg) => (
                  <div key={msg.id} className={`flex gap-2 ${msg.senderId === user?.id ? "flex-row-reverse" : ""}`}>
                    <UserAvatar
                      profileImage={msg.senderId === user?.id ? (user?.profileImage || null) : (selectedContact?.profileImage || null)}
                      name={msg.senderId === user?.id ? (user?.name || "Me") : (selectedContact?.name || "User")}
                      email={msg.senderId === user?.id ? user?.email : selectedContact?.email}
                      size="sm"
                      className="shrink-0"
                    />
                    <div className={`flex-1 ${msg.senderId === user?.id ? "text-right" : ""}`}>
                      <div className={`inline-block px-3 py-2 rounded-lg max-w-[80%] ${
                        msg.senderId === user?.id ? "bg-primary text-primary-foreground" : "bg-muted"
                      }`}>
                        <MessageAttachmentContent message={msg.message} className="text-sm whitespace-pre-wrap" />
                        <div className="flex items-center gap-1 mt-1 justify-end">
                          <span className="text-[10px] opacity-70">
                            {msg.pending ? "Sending…" : formatDistanceToNow(new Date(msg.createdAt), { addSuffix: true })}
                          </span>
                          {msg.senderId === user?.id && (
                            <MessageStatusTicks status={msg.status || "sent"} deliveredAt={msg.deliveredAt} readAt={msg.readAt} isRead={msg.isRead} />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                {isPeerTyping && <div className="flex justify-start"><TypingIndicator /></div>}
                <div ref={messagesEndRef} />
              </div>
            )}
          </ScrollArea>

          <div className="flex gap-2 p-3 border-t shrink-0 bg-card">
            <ChatAttachmentButton onSelect={(file) => handleSendAttachment(file)} disabled={sendMutation.isPending || uploadingAudio} />
            <Input
              placeholder="Type a message..."
              value={message}
              onChange={(e) => handleTyping(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
              disabled={sendMutation.isPending}
              className="flex-1"
            />
            {message.trim() ? (
              <Button onClick={handleSend} disabled={sendMutation.isPending || uploadingAudio} size="icon">
                {sendMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            ) : (
              <VoiceRecorderControls onSendAudio={handleSendAudio} disabled={sendMutation.isPending || uploadingAudio} />
            )}
          </div>
        </>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
          <MessageSquare className="h-14 w-14 text-muted-foreground mb-4" />
          <p className="text-lg font-semibold">Select a contact</p>
          <p className="text-sm text-muted-foreground mt-1">Choose a seller{showRidersTab ? " or rider" : ""} from the list to start messaging.</p>
        </div>
      )}
    </div>
  );

  return (
    <DashboardLayout role="agent">
      <div className="flex h-[calc(100vh-64px)] overflow-hidden">
        {/* Contact sidebar with tabs */}
        <div className={`w-80 shrink-0 border-r flex flex-col bg-card ${selectedUserId ? "hidden md:flex" : "flex"}`}>
          {contactsLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : (
            <Tabs defaultValue="team" className="flex flex-col h-full">
              <div className="border-b px-3 pt-3">
                <TabsList className="w-full">
                  {tabItems.map((t) => (
                    <TabsTrigger key={t.value} value={t.value} className="flex-1 flex items-center justify-center gap-1.5" data-testid={`tab-dm-${t.value}`}>
                      {t.value === "riders" ? <Bike className="h-3.5 w-3.5" /> : t.value === "sellers" ? <Store className="h-3.5 w-3.5" /> : null}
                      {t.label}
                      {t.count > 0 && <Badge variant="secondary" className="text-[10px] px-1 py-0 ml-1">{t.count}</Badge>}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>
              {tabItems.map((t) => (
                <TabsContent key={t.value} value={t.value} className="flex flex-col flex-1 min-h-0 mt-0">
                  <ContactList
                    contacts={contactsFor(t.value as Tab)}
                    selectedUserId={selectedUserId}
                    onSelect={setSelectedUserId}
                    emptyText={emptyFor(t.value as Tab)}
                  />
                </TabsContent>
              ))}
            </Tabs>
          )}
        </div>

        {chatPanel}
      </div>
    </DashboardLayout>
  );
}
