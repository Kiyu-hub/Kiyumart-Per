import { goBack } from "@/lib/navigation";
import { useState, useEffect } from "react";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { MobileSellerShell, Pills, EmptyState, Spinner, PrimaryButton, SectionLabel, Ico, MI, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { ListRow, SmallButton, FormRow, PlainInput, TextArea, SwitchRow, Switch as PhoneSwitch } from "@/components/mobile/AdminPhone";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertFooterPageSchema } from "@shared/schema";
import { z } from "zod";
import { useAuth } from "@/lib/auth";
import DashboardLayout from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Edit, Trash2, ArrowLeft, Loader2, Eye, EyeOff, Store, Globe, LayoutGrid } from "lucide-react";
import type { FooterPage } from "@shared/schema";

const FOOTER_GROUPS = [
  { value: "quick_links", label: "Quick Links / Marketplace" },
  { value: "customer_service", label: "Customer Service" },
  { value: "legal", label: "Legal" },
  { value: "trust_bar", label: "Trust Bar" },
  { value: "general", label: "General" },
];

const STORE_MODES_ALL = [
  { value: "both", label: "Both Modes", icon: Globe },
  { value: "single", label: "Single Store (retired)", icon: Store },
  { value: "multivendor", label: "Multi-Vendor", icon: LayoutGrid },
];
// Single-store mode is retired; it is no longer offered for new or edited items.
const STORE_MODES = STORE_MODES_ALL.filter((m) => m.value !== "single");

const footerPageFormSchema = insertFooterPageSchema.extend({
  slug: z.string().min(1, "Slug is required").regex(/^[a-z0-9-]+$/, "Slug can only contain lowercase letters, numbers, and hyphens"),
  title: z.string().min(1, "Title is required"),
  content: z.string().optional(),
  url: z.string().optional(),
  group: z.string().optional(),
  storeMode: z.string().optional(),
  displayOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
  openInNewTab: z.boolean().optional(),
});

type FooterPageFormData = z.infer<typeof footerPageFormSchema>;

