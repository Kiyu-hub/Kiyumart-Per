import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { STORE_TYPES, isFoodStoreType } from "@shared/storeTypes";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/lib/auth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Loader2, Plus, Store, Trash2 } from "lucide-react";

type ManagedStore = {
  id: string;
  name: string;
  description?: string | null;
  storeType?: string | null;
  businessType?: string | null;
  commissionEnabled?: boolean | null;
  isActive?: boolean | null;
  productCount?: number;
  createdAt?: string | null;
};

function storeTypeLabel(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function SuperAdminMyStores() {
  const [, navigate] = useLocation();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [storeType, setStoreType] = useState<string>("clothing");
  const [commissionEnabled, setCommissionEnabled] = useState(true);
  const [storeToRemove, setStoreToRemove] = useState<ManagedStore | null>(null);
  const [removeConfirmation, setRemoveConfirmation] = useState("");

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || user?.role !== "super_admin")) {
      navigate("/auth");
    }
  }, [authLoading, isAuthenticated, navigate, user?.role]);

  const { data: stores = [], isLoading, isError: storesError, refetch: refetchStores } = useQuery<ManagedStore[]>({
    queryKey: ["/api/admin/my-stores"],
    enabled: isAuthenticated && user?.role === "super_admin",
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/admin/my-stores", {
        name: name.trim(),
        description: description.trim(),
        storeType,
        commissionEnabled,
      });
      return response.json();
    },
    onSuccess: async () => {
      toast({ title: "Store created", description: "It is now listed with the platform's other stores." });
      setName("");
      setDescription("");
      setStoreType("clothing");
      setCommissionEnabled(true);
      await queryClient.invalidateQueries({ queryKey: ["/api/admin/my-stores"] });
      await queryClient.invalidateQueries({ queryKey: ["/api/stores"] });
    },
    onError: (error: any) => toast({
      title: "Store creation failed",
      description: error?.message || "Could not create the managed store.",
      variant: "destructive",
    }),
  });

  const commissionMutation = useMutation({
    mutationFn: async ({ storeId, enabled }: { storeId: string; enabled: boolean }) => {
      const response = await apiRequest("PATCH", `/api/stores/${storeId}`, { commissionEnabled: enabled });
      return response.json();
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["/api/admin/my-stores"] });
      toast({ title: "Commission setting updated", description: "This setting applies to new orders only." });
    },
    onError: (error: any) => toast({
      title: "Could not update commission",
      description: error?.message || "The store setting was not changed.",
      variant: "destructive",
    }),
  });

  const enterMutation = useMutation({
    mutationFn: (storeId: string) => apiRequest("POST", `/api/admin/my-stores/${storeId}/enter`),
    onSuccess: () => window.location.assign("/seller"),
    onError: (error: any) => toast({
      title: "Could not open store",
      description: error?.message || "Could not enter store management mode.",
      variant: "destructive",
    }),
  });

  const removeMutation = useMutation({
    mutationFn: async ({ storeId, confirmStoreName }: { storeId: string; confirmStoreName: string }) => {
      const response = await apiRequest("DELETE", `/api/admin/my-stores/${storeId}`, { confirmStoreName });
      return response.json();
    },
    onSuccess: async (result) => {
      setStoreToRemove(null);
      setRemoveConfirmation("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/admin/my-stores"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/stores"] }),
      ]);
      const failures = Array.isArray(result?.paystackDeactivationFailures) ? result.paystackDeactivationFailures : [];
      const deactivatedCount = Number(result?.paystackSubaccountsDeactivated || 0);
      const stillUsed = result?.paystackSubaccountStillUsedByActiveStore === true;
      toast({
        title: failures.length ? "Store removed; Paystack cleanup will retry" : "Store removed from the marketplace",
        description: failures.length
          ? `Its products are inactive and financial history is preserved. ${failures.length} Paystack account(s) could not be disabled; background reconciliation will retry.`
          : stillUsed
            ? "Its products are inactive and financial history is preserved. The Paystack account remains active because another active store uses it."
            : deactivatedCount
              ? "Its products are inactive, its orphaned Paystack account was disabled, and financial history is preserved."
              : "Its products are inactive. Order, payment, payout, accounting, and seller-account history is preserved.",
        ...(failures.length ? { variant: "destructive" as const } : {}),
      });
    },
    onError: (error: any) => toast({
      title: "Could not remove store",
      description: error?.message || "The store was not changed.",
      variant: "destructive",
    }),
  });

  if (authLoading || !isAuthenticated || user?.role !== "super_admin") {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  return (
    <DashboardLayout role="super_admin">
      <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My stores</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Create platform stores you own, then manage each with the seller dashboard. Your super-admin account stays unchanged.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Plus className="h-5 w-5" />Create a store</CardTitle>
            <CardDescription>These stores appear in the regular marketplace and seller listings.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-4 md:grid-cols-2"
              onSubmit={(event) => { event.preventDefault(); createMutation.mutate(); }}
            >
              <label className="space-y-2 text-sm font-medium">
                Store name
                <Input required minLength={3} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              <label className="space-y-2 text-sm font-medium">
                Store type
                <select
                  value={storeType}
                  onChange={(event) => setStoreType(event.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {STORE_TYPES.map((type) => <option key={type} value={type}>{storeTypeLabel(type)}</option>)}
                </select>
              </label>
              <label className="space-y-2 text-sm font-medium md:col-span-2">
                Description
                <Textarea maxLength={2000} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
              </label>
              <label className="flex items-center gap-2 text-sm md:col-span-2">
                <input type="checkbox" checked={commissionEnabled} onChange={(event) => setCommissionEnabled(event.target.checked)} />
                Apply platform commission to new orders
              </label>
              <div className="md:col-span-2">
                <Button type="submit" disabled={createMutation.isPending || name.trim().length < 3}>
                  {createMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                  Create store
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Stores you own</h2>
            <Badge variant="secondary">{stores.length}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Remove a store you own from the marketplace when needed. Its active catalog is disabled; financial and seller history is retained.
          </p>
          {isLoading ? (
            <div className="flex justify-center py-10"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>
          ) : storesError ? (
            <Card><CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <p className="text-sm text-destructive">Could not load your managed stores.</p>
              <Button type="button" variant="outline" onClick={() => void refetchStores()}>Try again</Button>
            </CardContent></Card>
          ) : stores.length === 0 ? (
            <Card><CardContent className="flex flex-col items-center py-12 text-center">
              <Store className="mb-3 h-9 w-9 text-muted-foreground" />
              <p className="font-medium">No managed stores yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Create one above to start managing its products and orders.</p>
            </CardContent></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {stores.map((store) => (
                <Card key={store.id} className="flex flex-col">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <CardTitle className="truncate text-lg">{store.name}</CardTitle>
                        <CardDescription>{storeTypeLabel(store.storeType || "store")}</CardDescription>
                      </div>
                      <Badge variant={store.commissionEnabled === false ? "outline" : "secondary"}>
                        {store.commissionEnabled === false ? "Commission off" : "Commission on"}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col">
                    <p className="line-clamp-3 min-h-12 text-sm text-muted-foreground">{store.description || "No description added."}</p>
                    <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                      <span>{store.productCount ?? 0} products</span>
                      <span>{isFoodStoreType(store.storeType) ? "Food store" : "Marketplace store"}</span>
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-3 border-t pt-4">
                      <div>
                        <p className="text-sm font-medium">Platform commission</p>
                        <p className="text-xs text-muted-foreground">Applies to new orders</p>
                      </div>
                      <Switch
                        checked={store.commissionEnabled !== false}
                        onCheckedChange={(enabled) => commissionMutation.mutate({ storeId: store.id, enabled })}
                        disabled={commissionMutation.isPending}
                        aria-label={`Apply platform commission to ${store.name}`}
                      />
                    </div>
                    <Button className="mt-4 w-full" onClick={() => enterMutation.mutate(store.id)} disabled={enterMutation.isPending}>
                      {enterMutation.isPending && enterMutation.variables === store.id
                        ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        : <Store className="mr-2 h-4 w-4" />}
                      Manage store
                    </Button>
                    <Button
                      className="mt-2 w-full"
                      variant="outline"
                      onClick={() => { setStoreToRemove(store); setRemoveConfirmation(""); }}
                      disabled={removeMutation.isPending}
                      aria-label={`Remove ${store.name} from the marketplace`}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Remove store
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>
      <AlertDialog
        open={storeToRemove !== null}
        onOpenChange={(open) => {
          if (!open && !removeMutation.isPending) {
            setStoreToRemove(null);
            setRemoveConfirmation("");
          }
        }}
      >
        <AlertDialogContent className="w-[calc(100vw-2rem)] sm:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {storeToRemove?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This takes the store off the marketplace, deactivates its products, and removes its cart links. Existing orders, payments, payouts, accounting history, and the seller account are retained. Type the exact store name to confirm.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input
            value={removeConfirmation}
            onChange={(event) => setRemoveConfirmation(event.target.value)}
            placeholder={storeToRemove?.name || "Store name"}
            aria-label="Type the exact store name to confirm removal"
            autoComplete="off"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={
                !storeToRemove ||
                removeConfirmation.trim() !== storeToRemove.name ||
                removeMutation.isPending
              }
              onClick={(event) => {
                event.preventDefault();
                if (!storeToRemove || removeConfirmation.trim() !== storeToRemove.name) return;
                removeMutation.mutate({ storeId: storeToRemove.id, confirmStoreName: removeConfirmation });
              }}
            >
              {removeMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
              Remove store
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}
