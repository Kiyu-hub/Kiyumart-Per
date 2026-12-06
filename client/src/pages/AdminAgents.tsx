import { useState } from "react";
import { useLocation } from "wouter";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { MobileSellerShell, StatusBadge, EmptyState, Spinner, PrimaryButton, Ico, MI, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { PhoneSearch, ListRow, Thumb, Initial, Sheet, FormRow, PlainInput } from "@/components/mobile/AdminPhone";
import { useQuery, useMutation } from "@tanstack/react-query";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Search, User, Plus, UserCog } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest, queryClient } from "@/lib/queryClient";
import UserAvatar from "@/components/UserAvatar";

interface Agent {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  profileImage?: string | null;
  isActive: boolean;
  isApproved: boolean;
  createdAt: string;
}

const addAgentSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  phone: z.string().min(10, "Phone number must be at least 10 characters"),
});

type AddAgentFormData = z.infer<typeof addAgentSchema>;

/** Add an agent on phones: same fields and checks as the desktop dialog. */
function PhoneAddAgent({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { toast } = useToast();
  const form = useForm<AddAgentFormData>({ resolver: zodResolver(addAgentSchema), defaultValues: { name: "", email: "", password: "", phone: "" } });
  const create = useMutation({
    mutationFn: async (data: AddAgentFormData) => apiRequest("POST", "/api/users", { ...data, role: "agent" }),
    onSuccess: () => {
      toast({ title: "Agent added", description: "They can sign in now." });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      form.reset();
      onClose();
    },
    onError: (error: any) => toast({ title: "Couldn't add the agent", description: error.message || "Try again.", variant: "destructive" }),
  });
  const w = form.watch;
  const err = (k: keyof AddAgentFormData) => form.formState.errors[k]?.message;
  const setV = (k: keyof AddAgentFormData, v: string) => form.setValue(k, v, { shouldValidate: form.formState.isSubmitted });
  return (
    <Sheet open={open} onClose={onClose} title="Add a support agent">
      <div style={{ margin: "0 -24px" }}>
        <FormRow label="Full name" error={err("name")}><PlainInput value={w("name")} onChange={(v) => setV("name", v)} placeholder="e.g. Esi Mensah" /></FormRow>
        <FormRow label="Email" error={err("email")}><PlainInput type="email" value={w("email")} onChange={(v) => setV("email", v)} /></FormRow>
        <FormRow label="Phone" error={err("phone")}><PlainInput type="tel" value={w("phone")} onChange={(v) => setV("phone", v)} /></FormRow>
        <FormRow label="First password" error={err("password")} hint="At least 8 characters. Share it with them privately."><PlainInput type="password" value={w("password")} onChange={(v) => setV("password", v)} /></FormRow>
      </div>
      <div style={{ marginTop: 14 }}><PrimaryButton disabled={create.isPending} onClick={form.handleSubmit((d) => create.mutate(d))}>{create.isPending ? "Adding…" : "Add agent"}</PrimaryButton></div>
    </Sheet>
  );
}

function AddAgentDialog() {
  const [open, setOpen] = useState(false);
  const { toast } = useToast();

  const form = useForm<AddAgentFormData>({
    resolver: zodResolver(addAgentSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      phone: "",
    },
  });

  const createAgentMutation = useMutation({
    mutationFn: async (data: AddAgentFormData) => {
      return apiRequest("POST", "/api/users", { ...data, role: "agent" });
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Agent created successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      form.reset();
      setOpen(false);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create agent",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: AddAgentFormData) => {
    createAgentMutation.mutate(data);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button data-testid="button-add-agent" className="gap-2">
          <Plus className="h-4 w-4" />
          Add Customer Agent
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add New Customer Agent</DialogTitle>
          <DialogDescription>
            Create a new customer support agent account
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="John Doe" {...field} data-testid="input-agent-name" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                        <Input type="email" placeholder="customer-agent@example.com" {...field} data-testid="input-agent-email" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Password</FormLabel>
                  <FormControl>
                    <Input type="password" placeholder="••••••••" {...field} data-testid="input-agent-password" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone</FormLabel>
                  <FormControl>
                    <Input placeholder="+233 XX XXX XXXX" {...field} data-testid="input-agent-phone" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                data-testid="button-cancel-agent"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createAgentMutation.isPending}
                data-testid="button-submit-agent"
              >
                {createAgentMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create Customer Agent
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminAgents() {
  const { user, isAuthenticated } = useAuth();
  const [searchTerm, setSearchTerm] = useState("");
  const [phoneAdd, setPhoneAdd] = useState(false);
  const { isMobile } = useMobileDevice();
  const [, navigate] = useLocation();

  const { data: agents = [], isLoading } = useQuery<Agent[]>({
    queryKey: ["/api/users", "agent"],
    queryFn: async () => {
      const res = await fetch("/api/users?role=agent");
      if (!res.ok) throw new Error("Failed to fetch agents");
      return res.json();
    },
    enabled: isAuthenticated && (user?.role === "admin" || user?.role === "super_admin"),
  });

  const filteredAgents = agents.filter((agent) =>
    agent.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    agent.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Phone (approved design, 6 Dec 2026): agent list; tap opens their user page.
  if (isMobile) {
    const P = sellerPalette();
    return (
      <MobileSellerShell title="Support agents" testId="m-admin-agents"
        right={<button type="button" aria-label="Add agent" onClick={() => setPhoneAdd(true)} style={{ width: 44, height: 44, border: "none", background: "transparent", display: "grid", placeItems: "center", cursor: "pointer", color: P.ink }}><Ico d={Plus} size={24} /></button>}>
        <PhoneSearch value={searchTerm} onChange={setSearchTerm} placeholder="Search agents" />
        {isLoading ? <Spinner /> : filteredAgents.length === 0 ? (
          <EmptyState icon={MI.headphones} title="No agents found" text={searchTerm ? "Try a different search." : "Add one with the + button."} />
        ) : (
          <div style={{ padding: "4px 24px 0" }}>
            {filteredAgents.map((a, i) => (
              <ListRow key={a.id} last={i === filteredAgents.length - 1} onClick={() => navigate(`/admin/users/${a.id}`)} testId={`m-agent-${a.id}`}
                lead={a.profileImage ? <Thumb src={a.profileImage} size={42} round /> : <Initial name={a.name} />}
                title={a.name} sub={[a.email, a.phone].filter(Boolean).join(" · ")}
                right={<StatusBadge tone={a.isActive ? "ok" : "wait"}>{a.isActive ? "Active" : "Paused"}</StatusBadge>} />
            ))}
          </div>
        )}
        <PhoneAddAgent open={phoneAdd} onClose={() => setPhoneAdd(false)} />
      </MobileSellerShell>
    );
  }

  return (
    <DashboardLayout role={user?.role as any}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Customer Support Agents</h1>
            <p className="text-muted-foreground">Manage customer support agents</p>
          </div>
          <AddAgentDialog />
        </div>

        <div className="flex items-center gap-4">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search agents..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
              data-testid="input-search-agents"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center p-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : filteredAgents.length === 0 ? (
          <Card className="p-12">
            <div className="text-center">
              <UserCog className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">No agents found</h3>
              <p className="text-muted-foreground mb-6">
                {searchTerm ? "Try adjusting your search" : "Get started by adding your first customer agent"}
              </p>
              {!searchTerm && <AddAgentDialog />}
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredAgents.map((agent) => (
              <Card key={agent.id} className="p-6" data-testid={`agent-card-${agent.id}`}>
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      profileImage={agent.profileImage || null}
                      name={agent.name}
                      email={agent.email}
                      size="lg"
                    />
                    <div>
                      <h3 className="font-semibold" data-testid={`agent-name-${agent.id}`}>
                        {agent.name}
                      </h3>
                      <Badge variant={agent.isActive ? "default" : "secondary"} data-testid={`agent-status-${agent.id}`}>
                        {agent.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                  </div>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <User className="h-4 w-4" />
                    <span data-testid={`agent-email-${agent.id}`}>{agent.email}</span>
                  </div>
                  {agent.phone && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <span>📱</span>
                      <span data-testid={`agent-phone-${agent.id}`}>{agent.phone}</span>
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
