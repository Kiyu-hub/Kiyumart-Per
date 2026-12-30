import { useMobileDevice } from "@/hooks/useMobileDevice";
import { MobileSellerShell, Pills, StatusBadge, EmptyState, Spinner, MI } from "@/components/mobile/MobileSellerShell";
import { PhoneSearch, ListRow, Thumb, Initial, SmallButton } from "@/components/mobile/AdminPhone";
import { goBack } from "@/lib/navigation";
import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { apiRequest, fetchApiJson, queryClient } from "@/lib/queryClient";
import DashboardLayout from "@/components/DashboardLayout";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Search, Store, Plus, Edit, Trash2, ArrowLeft, Eye, ShieldCheck, ShieldX, ShieldAlert, X } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import MediaUploadInput from "@/components/MediaUploadInput";
import { isFoodStoreType, STORE_KIND_LABELS, type StoreKind } from "@shared/storeTypes";

interface StoreType {
  id: string;
  name: string;
  description: string | null;
  logo: string | null;
  primarySellerId: string | null;
  isActive: boolean;
  isApproved: boolean;
  isListed: boolean;
  productCount?: number;
  totalProductCount?: number;
  totalOrders?: number;
  sellerName?: string | null;
  sellerEmail?: string | null;
  location?: string | null;
  deletedAt?: string | null;
  commissionEnabled?: boolean;
  createdAt: string;
  verificationStatus?: string | null;
  verificationDocFront?: string | null;
  verificationDocBack?: string | null;
  verificationSelfie?: string | null;
  verificationAppliedAt?: string | null;
  verificationRejectionReason?: string | null;
  storeType?: string | null;
  businessType?: string | null;
}

interface Seller {
  id: string;
  name: string;
  email: string;
}

const generalStoreTypeOptions = [
  { value: "clothing", label: "Clothing & Fashion" },
  { value: "electronics", label: "Electronics" },
  { value: "beauty_cosmetics", label: "Beauty & Cosmetics" },
  { value: "home_garden", label: "Home & Garden" },
  { value: "sports_fitness", label: "Sports & Fitness" },
  { value: "books_media", label: "Books & Media" },
  { value: "toys_games", label: "Toys & Games" },
  { value: "automotive", label: "Automotive" },
  { value: "health_wellness", label: "Health & Wellness" },
] as const;
const foodStoreTypeOptions = [
  { value: "food_beverages", label: "Food & Beverages (Local Vendor)" },
  { value: "restaurant", label: "Restaurant" },
] as const;

const storeSchema = z.object({
  name: z.string().min(3, "Store name must be at least 3 characters"),
  description: z.string().min(10, "Description must be at least 10 characters"),
  logo: z.string().optional(),
  storeType: z.enum(["clothing", "electronics", "food_beverages", "beauty_cosmetics", "home_garden", "sports_fitness", "books_media", "toys_games", "automotive", "health_wellness", "restaurant"], {
    required_error: "Please select a store type",
  }),
  primarySellerId: z.string().min(1, "Please select a seller"),
});

type StoreFormData = z.infer<typeof storeSchema>;