export default function AdminFooterPagesManager() {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingPage, setEditingPage] = useState<FooterPage | null>(null);
  const [storeModeFilter, setStoreModeFilter] = useState<string | null>(null);
  const [groupFilter, setGroupFilter] = useState<string>("all");
  const { isMobile } = useMobileDevice();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();

  const { data: pages = [], isLoading } = useQuery<FooterPage[]>({
    queryKey: ["/api/admin/footer-pages"],
  });

  const { data: settings } = useQuery<{ isMultiVendor?: boolean }>({
    queryKey: ["/api/settings"],
  });

  // Default the store mode filter to current platform mode so admins see what's live
  useEffect(() => {
    if (storeModeFilter === null && settings) {
      setStoreModeFilter(settings.isMultiVendor ? "multivendor" : "single");
    }
  }, [settings, storeModeFilter]);

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || (user?.role !== "admin" && user?.role !== "super_admin"))) {
      navigate("/auth");
    }
  }, [isAuthenticated, authLoading, user, navigate]);

  const form = useForm<FooterPageFormData>({
    resolver: zodResolver(footerPageFormSchema),
    defaultValues: {
      title: "",
      slug: "",
      content: "",
      url: "",
      group: "general",
      storeMode: "both",
      displayOrder: 0,
      isActive: true,
      openInNewTab: false,
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: FooterPageFormData) => {
      const response = await apiRequest("POST", "/api/admin/footer-pages", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/footer-pages"] });
      queryClient.invalidateQueries({ queryKey: ["/api/footer-pages"] });
      setIsDialogOpen(false);
      setEditingPage(null);
      form.reset();
      toast({ title: "Success", description: "Footer item created successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: FooterPageFormData }) => {
      const response = await apiRequest("PATCH", `/api/admin/footer-pages/${id}`, data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/footer-pages"] });
      queryClient.invalidateQueries({ queryKey: ["/api/footer-pages"] });
      setIsDialogOpen(false);
      setEditingPage(null);
      form.reset();
      toast({ title: "Success", description: "Footer item updated" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest("DELETE", `/api/admin/footer-pages/${id}`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/footer-pages"] });
      queryClient.invalidateQueries({ queryKey: ["/api/footer-pages"] });
      toast({ title: "Success", description: "Footer item deleted" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const toggleVisibilityMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const response = await apiRequest("PATCH", `/api/admin/footer-pages/${id}`, { isActive });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/footer-pages"] });
      queryClient.invalidateQueries({ queryKey: ["/api/footer-pages"] });
      toast({ title: "Visibility updated" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const handleEdit = (page: FooterPage) => {
    setEditingPage(page);
    form.reset({
      title: page.title,
      slug: page.slug,
      content: page.content || "",
      url: page.url || "",
      group: page.group || "general",
      storeMode: (page as any).storeMode || "both",
      displayOrder: page.displayOrder || 0,
      isActive: page.isActive ?? true,
      openInNewTab: page.openInNewTab ?? false,
    });
    setIsDialogOpen(true);
  };

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this item?")) {
      deleteMutation.mutate(id);
    }
  };

  const onSubmit = (data: FooterPageFormData) => {
    if (editingPage) {
      updateMutation.mutate({ id: editingPage.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleOpenDialog = () => {
    setEditingPage(null);
    form.reset({
      title: "",
      slug: "",
      content: "",
      url: "",
      group: "general",
      storeMode: activeStoreModeFilter || "both",
      displayOrder: pages.length,
      isActive: true,
      openInNewTab: false,
    });
    setIsDialogOpen(true);
  };

  const handleTitleChange = (title: string) => {
    if (!editingPage) {
      const slug = title.toLowerCase().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").trim();
      form.setValue("slug", slug);
    }
  };

  // Filtering — strictly match selected mode: show items that are specifically for this mode OR marked as "both"
  const activeStoreModeFilter = storeModeFilter ?? (settings?.isMultiVendor ? "multivendor" : "single");
  const filteredPages = pages.filter((page) => {
    const sm = (page as any).storeMode || "both";
    // Only show items that belong to the selected mode or are shared ("both")
    const matchesStore = sm === activeStoreModeFilter || sm === "both";
    const matchesGroup = groupFilter === "all" || (page.group || "general") === groupFilter;
    return matchesStore && matchesGroup;
  });

  const groupedPages = filteredPages.reduce((acc, page) => {
    const g = page.group || "general";
    if (!acc[g]) acc[g] = [];
    acc[g].push(page);
    return acc;
  }, {} as Record<string, FooterPage[]>);

  const getGroupLabel = (g: string) => FOOTER_GROUPS.find(f => f.value === g)?.label || g;
  const getStoreModeLabel = (m: string) => STORE_MODES_ALL.find(s => s.value === m)?.label || m;
  const getStoreModeBadgeClass = (m: string) => {
    if (m === "single") return "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20";
    if (m === "multivendor") return "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20";
    return "bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/20";
  };

  // Phone (approved design, 6 Dec 2026): list by section with show/hide; tap to edit full screen.
  if (isMobile && !authLoading) {
    const P = sellerPalette();
    if (isDialogOpen) {
      const w = form.watch;
      const err = (k: keyof FooterPageFormData) => (form.formState.errors as any)?.[k]?.message as string | undefined;
      const setV = (k: keyof FooterPageFormData, v: any) => form.setValue(k as any, v, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
      return (
        <MobileSellerShell title={editingPage ? "Edit footer page" : "New footer page"} testId="m-footer-edit" back={() => { setIsDialogOpen(false); setEditingPage(null); }}>
          <FormRow label="Title" error={err("title")}><PlainInput value={w("title") || ""} onChange={(v) => { setV("title", v); handleTitleChange(v); }} placeholder="e.g. Returns & refunds" testId="m-footer-title" /></FormRow>
          <FormRow label="Web address" hint={`kiyumart.com/pages/${w("slug") || "…"}`} error={err("slug")}><PlainInput value={w("slug") || ""} onChange={(v) => setV("slug", v.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} /></FormRow>
          <div style={{ padding: "14px 24px 6px", fontSize: 13, fontWeight: 600, color: P.soft }}>Section</div>
          <Pills items={FOOTER_GROUPS.map((g) => ({ value: g.value, label: g.label.split(" /")[0] }))} value={w("group") || "general"} onChange={(v) => setV("group", v)} />
          <FormRow label="Text"><TextArea value={w("content") || ""} onChange={(v) => setV("content", v)} rows={6} placeholder="What the page says" /></FormRow>
          <FormRow label="Or open a link" hint="Leave empty to show the text above."><PlainInput value={w("url") || ""} onChange={(v) => setV("url", v)} placeholder="https://…" /></FormRow>
          <div style={{ padding: "6px 24px 0" }}>
            <SwitchRow title="Show in the footer" on={!!w("isActive")} onChange={(v) => setV("isActive", v)} />
            <SwitchRow title="Open the link in a new tab" on={!!w("openInNewTab")} onChange={(v) => setV("openInNewTab", v)} last />
          </div>
          <div style={{ padding: "18px 24px 0", display: "flex", flexDirection: "column", gap: 10 }}>
            <PrimaryButton testId="m-footer-save" disabled={createMutation.isPending || updateMutation.isPending} onClick={form.handleSubmit(onSubmit)}>{createMutation.isPending || updateMutation.isPending ? "Saving…" : "Save"}</PrimaryButton>
            <SmallButton onClick={() => { setIsDialogOpen(false); setEditingPage(null); }}>Cancel</SmallButton>
            {editingPage && <SmallButton tone="danger" onClick={() => { handleDelete(editingPage.id); setIsDialogOpen(false); setEditingPage(null); }}>Delete page</SmallButton>}
          </div>
        </MobileSellerShell>
      );
    }
    const groups = groupFilter === "all" ? FOOTER_GROUPS.filter((g) => groupedPages[g.value]?.length) : FOOTER_GROUPS.filter((g) => g.value === groupFilter);
    return (
      <MobileSellerShell title="Footer pages" testId="m-admin-footer"
        right={<button type="button" aria-label="Add page" onClick={handleOpenDialog} style={{ width: 44, height: 44, border: "none", background: "transparent", display: "grid", placeItems: "center", cursor: "pointer", color: P.ink }}><Ico d={Plus} size={24} /></button>}>
        <Pills items={[{ value: "all", label: "All" }, ...FOOTER_GROUPS.map((g) => ({ value: g.value, label: g.label.split(" /")[0] }))]} value={groupFilter} onChange={setGroupFilter} />
        {isLoading ? <Spinner /> : filteredPages.length === 0 ? <EmptyState icon={MI.layers} title="No footer pages" text="Add one with the + button." /> : groups.map((g) => (
          <div key={g.value}>
            <SectionLabel>{g.label}</SectionLabel>
            <div style={{ padding: "0 24px" }}>
              {(groupedPages[g.value] || []).sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0)).map((pg, i, arr) => (
                <ListRow key={pg.id} last={i === arr.length - 1} onClick={() => handleEdit(pg)} testId={`m-footer-${pg.id}`}
                  title={pg.title} sub={pg.url ? "Opens a link" : `/${pg.slug}`}
                  right={<span onClick={(e) => e.stopPropagation()}><PhoneSwitch on={pg.isActive ?? true} label={`Show ${pg.title}`} onChange={(v) => toggleVisibilityMutation.mutate({ id: pg.id, isActive: v })} /></span>} />
              ))}
            </div>
          </div>
        ))}
      </MobileSellerShell>
    );
  }

  if (authLoading || isLoading || !isAuthenticated || (user?.role !== "admin" && user?.role !== "super_admin")) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <DashboardLayout role={user?.role as any}>
      <div className="p-4 md:p-8 space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => goBack()} data-testid="button-back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1">
            <h1 className="text-2xl md:text-3xl font-bold">Footer Manager</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Manage all footer sections & links. Changes appear instantly on the storefront.
            </p>
          </div>
        </div>

        {/* Filters & Actions */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-muted-foreground whitespace-nowrap">Store Mode:</span>
            <Select value={activeStoreModeFilter} onValueChange={setStoreModeFilter}>
              <SelectTrigger className="w-[180px]" data-testid="select-store-mode-filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="multivendor">Multi-Vendor</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-muted-foreground whitespace-nowrap">Section:</span>
            <Select value={groupFilter} onValueChange={setGroupFilter}>
              <SelectTrigger className="w-[200px]" data-testid="select-group-filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sections</SelectItem>
                {FOOTER_GROUPS.map(g => (
                  <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex-1" />

          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={handleOpenDialog} data-testid="button-add-page">
                <Plus className="mr-2 h-4 w-4" />
                Add Footer Item
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editingPage ? "Edit Footer Item" : "Create Footer Item"}</DialogTitle>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField control={form.control} name="title" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Title</FormLabel>
                      <FormControl>
                        <Input {...field} onChange={(e) => { field.onChange(e); handleTitleChange(e.target.value); }} placeholder="e.g., Returns & Refunds" data-testid="input-title" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="slug" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Slug (URL)</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g., returns-refunds" data-testid="input-slug" />
                      </FormControl>
                      {editingPage && <p className="text-xs text-muted-foreground">Changing the slug will update the page URL.</p>}
                      <FormMessage />
                    </FormItem>
                  )} />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField control={form.control} name="group" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Footer Section</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-group"><SelectValue placeholder="Select section" /></SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {FOOTER_GROUPS.map(g => <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )} />

                    <FormField control={form.control} name="storeMode" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Store Mode</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-store-mode"><SelectValue placeholder="Select mode" /></SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {STORE_MODES.map(m => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">Controls which storefront this link appears on</p>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </div>

                  <FormField control={form.control} name="url" render={({ field }) => (
                    <FormItem>
                      <FormLabel>External URL (optional)</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="https://... (leave empty for internal page)" data-testid="input-url" />
                      </FormControl>
                      <p className="text-xs text-muted-foreground">If blank, visitors see the content at /page/{form.watch("slug")}</p>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="content" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Description / Content</FormLabel>
                      <FormControl>
                        <Textarea
                          rows={6}
                          placeholder="Enter description or content..."
                          data-testid="textarea-content"
                          value={field.value ?? ""}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          name={field.name}
                          ref={field.ref}
                        />
                      </FormControl>
                      <p className="text-xs text-muted-foreground">For trust bar items this is the subtitle text. For legal pages this can be the full page content.</p>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <div className="grid grid-cols-3 gap-4">
                    <FormField control={form.control} name="displayOrder" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Order</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} onChange={(e) => field.onChange(parseInt(e.target.value))} data-testid="input-display-order" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />

                    <FormField control={form.control} name="isActive" render={({ field }) => (
                      <FormItem className="flex flex-col justify-end">
                        <FormLabel>Visible</FormLabel>
                        <FormControl>
                          <div className="flex items-center space-x-2">
                            <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-is-active" />
                            <span className="text-sm">{field.value ? "Yes" : "No"}</span>
                          </div>
                        </FormControl>
                      </FormItem>
                    )} />

                    <FormField control={form.control} name="openInNewTab" render={({ field }) => (
                      <FormItem className="flex flex-col justify-end">
                        <FormLabel>New Tab</FormLabel>
                        <FormControl>
                          <div className="flex items-center space-x-2">
                            <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-new-tab" />
                            <span className="text-sm">{field.value ? "Yes" : "No"}</span>
                          </div>
                        </FormControl>
                      </FormItem>
                    )} />
                  </div>

                  <DialogFooter>
                    <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} data-testid="button-save">
                      {(createMutation.isPending || updateMutation.isPending) ? (
                        <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving...</>
                      ) : editingPage ? "Update" : "Create"}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Mode indicator */}
        <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50 border text-sm flex-wrap">
          <Store className="h-4 w-4 text-muted-foreground" />
          <span className="text-muted-foreground">Active store mode:</span>
          <Badge variant="outline" className={settings?.isMultiVendor ? "border-purple-500 text-purple-500" : "border-blue-500 text-blue-500"}>
            Multi-Vendor Marketplace
          </Badge>
          <span className="text-muted-foreground">•</span>
          <span className="text-muted-foreground">
            Showing {filteredPages.length} of {pages.length} items for {activeStoreModeFilter === "multivendor" ? "multi-vendor" : "single store"} mode
          </span>
        </div>

        {/* Footer Items by section */}
        {Object.keys(groupedPages).length > 0 ? (
          Object.entries(groupedPages)
            .sort(([a], [b]) => {
              const order = FOOTER_GROUPS.map(g => g.value);
              return (order.indexOf(a) === -1 ? 99 : order.indexOf(a)) - (order.indexOf(b) === -1 ? 99 : order.indexOf(b));
            })
            .map(([group, gPages]) => (
              <div key={group} className="space-y-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-semibold">{getGroupLabel(group)}</h3>
                  <Badge variant="secondary" className="text-xs">{gPages.length}</Badge>
                </div>
                <div className="grid gap-2">
                  {gPages.sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0)).map((page) => (
                    <Card key={page.id} className={`transition-all ${!page.isActive ? 'opacity-60' : ''}`} data-testid={`card-page-${page.id}`}>
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 py-3 px-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-sm" data-testid={`text-page-title-${page.id}`}>{page.title}</span>
                            {page.isActive ? (
                              <Badge variant="default" className="text-[10px] h-5">Active</Badge>
                            ) : (
                              <Badge variant="secondary" className="text-[10px] h-5">Hidden</Badge>
                            )}
                            <Badge variant="outline" className={`text-[10px] h-5 ${getStoreModeBadgeClass((page as any).storeMode || 'both')}`}>
                              {getStoreModeLabel((page as any).storeMode || 'both')}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-md">
                            {(() => {
                              const text = (page.content || '').replace(/<[^>]*>/g, '').trim();
                              return text ? (text.slice(0, 80) + (text.length > 80 ? '…' : '')) : <span className="italic">No description</span>;
                            })()}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {page.url || `/page/${page.slug}`} • Order: {page.displayOrder}
                          </p>
                        </div>
                        <div className="flex gap-1 ml-2 shrink-0">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => toggleVisibilityMutation.mutate({ id: page.id, isActive: !page.isActive })}>
                            {page.isActive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleEdit(page)}>
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => handleDelete(page.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </CardHeader>
                    </Card>
                  ))}
                </div>
              </div>
            ))
        ) : (
          <Card>
            <CardContent className="p-8 text-center text-muted-foreground" data-testid="text-empty-state">
              {pages.length === 0
                ? "No footer items found. Restart the server to auto-populate defaults."
                : "No items match the current filters. Try changing the store mode or section filter."}
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