function CreateStoreDialog({ sellers }: { sellers: Seller[] }) {
  const [open, setOpen] = useState(false);
  const [businessKind, setBusinessKind] = useState<"general" | "food">("general");
  const { toast } = useToast();
  const visibleStoreTypeOptions = businessKind === "food" ? foodStoreTypeOptions : generalStoreTypeOptions;

  const form = useForm<StoreFormData>({
    resolver: zodResolver(storeSchema),
    defaultValues: {
      name: "",
      description: "",
      logo: "",
      storeType: undefined,
      primarySellerId: "",
    },
  });

  const createStoreMutation = useMutation({
    mutationFn: async (data: StoreFormData) => {
      const newStore = {
        name: data.name,
        description: data.description,
        logo: data.logo || "",
        storeType: data.storeType,
        primarySellerId: data.primarySellerId,
        isActive: true,
        isApproved: true,
      };
      return apiRequest("POST", "/api/stores", newStore);
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Store created successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/stores"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stores"] });
      form.reset();
      setOpen(false);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create store",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: StoreFormData) => {
    createStoreMutation.mutate(data);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button data-testid="button-create-store" className="gap-2">
          <Plus className="h-4 w-4" />
          Create New Store
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Create New Store</DialogTitle>
          <DialogDescription>
            Add a new store to the platform
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Store Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Amazing Store" {...field} data-testid="input-store-name" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Tell customers about this store..."
                      className="min-h-[100px]"
                      {...field}
                      data-testid="input-store-description"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="logo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Store Logo (Optional)</FormLabel>
                  <FormControl>
                    <Input placeholder="https://example.com/logo.png" {...field} data-testid="input-store-logo" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Business kind toggle — never mix food and general store types. */}
            <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-2" data-testid="store-business-kind">
              <FormLabel>Business Kind</FormLabel>
              <p className="text-xs text-muted-foreground">
                Pick the kind of business — controls which store types you can pick.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant={businessKind === "general" ? "default" : "outline"}
                  onClick={() => {
                    setBusinessKind("general");
                    form.setValue("storeType", undefined as any);
                  }}
                  data-testid="store-kind-general"
                >
                  🏬 General Store
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={businessKind === "food" ? "default" : "outline"}
                  onClick={() => {
                    setBusinessKind("food");
                    form.setValue("storeType", undefined as any);
                  }}
                  data-testid="store-kind-food"
                >
                  🛵 Restaurant / Local Vendor
                </Button>
              </div>
            </div>

            <FormField
              control={form.control}
              name="storeType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{businessKind === "food" ? "Food Business Type" : "Store Type"}</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger data-testid="select-store-type">
                        <SelectValue placeholder={businessKind === "food" ? "Select food business type" : "Select store type"} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {visibleStoreTypeOptions.map((type) => (
                        <SelectItem key={type.value} value={type.value}>
                          {type.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="primarySellerId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Assign Seller</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger data-testid="select-seller">
                        <SelectValue placeholder="Select a seller" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {sellers.map((seller) => (
                        <SelectItem key={seller.id} value={seller.id}>
                          {seller.name} ({seller.email})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                data-testid="button-cancel"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createStoreMutation.isPending}
                data-testid="button-submit-store"
              >
                {createStoreMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Create Store
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function VerificationReviewDialog({ store, onClose }: { store: StoreType; onClose: () => void }) {
  const { toast } = useToast();
  const { user } = useAuth();
  const [rejectReason, setRejectReason] = useState("");
  const [showRejectInput, setShowRejectInput] = useState(false);
  const isSuperAdmin = user?.role === "super_admin";

  const approveMutation = useMutation({
    mutationFn: () => apiRequest("POST", `/api/admin/stores/${store.id}/approve-verification`),
    onSuccess: () => {
      toast({ title: "Store verified!", description: `${store.name} is now verified.` });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/stores"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stores"] });
      onClose();
    },
    onError: (e: any) => toast({ title: e?.message || "Failed", variant: "destructive" }),
  });

  const rejectMutation = useMutation({
    mutationFn: () => apiRequest("POST", `/api/admin/stores/${store.id}/reject-verification`, { reason: rejectReason }),
    onSuccess: () => {
      toast({ title: "Application rejected", description: "The seller has been notified." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/stores"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stores"] });
      onClose();
    },
    onError: (e: any) => toast({ title: e?.message || "Failed", variant: "destructive" }),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-xl rounded-2xl bg-background border shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div>
            <h2 className="text-lg font-bold">Verification Review</h2>
            <p className="text-sm text-muted-foreground">{store.name}</p>
          </div>
          <button onClick={onClose} className="rounded-full p-1 hover:bg-muted">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
          {store.verificationAppliedAt && (
            <p className="text-xs text-muted-foreground">Applied: {new Date(store.verificationAppliedAt).toLocaleString()}</p>
          )}

          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Ghana Card Front", url: store.verificationDocFront },
              { label: "Ghana Card Back", url: store.verificationDocBack },
              { label: "Selfie with Card", url: store.verificationSelfie },
            ].map(({ label, url }) => (
              <div key={label} className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">{label}</p>
                {url ? (
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    <img src={url} alt={label} className="w-full aspect-video object-cover rounded-lg border hover:opacity-80 transition-opacity" />
                  </a>
                ) : (
                  <div className="w-full aspect-video bg-muted rounded-lg border flex items-center justify-center text-xs text-muted-foreground">No image</div>
                )}
              </div>
            ))}
          </div>

          {!showRejectInput ? (
            <div className="flex gap-3 pt-2">
              {isSuperAdmin && (
                <>
                  <button
                    onClick={() => approveMutation.mutate()}
                    disabled={approveMutation.isPending}
                    className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-blue-600 text-white py-2.5 text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
                  >
                    {approveMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                    Approve & Verify
                  </button>
                  <button
                    onClick={() => setShowRejectInput(true)}
                    className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-red-300 text-red-600 py-2.5 text-sm font-semibold hover:bg-red-50 dark:hover:bg-red-900/20"
                  >
                    <ShieldX className="h-4 w-4" />
                    Reject
                  </button>
                </>
              )}
              {!isSuperAdmin && (
                <p className="text-sm text-muted-foreground">Only super admins can approve or reject verification applications.</p>
              )}
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              <p className="text-sm font-medium">Reason for rejection</p>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={3}
                placeholder="Explain why the application was not approved..."
                className="w-full rounded-lg border bg-muted/40 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring resize-none"
              />
              <div className="flex gap-3">
                <button
                  onClick={() => { setShowRejectInput(false); setRejectReason(""); }}
                  className="flex-1 rounded-lg border py-2.5 text-sm font-medium hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  onClick={() => rejectMutation.mutate()}
                  disabled={rejectMutation.isPending || !rejectReason.trim()}
                  className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-red-600 text-white py-2.5 text-sm font-semibold hover:bg-red-700 disabled:opacity-50"
                >
                  {rejectMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Confirm Rejection
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AdminStoresList() {
  const [searchQuery, setSearchQuery] = useState("");
  const { isMobile } = useMobileDevice();
  const [activeKind, setActiveKind] = useState<"all" | StoreKind>("all");
  const [reviewingStore, setReviewingStore] = useState<StoreType | null>(null);
  const [, navigate] = useLocation();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();

  const { data: myAdminPermissions } = useQuery<{ canDeleteStoreData?: boolean }>({
    queryKey: ["/api/admin/my-permissions"],
    enabled: isAuthenticated && user?.role === "super_admin",
  });

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || (user?.role !== "admin" && user?.role !== "super_admin"))) {
      navigate("/auth");
    }
  }, [isAuthenticated, authLoading, user, navigate]);

  const { data: stores = [], isLoading: storesLoading } = useQuery<StoreType[]>({
    queryKey: ["/api/admin/stores"],
    enabled: isAuthenticated && (user?.role === "admin" || user?.role === "super_admin"),
  });

  const { data: sellers = [] } = useQuery<Seller[]>({
    queryKey: ["/api/users", "seller"],
    queryFn: () => fetchApiJson<Seller[]>("/api/users?role=seller"),
    enabled: isAuthenticated && (user?.role === "admin" || user?.role === "super_admin"),
  });

  const deleteStoreMutation = useMutation({
    mutationFn: async ({ storeId, storeName }: { storeId: string; storeName: string }) => {
      const response = await apiRequest("DELETE", `/api/stores/${storeId}`, { confirmStoreName: storeName });
      return response.json();
    },
    onSuccess: (result) => {
      const failures = Array.isArray(result?.paystackDeactivationFailures) ? result.paystackDeactivationFailures : [];
      const deactivatedCount = Number(result?.paystackSubaccountsDeactivated || 0);
      const stillUsed = result?.paystackSubaccountStillUsedByActiveStore === true;
      toast({
        title: failures.length ? "Store removed; Paystack cleanup will retry" : "Store removed",
        description: failures.length
          ? `Its storefront is hidden and financial history is preserved. ${failures.length} Paystack account(s) could not be disabled; background reconciliation will retry.`
          : stillUsed
            ? "Its storefront is hidden and financial history is preserved. The Paystack account remains active because another active store uses it."
            : deactivatedCount
              ? "Its storefront is hidden, its orphaned Paystack account was disabled, and financial history is preserved."
              : "Its storefront is hidden. Order and financial history remains available for audit.",
        ...(failures.length ? { variant: "destructive" as const } : {}),
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/stores"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stores"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/sellers"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete store",
        variant: "destructive",
      });
    },
  });

  const listingMutation = useMutation({
    mutationFn: async ({ store, isListed }: { store: StoreType; isListed: boolean }) => {
      const response = await apiRequest("PATCH", `/api/admin/stores/${store.id}/listing`, { isListed });
      return await response.json() as StoreType;
    },
    onSuccess: (updatedStore) => {
      toast({
        title: updatedStore.isListed ? "Store listed" : "Store hidden",
        description: updatedStore.isListed
          ? "The store is now visible in the marketplace."
          : "The store is no longer visible in the marketplace.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/stores"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stores"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
    },
    onError: (error: any) => {
      toast({
        title: "Couldn't update marketplace visibility",
        description: error.userMessage || error.message || "Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleDelete = (store: StoreType) => {
    const typedName = window.prompt(
      `This hides the store and deactivates its catalog. Orders, payment/payout history, and the seller account are preserved.\n\nType "${store.name}" to continue.`,
    );
    if (typedName === null) return;
    if (typedName !== store.name) {
      toast({ title: "Store not removed", description: "The store name did not match.", variant: "destructive" });
      return;
    }
    deleteStoreMutation.mutate({ storeId: store.id, storeName: typedName });
  };

  // Treat a store as "food" if its storeType is food_beverages/restaurant OR its
  // businessType is local_vendor/restaurant. Anything else is general.
  const matchesActiveKind = (s: StoreType) => {
    if (activeKind === "all") return true;
    const food = isFoodStoreType(s.storeType) || s.businessType === "local_vendor" || s.businessType === "restaurant";
    return activeKind === "food" ? food : !food;
  };

  const generalCount = stores.filter((s) => !isFoodStoreType(s.storeType) && s.businessType !== "local_vendor" && s.businessType !== "restaurant").length;
  const foodCount = stores.length - generalCount;

  const filteredStores = stores
    .filter(matchesActiveKind)
    .filter(s => (s.name?.toLowerCase() || '').includes(searchQuery.toLowerCase()));

  if (authLoading || !isAuthenticated || (user?.role !== "admin" && user?.role !== "super_admin")) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Phone: a list of shops instead of a wide table (6 Dec 2026).
  if (isMobile) {
    const verText = (v?: string | null) => v === "approved" ? { t: "Verified", tone: "ok" as const } : v === "pending" ? { t: "Waiting for review", tone: "act" as const } : v === "rejected" ? { t: "Not verified", tone: "no" as const } : null;
    return (
      <MobileSellerShell title="All Stores" testId="m-admin-stores">
        <Pills items={[{ value: "all", label: "All Stores", count: stores.length }, { value: "general", label: "Shops", count: generalCount }, { value: "food", label: "Food", count: foodCount }]} value={activeKind} onChange={(v) => setActiveKind(v as "all" | StoreKind)} />
        <PhoneSearch value={searchQuery} onChange={setSearchQuery} placeholder="Search shops" />
        <div style={{ padding: "4px 24px 0" }}><CreateStoreDialog sellers={sellers} /></div>
        {storesLoading ? <Spinner /> : filteredStores.length === 0 ? <EmptyState icon={MI.store} title={searchQuery ? "No shops found" : "No shops yet"} /> : (
          <div style={{ padding: "4px 24px 0" }}>
            {filteredStores.map((st, i) => {
              const v = verText(st.verificationStatus);
              return (
                <ListRow key={st.id} last={i === filteredStores.length - 1} onClick={() => navigate(`/admin/stores/${st.id}`)} testId={`m-store-${st.id}`}
                  lead={st.logo ? <Thumb src={st.logo} size={44} /> : <Initial name={st.name} />}
                  title={st.name}
                  sub={<>{st.sellerName || "No seller assigned"}{st.sellerEmail ? ` · ${st.sellerEmail}` : ""}<br />{(st.storeType || st.businessType || "store").replace(/_/g, " ")} · {st.location || "Location unavailable"}<br />{st.productCount || 0} active / {st.totalProductCount || 0} products · {st.totalOrders || 0} orders · {st.isActive ? "Open" : "Closed"} · {st.isListed ? "Listed" : "Hidden"}<br />{st.description || "No description"}</>}
                  right={
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                      {v ? <StatusBadge tone={v.tone}>{v.t}</StatusBadge> : null}
                      {user?.role === "super_admin" && !st.deletedAt && (!st.isListed || (st.productCount || 0) === 0) && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            listingMutation.mutate({ store: st, isListed: !st.isListed });
                          }}
                          disabled={listingMutation.isPending}
                          style={{ color: st.isListed ? "#b91c1c" : "#00796B", fontSize: 12, fontWeight: 600, opacity: listingMutation.isPending ? 0.5 : 1 }}
                          data-testid={`button-store-listing-${st.id}`}
                        >
                          {st.isListed ? "Hide from marketplace" : "List in marketplace"}
                        </button>
                      )}
                      {user?.role === "super_admin" && myAdminPermissions?.canDeleteStoreData && (
                        <button
                          type="button"
                          onClick={(event) => { event.stopPropagation(); handleDelete(st); }}
                          disabled={deleteStoreMutation.isPending}
                          style={{ color: "#b91c1c", fontSize: 12, fontWeight: 600, opacity: deleteStoreMutation.isPending ? 0.5 : 1 }}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  } />
              );
            })}
          </div>
        )}
        {filteredStores.some((st) => st.verificationStatus === "pending") && (
          <div style={{ padding: "16px 24px 0", display: "flex", flexDirection: "column", gap: 8 }}>
            {filteredStores.filter((st) => st.verificationStatus === "pending").map((st) => (
              <SmallButton key={st.id} onClick={() => setReviewingStore(st)}>Review {st.name}</SmallButton>
            ))}
          </div>
        )}
    {reviewingStore && (
          <VerificationReviewDialog
            store={reviewingStore}
            onClose={() => setReviewingStore(null)}
          />
        )}
      </MobileSellerShell>
    );
  }

  return (
    <>
    <DashboardLayout role={user?.role as any} showBackButton>
      <div className="p-8">
          <div className="flex items-center gap-4 mb-6">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => goBack()}
              data-testid="button-back"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex-1">
              <h1 className="text-3xl font-bold text-foreground" data-testid="heading-stores">All Stores</h1>
              <p className="text-muted-foreground mt-1">Store profiles, sellers, product activity, orders, visibility and verification in one place.</p>
            </div>
            <CreateStoreDialog sellers={sellers} />
          </div>

          {/* Business-kind tabs — general stores and food businesses never mix. */}
          <div className="mb-4 flex flex-wrap gap-2" data-testid="store-kind-tabs">
            <Button
              variant={activeKind === "all" ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveKind("all")}
              data-testid="store-kind-tab-all"
            >
              All Stores ({stores.length})
            </Button>
            <Button
              variant={activeKind === "general" ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveKind("general")}
              data-testid="store-kind-tab-general"
            >
              {STORE_KIND_LABELS.general} ({generalCount})
            </Button>
            <Button
              variant={activeKind === "food" ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveKind("food")}
              data-testid="store-kind-tab-food"
            >
              {STORE_KIND_LABELS.food} ({foodCount})
            </Button>
          </div>

          <div className="mb-6">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={activeKind === "food" ? "Search restaurants & local vendors..." : activeKind === "general" ? "Search general stores..." : "Search all stores..."}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
                data-testid="input-search-stores"
              />
            </div>
          </div>

          {storesLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : filteredStores.length > 0 ? (
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Store Name</TableHead>
                    <TableHead>Seller</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Products</TableHead>
                    <TableHead>Orders</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Marketplace</TableHead>
                    <TableHead>Verification</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredStores.map((store) => (
                    <TableRow key={store.id} data-testid={`row-store-${store.id}`}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-3">
                          {store.logo ? (
                            <img src={store.logo} alt={store.name} className="w-10 h-10 rounded-lg object-cover" />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                              <Store className="h-5 w-5 text-primary" />
                            </div>
                          )}
                          <span data-testid={`text-name-${store.id}`}>{store.name}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{store.sellerName || "No seller assigned"}</p>
                        <p className="max-w-[220px] truncate text-xs text-muted-foreground">{store.sellerEmail || store.primarySellerId || "—"}</p>
                      </TableCell>
                      <TableCell>
                        <div className="capitalize">{(store.storeType || store.businessType || "store").replace(/_/g, " ")}</div>
                        <p className="max-w-[220px] truncate text-xs text-muted-foreground" title={store.description || undefined}>{store.description || "No description"}</p>
                      </TableCell>
                      <TableCell>{store.location || "—"}</TableCell>
                      <TableCell>
                        <span className="font-medium">{store.productCount || 0}</span>
                        <span className="text-xs text-muted-foreground"> active</span>
                        <p className="text-xs text-muted-foreground">{store.totalProductCount || 0} total</p>
                      </TableCell>
                      <TableCell>{store.totalOrders || 0}</TableCell>
                      <TableCell>
                        {store.deletedAt ? (
                          <Badge variant="secondary" data-testid={`badge-status-${store.id}`}>Removed · history retained</Badge>
                        ) : store.isActive ? (
                          <Badge className="bg-green-500" data-testid={`badge-status-${store.id}`}>Active</Badge>
                        ) : (
                          <Badge variant="secondary" data-testid={`badge-status-${store.id}`}>Inactive</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={store.isListed ? "default" : "secondary"}>{store.isListed ? "Listed" : "Hidden"}</Badge>
                      </TableCell>
                      <TableCell>
                        {store.verificationStatus === 'approved' ? (
                          <Badge className="bg-blue-600 text-white gap-1">
                            <ShieldCheck className="h-3 w-3" /> Verified
                          </Badge>
                        ) : store.verificationStatus === 'pending' ? (
                          <Badge variant="outline" className="border-amber-400 text-amber-700 dark:text-amber-300 gap-1">
                            <ShieldAlert className="h-3 w-3" /> Pending
                          </Badge>
                        ) : store.verificationStatus === 'rejected' ? (
                          <Badge variant="destructive" className="gap-1">
                            <ShieldX className="h-3 w-3" /> Rejected
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">None</span>
                        )}
                      </TableCell>
                      <TableCell data-testid={`text-created-${store.id}`}>
                        {new Date(store.createdAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          {store.verificationStatus === 'pending' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setReviewingStore(store)}
                              className="gap-1 border-amber-400 text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-900/20"
                            >
                              <ShieldAlert className="h-3.5 w-3.5" /> Review
                            </Button>
                          )}
                          {user?.role === "super_admin" && !store.deletedAt && (!store.isListed || (store.productCount || 0) === 0) && (
                            <Button
                              variant={store.isListed ? "outline" : "default"}
                              size="sm"
                              onClick={() => listingMutation.mutate({ store, isListed: !store.isListed })}
                              disabled={listingMutation.isPending}
                              data-testid={`button-store-listing-${store.id}`}
                            >
                              {store.isListed ? "Hide" : "List"}
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => navigate(`/admin/stores/${store.id}`)}
                            data-testid={`button-view-${store.id}`}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          {!store.deletedAt && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => navigate(`/admin/store?id=${store.id}`)}
                                data-testid={`button-edit-${store.id}`}
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              {user?.role === "super_admin" && myAdminPermissions?.canDeleteStoreData && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleDelete(store)}
                                  disabled={deleteStoreMutation.isPending}
                                  data-testid={`button-delete-${store.id}`}
                                  title="Remove store and preserve financial history"
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          ) : (
            <div className="text-center py-12">
              <Store className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground" data-testid="text-no-stores">
                {searchQuery ? "No stores found matching your search" : "No stores yet"}
              </p>
              {!searchQuery && (
                <div className="mt-4">
                  <CreateStoreDialog sellers={sellers} />
                </div>
              )}
            </div>
          )}
        </div>
    </DashboardLayout>

    {reviewingStore && (
      <VerificationReviewDialog
        store={reviewingStore}
        onClose={() => setReviewingStore(null)}
      />
    )}
  </>
  );
}
