import { useEffect, useState } from "react";
import { Redirect, useLocation } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Check,
  Clock3,
  Download,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  ScanLine,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import { MobileSellerShell, Spinner } from "@/components/mobile/MobileSellerShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageLoadingState } from "@/components/ui/loading-state";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import { apiRequest, queryClient } from "@/lib/queryClient";

interface CropBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ProductImageCollection {
  id: string;
  name: string;
  description: string | null;
}

interface SeparatorItem {
  id: string;
  jobId: string;
  collectionId: string | null;
  name: string;
  description: string;
  detectionLabel: string;
  confidence: number;
  needsReview: boolean;
  reviewReason: string | null;
  cropBox: CropBox;
  detailCrops: Array<{ label: string; box: CropBox }>;
  mainImageUrl: string;
  detailImageUrls: string[];
  status: "pending_review" | "approved" | "saved" | string;
}

interface SeparatorJob {
  id: string;
  sourceImageUrl: string;
  sourceWidth: number;
  sourceHeight: number;
  requestedProductCount: number | null;
  detectedProductCount: number;
  status: "queued" | "processing" | "completed" | "failed" | string;
  stage: string;
  error: string | null;
  createdAt: string;
  items: SeparatorItem[];
}

const separatorPath = "/api/admin/product-image-separator";

async function readJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { credentials: "include", cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error || "Could not load image separator data.");
  return data as T;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await apiRequest("POST", url, body);
  return response.json() as Promise<T>;
}

function CropBoxEditor({
  imageUrl,
  value,
  onChange,
  onCancel,
  onApply,
  isPending,
}: {
  imageUrl: string;
  value: CropBox;
  onChange: (value: CropBox) => void;
  onCancel: () => void;
  onApply: () => void;
  isPending: boolean;
}) {
  const fields: Array<{ key: keyof CropBox; label: string }> = [
    { key: "x", label: "Left" },
    { key: "y", label: "Top" },
    { key: "width", label: "Width" },
    { key: "height", label: "Height" },
  ];
  const valid = value.x >= 0 && value.y >= 0 && value.width > 0 && value.height > 0
    && value.x + value.width <= 1000 && value.y + value.height <= 1000;

  return (
    <div className="space-y-4 rounded-xl border bg-muted/20 p-4">
      <div>
        <h4 className="font-semibold">Adjust the crop</h4>
        <p className="text-sm text-muted-foreground">Coordinates use a 0-1000 scale. The original photo remains unchanged.</p>
      </div>
      <div className="flex justify-center overflow-hidden rounded-lg bg-muted p-3">
        <div className="relative inline-block max-w-full">
          <img src={imageUrl} alt="Original photo for crop adjustment" className="block max-h-80 max-w-full object-contain" />
          <div
            aria-label="Selected product crop"
            className="pointer-events-none absolute border-2 border-teal-600 bg-teal-500/10"
            style={{
              left: `${value.x / 10}%`,
              top: `${value.y / 10}%`,
              width: `${value.width / 10}%`,
              height: `${value.height / 10}%`,
            }}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {fields.map((field) => (
          <label key={field.key} className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">{field.label}</span>
            <Input
              aria-label={`${field.label} crop coordinate`}
              type="number"
              min={0}
              max={1000}
              step={1}
              value={value[field.key]}
              onChange={(event) => onChange({ ...value, [field.key]: Number(event.target.value) })}
            />
          </label>
        ))}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        <Button onClick={onApply} disabled={!valid || isPending}>
          {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Apply crop and review again
        </Button>
      </div>
    </div>
  );
}

export default function AdminProductImageSeparator() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { isMobile } = useMobileDevice();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const isAdmin = user?.role === "admin" || user?.role === "super_admin";
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourcePreview, setSourcePreview] = useState("");
  const [productCount, setProductCount] = useState("");
  const [jobId, setJobId] = useState("");
  const [collectionId, setCollectionId] = useState("");
  const [newCollectionName, setNewCollectionName] = useState("");
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [manualCropOpen, setManualCropOpen] = useState(false);
  const [manualProductName, setManualProductName] = useState("");
  const [manualCropBox, setManualCropBox] = useState<CropBox>({ x: 0, y: 0, width: 1000, height: 1000 });
  const [cropItem, setCropItem] = useState<string | null>(null);
  const [cropValues, setCropValues] = useState<CropBox>({ x: 0, y: 0, width: 1000, height: 1000 });
  const [itemDrafts, setItemDrafts] = useState<Record<string, { name: string; description: string }>>({});

  const collectionsQuery = useQuery<ProductImageCollection[]>({
    queryKey: [`${separatorPath}/collections`],
    queryFn: () => readJson(`${separatorPath}/collections`),
    enabled: isAdmin,
  });
  const jobsQuery = useQuery<Array<Omit<SeparatorJob, "items">>>({
    queryKey: [`${separatorPath}/jobs`],
    queryFn: () => readJson(`${separatorPath}/jobs`),
    enabled: isAdmin,
  });
  const jobQuery = useQuery<SeparatorJob>({
    queryKey: [`${separatorPath}/jobs`, jobId],
    queryFn: () => readJson(`${separatorPath}/jobs/${encodeURIComponent(jobId)}`),
    enabled: isAdmin && Boolean(jobId),
    refetchInterval: (query) => query.state.data?.status === "processing" ? 1500 : false,
  });
  const collectionItemsQuery = useQuery<SeparatorItem[]>({
    queryKey: [`${separatorPath}/collections`, collectionId, "items"],
    queryFn: () => readJson(`${separatorPath}/collections/${encodeURIComponent(collectionId)}/items`),
    enabled: isAdmin && Boolean(collectionId),
  });

  useEffect(() => {
    if (sourceFile) {
      const url = URL.createObjectURL(sourceFile);
      setSourcePreview(url);
      return () => URL.revokeObjectURL(url);
    }
    setSourcePreview("");
  }, [sourceFile]);

  useEffect(() => {
    if (!collectionId && collectionsQuery.data?.length) {
      setCollectionId(collectionsQuery.data[0].id);
    }
  }, [collectionId, collectionsQuery.data]);

  useEffect(() => {
    setSelectedItems(new Set());
    setCropItem(null);
    setManualCropOpen(false);
  }, [jobId]);

  const invalidateJob = () => {
    void queryClient.invalidateQueries({ queryKey: [`${separatorPath}/jobs`] });
    if (jobId) void queryClient.invalidateQueries({ queryKey: [`${separatorPath}/jobs`, jobId] });
    if (collectionId) void queryClient.invalidateQueries({ queryKey: [`${separatorPath}/collections`, collectionId, "items"] });
  };
  const showError = (error: unknown) => toast({
    title: "Image separator error",
    description: error instanceof Error ? error.message : "Please try again.",
    variant: "destructive",
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!sourceFile) throw new Error("Choose a source image first.");
      const formData = new FormData();
      formData.append("file", sourceFile);
      if (productCount.trim()) formData.append("productCount", productCount.trim());
      const response = await fetch(`${separatorPath}/jobs`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || "Could not start image processing.");
      return data as SeparatorJob;
    },
    onSuccess: (job) => {
      setJobId(job.id);
      setSourceFile(null);
      invalidateJob();
      toast({ title: "Processing started", description: "The original photo is saved unchanged. You can review each crop before saving." });
    },
    onError: showError,
  });

  const createCollectionMutation = useMutation({
    mutationFn: () => postJson<ProductImageCollection>(`${separatorPath}/collections`, { name: newCollectionName }),
    onSuccess: (collection) => {
      setCollectionId(collection.id);
      setNewCollectionName("");
      void queryClient.invalidateQueries({ queryKey: [`${separatorPath}/collections`] });
      toast({ title: "Collection created", description: `${collection.name} is ready for approved images.` });
    },
    onError: showError,
  });

  const retryMutation = useMutation({
    mutationFn: () => postJson<SeparatorJob>(`${separatorPath}/jobs/${encodeURIComponent(jobId)}/retry`, {}),
    onSuccess: () => {
      setSelectedItems(new Set());
      invalidateJob();
      toast({ title: "Retry started", description: "The source photo is being analyzed again." });
    },
    onError: showError,
  });

  const updateItemMutation = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: { name?: string; description?: string } }) => {
      const response = await apiRequest("PATCH", `${separatorPath}/items/${encodeURIComponent(id)}`, patch);
      return response.json();
    },
    onSuccess: () => {
      invalidateJob();
      toast({ title: "Product details saved" });
    },
    onError: showError,
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => postJson(`${separatorPath}/items/${encodeURIComponent(id)}/approve`, {}),
    onSuccess: (_item, id) => {
      setSelectedItems((current) => new Set(current).add(id));
      invalidateJob();
      toast({ title: "Image approved", description: "It can now be saved to a product image collection." });
    },
    onError: showError,
  });

  const cropMutation = useMutation({
    mutationFn: ({ id, box }: { id: string; box: CropBox }) =>
      postJson(`${separatorPath}/items/${encodeURIComponent(id)}/crop`, { box }),
    onSuccess: (_item, variables) => {
      setSelectedItems((current) => {
        const next = new Set(current);
        next.delete(variables.id);
        return next;
      });
      setCropItem(null);
      invalidateJob();
      toast({ title: "Crop updated", description: "Review and approve the refreshed image before saving it." });
    },
    onError: showError,
  });

  const manualItemMutation = useMutation({
    mutationFn: () => postJson<SeparatorItem>(`${separatorPath}/jobs/${encodeURIComponent(jobId)}/manual-item`, {
      name: manualProductName,
      box: manualCropBox,
    }),
    onSuccess: () => {
      setManualProductName("");
      setManualCropOpen(false);
      invalidateJob();
      toast({ title: "Manual crop added", description: "Review the crop and approve it when ready." });
    },
    onError: showError,
  });

  const enhanceMutation = useMutation({
    mutationFn: (id: string) => postJson(`${separatorPath}/items/${encodeURIComponent(id)}/enhance`, {}),
    onSuccess: (_item, id) => {
      setSelectedItems((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
      invalidateJob();
      toast({ title: "Image refreshed", description: "The original crop has been reprocessed. Review it before approval." });
    },
    onError: showError,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest("DELETE", `${separatorPath}/items/${encodeURIComponent(id)}`);
      return response.json();
    },
    onSuccess: (result, id) => {
      setSelectedItems((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
      invalidateJob();
      toast({
        title: "Image removed",
        description: result.warning || "The separated product image was removed from the gallery.",
        variant: result.warning ? "destructive" : "default",
      });
    },
    onError: showError,
  });

  const saveMutation = useMutation({
    mutationFn: () => postJson<{ items?: SeparatorItem[] }>(`${separatorPath}/jobs/${encodeURIComponent(jobId)}/save`, {
      collectionId,
      itemIds: Array.from(selectedItems),
    }),
    onSuccess: (result: { items?: SeparatorItem[] }) => {
      invalidateJob();
      void collectionItemsQuery.refetch();
      toast({ title: "Images saved", description: `${result.items?.length || 0} approved image set(s) saved. Nothing was published to the storefront.` });
    },
    onError: showError,
  });

  const job = jobQuery.data;
  const collections = collectionsQuery.data || [];
  const stageLabels: Record<string, string> = {
    queued: "Waiting to start",
    analysing: "Analysing uploaded photograph...",
    detecting: "Detecting individual products...",
    separating: "Separating products...",
    enhancing: "Enhancing product image quality...",
    details: "Creating detail crops from visible source areas...",
    review: "Preparing images for administrator review...",
    failed: "Processing failed",
  };

  if (authLoading) return <PageLoadingState title="Loading image separator" description="Checking administrator access." />;
  if (!isAuthenticated || !isAdmin) return <Redirect to={isAuthenticated ? "/" : "/auth"} />;

  const content = (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-7">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="icon" aria-label="Back to product management" onClick={() => navigate("/admin/products")}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Admin product management</p>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">AI Product Image Separator</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Split a group photo into individual source-based crops. Nothing is published until an administrator reviews and approves it.
          </p>
        </div>
        <div className="hidden rounded-full border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground sm:flex sm:items-center sm:gap-2">
          <ScanLine className="h-4 w-4 text-primary" /> Original details preserved
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(320px,0.8fr)_minmax(0,1.4fr)]">
        <div className="space-y-5">
          <Card className="overflow-hidden rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg"><ImagePlus className="h-5 w-5 text-primary" /> Upload a group photo</CardTitle>
              <CardDescription>JPG, JPEG, PNG, or WebP · maximum 12 MB · one photo per job</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed bg-muted/20 p-5 text-center transition hover:border-primary/50 hover:bg-primary/5">
                {sourcePreview ? (
                  <img src={sourcePreview} alt="Preview of selected group photo" className="max-h-64 max-w-full rounded-lg object-contain" />
                ) : (
                  <>
                    <span className="grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary"><Upload className="h-5 w-5" /></span>
                    <span className="text-sm font-medium">Choose a photo containing several products</span>
                    <span className="text-xs text-muted-foreground">The uploaded original will be retained unchanged</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  className="sr-only"
                  onChange={(event) => {
                    setSourceFile(event.target.files?.[0] || null);
                    event.currentTarget.value = "";
                  }}
                  aria-label="Upload a group product photograph"
                />
              </label>
              {sourceFile && <p className="truncate text-xs text-muted-foreground">{sourceFile.name} · {(sourceFile.size / 1024 / 1024).toFixed(1)} MB</p>}
              <div className="space-y-2">
                <Label htmlFor="separator-count">Products visible (optional)</Label>
                <Input
                  id="separator-count"
                  type="number"
                  min={1}
                  max={12}
                  step={1}
                  inputMode="numeric"
                  placeholder="Leave blank to detect automatically"
                  value={productCount}
                  onChange={(event) => setProductCount(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">Choose 1-12 if you know the count. AI will report what it actually sees; it will not invent missing products.</p>
              </div>
              <Button
                className="w-full"
                onClick={() => uploadMutation.mutate()}
                disabled={!sourceFile || uploadMutation.isPending}
              >
                {uploadMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                Separate &amp; Enhance Products
              </Button>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Detection uses the server-configured Gemini service. Crops and detail images are made from the uploaded pixels; no product redesign or generative fill is used.
              </p>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-lg">Product image collections</CardTitle>
              <CardDescription>Organise approved image sets separately from banner collections and storefront publishing.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Select value={collectionId} onValueChange={setCollectionId}>
                  <SelectTrigger aria-label="Select product image collection">
                    <SelectValue placeholder="Choose a collection" />
                  </SelectTrigger>
                  <SelectContent>
                    {collections.map((collection) => <SelectItem key={collection.id} value={collection.id}>{collection.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-2">
                <Input
                  aria-label="New product image collection name"
                  placeholder="New collection name"
                  maxLength={120}
                  value={newCollectionName}
                  onChange={(event) => setNewCollectionName(event.target.value)}
                />
                <Button
                  variant="outline"
                  onClick={() => createCollectionMutation.mutate()}
                  disabled={!newCollectionName.trim() || createCollectionMutation.isPending}
                >
                  {createCollectionMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="mr-1 h-4 w-4" />}
                  <span className="sr-only sm:not-sr-only">Create</span>
                </Button>
              </div>
              {collectionId && (
                <p className="text-xs text-muted-foreground">
                  {collectionItemsQuery.data?.length || 0} approved image set(s) in this collection.
                </p>
              )}
            </CardContent>
          </Card>

          {(jobsQuery.data || []).length > 0 && (
            <Card className="rounded-2xl">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base"><Clock3 className="h-4 w-4 text-muted-foreground" /> Recent processing</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {(jobsQuery.data || []).slice(0, 6).map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setJobId(entry.id)}
                    className={`flex w-full items-center gap-3 rounded-lg border p-2.5 text-left text-sm transition hover:border-primary/50 ${jobId === entry.id ? "border-primary bg-primary/5" : "bg-background"}`}
                  >
                    <img src={entry.sourceImageUrl} alt="" className="h-11 w-11 rounded-md object-cover" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{new Date(entry.createdAt).toLocaleString()}</span>
                      <span className="block text-xs text-muted-foreground">{entry.detectedProductCount} detected · {entry.status}</span>
                    </span>
                    {entry.status === "processing" && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
                  </button>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          {jobId && jobQuery.isLoading ? (
            <Card className="rounded-2xl"><CardContent className="flex min-h-56 items-center justify-center"><Spinner /></CardContent></Card>
          ) : job ? (
            <>
              <Card className="overflow-hidden rounded-2xl">
                <div className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(180px,0.55fr)] sm:p-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted-foreground">Source image</p>
                    <h2 className="mt-1 text-lg font-semibold">{job.detectedProductCount} product{job.detectedProductCount === 1 ? "" : "s"} detected</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{stageLabels[job.stage] || job.stage}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {job.items?.length || 0} image set(s) successfully processed · {job.detectedProductCount} detected
                    </p>
                    {job.status === "failed" && job.error && (
                      <div role="alert" className="mt-3 flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>{job.error}</span>
                      </div>
                    )}
                    {job.status === "processing" && (
                      <div className="mt-4 flex items-center gap-2 text-sm font-medium text-primary" aria-live="polite">
                        <Loader2 className="h-4 w-4 animate-spin" /> Processing source pixels; this may take a little while.
                      </div>
                    )}
                    {job.status === "failed" && (
                      <Button className="mt-4" variant="outline" onClick={() => retryMutation.mutate()} disabled={retryMutation.isPending}>
                        {retryMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                        Retry processing
                      </Button>
                    )}
                  </div>
                  <a href={job.sourceImageUrl} target="_blank" rel="noreferrer" className="group relative block overflow-hidden rounded-xl border bg-muted/20">
                    <img src={job.sourceImageUrl} alt="Original uploaded group photo" className="h-48 w-full object-contain sm:h-full sm:min-h-40" />
                    <span className="absolute bottom-2 left-2 rounded bg-background/90 px-2 py-1 text-xs font-medium">View unchanged original</span>
                  </a>
                </div>
              </Card>

              {job.status !== "processing" && job.status !== "queued" && (
                <Card className="rounded-2xl border-dashed">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Add a product crop manually</CardTitle>
                    <CardDescription>Use the original photo and enter a crop rectangle if detection missed a product.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {manualCropOpen ? (
                      <>
                        <div className="flex justify-center overflow-hidden rounded-lg bg-muted p-3">
                          <div className="relative inline-block max-w-full">
                            <img src={job.sourceImageUrl} alt="Original photo for manual crop" className="block max-h-72 max-w-full object-contain" />
                            <div
                              className="pointer-events-none absolute border-2 border-teal-600 bg-teal-500/10"
                              style={{
                                left: `${manualCropBox.x / 10}%`,
                                top: `${manualCropBox.y / 10}%`,
                                width: `${manualCropBox.width / 10}%`,
                                height: `${manualCropBox.height / 10}%`,
                              }}
                            />
                          </div>
                        </div>
                        <Input aria-label="Manual product name" placeholder="Product name" value={manualProductName} onChange={(event) => setManualProductName(event.target.value)} />
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {(["x", "y", "width", "height"] as const).map((key) => (
                            <label key={key} className="space-y-1.5">
                              <span className="text-xs font-medium capitalize text-muted-foreground">{key === "x" ? "Left" : key === "y" ? "Top" : key}</span>
                              <Input type="number" min={0} max={1000} value={manualCropBox[key]} onChange={(event) => setManualCropBox({ ...manualCropBox, [key]: Number(event.target.value) })} />
                            </label>
                          ))}
                        </div>
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" onClick={() => setManualCropOpen(false)}>Cancel</Button>
                          <Button onClick={() => manualItemMutation.mutate()} disabled={!manualProductName.trim() || manualItemMutation.isPending}>
                            {manualItemMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Add crop
                          </Button>
                        </div>
                      </>
                    ) : (
                      <Button variant="outline" onClick={() => setManualCropOpen(true)}><Plus className="mr-2 h-4 w-4" />Define a manual crop</Button>
                    )}
                  </CardContent>
                </Card>
              )}

              {job.items?.length > 0 && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-semibold">Review separated products</h2>
                      <p className="text-sm text-muted-foreground">Approve each image set before saving it to a collection.</p>
                    </div>
                    <Button onClick={() => saveMutation.mutate()} disabled={!collectionId || selectedItems.size === 0 || saveMutation.isPending}>
                      {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Save {selectedItems.size || ""} approved to collection
                    </Button>
                  </div>
                  <div className="grid gap-4 2xl:grid-cols-2">
                    {job.items.map((item, index) => {
                      const draft = itemDrafts[item.id] || { name: item.name, description: item.description || "" };
                      return (
                        <Card key={item.id} className="overflow-hidden rounded-2xl">
                          <div className="flex items-start justify-between gap-3 border-b p-4">
                            <div className="flex min-w-0 items-start gap-3">
                              <Checkbox
                                aria-label={`Select ${item.name} for collection`}
                                checked={selectedItems.has(item.id)}
                                onCheckedChange={(checked) => setSelectedItems((current) => {
                                  const next = new Set(current);
                                  if (checked) next.add(item.id);
                                  else next.delete(item.id);
                                  return next;
                                })}
                                disabled={item.status !== "approved" && item.status !== "saved"}
                              />
                              <div className="min-w-0">
                                <p className="font-semibold">{item.name || `Product ${index + 1}`}</p>
                                <p className="text-xs text-muted-foreground">{item.detectionLabel} · {item.confidence}% confidence</p>
                              </div>
                            </div>
                            <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${item.status === "approved" || item.status === "saved" ? "border-teal-600/30 text-teal-700" : "border-border text-muted-foreground"}`}>
                              {item.status === "saved" ? "Saved to collection" : item.status === "approved" ? "Approved" : "Needs review"}
                            </span>
                          </div>
                          <CardContent className="space-y-4 p-4">
                            {item.needsReview && item.reviewReason && (
                              <div className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-900 dark:text-amber-200">
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>{item.reviewReason}</span>
                              </div>
                            )}
                            <div className="grid gap-3 sm:grid-cols-[1.1fr_0.9fr]">
                              <a href={item.mainImageUrl} target="_blank" rel="noreferrer" className="group relative flex min-h-52 items-center justify-center overflow-hidden rounded-xl border bg-muted/20">
                                <img src={item.mainImageUrl} alt={`Separated ${item.name}`} className="max-h-72 w-full object-contain" />
                                <span className="absolute bottom-2 left-2 rounded bg-background/90 px-2 py-1 text-xs">Main image · preview</span>
                              </a>
                              <div className="grid grid-cols-2 gap-2">
                                {item.detailImageUrls.map((url, detailIndex) => (
                                  <div key={`${url}-${detailIndex}`} className="min-w-0">
                                    <a href={url} target="_blank" rel="noreferrer" className="group relative flex min-h-24 items-center justify-center overflow-hidden rounded-lg border bg-muted/20">
                                      <img src={url} alt={`${item.name} detail ${detailIndex + 1}`} className="h-full max-h-40 w-full object-contain" />
                                      <span className="absolute bottom-1 left-1 rounded bg-background/90 px-1.5 py-0.5 text-[10px]">Detail {detailIndex + 1}</span>
                                    </a>
                                    <a href={`${separatorPath}/items/${encodeURIComponent(item.id)}/download/${detailIndex + 1}`} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                                      <Download className="h-3 w-3" />Download detail
                                    </a>
                                  </div>
                                ))}
                                {item.detailImageUrls.length < 2 && (
                                  <div className="col-span-2 flex min-h-24 items-center justify-center rounded-lg border border-dashed p-3 text-center text-xs text-muted-foreground">
                                    {item.detailImageUrls.length === 0 ? "No clear detail crop was available in the source." : "Only one clear detail crop was available in the source."}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="grid gap-3">
                              <label className="space-y-1.5">
                                <span className="text-xs font-medium text-muted-foreground">Product name</span>
                                <Input value={draft.name} maxLength={160} onChange={(event) => setItemDrafts((current) => ({ ...current, [item.id]: { ...draft, name: event.target.value } }))} />
                              </label>
                              <label className="space-y-1.5">
                                <span className="text-xs font-medium text-muted-foreground">Notes / product details</span>
                                <Textarea value={draft.description} maxLength={2000} rows={2} onChange={(event) => setItemDrafts((current) => ({ ...current, [item.id]: { ...draft, description: event.target.value } }))} placeholder="Add only details verified by the administrator." />
                              </label>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <Button size="sm" variant="outline" onClick={() => updateItemMutation.mutate({ id: item.id, patch: draft })} disabled={updateItemMutation.isPending || !draft.name.trim()}>
                                Save details
                              </Button>
                              {item.status !== "approved" && item.status !== "saved" && (
                                <Button size="sm" onClick={() => approveMutation.mutate(item.id)} disabled={approveMutation.isPending}>
                                  {approveMutation.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <BadgeCheck className="mr-1.5 h-4 w-4" />}
                                  Approve image
                                </Button>
                              )}
                              <Button size="sm" variant="outline" onClick={() => enhanceMutation.mutate(item.id)} disabled={enhanceMutation.isPending}>
                                {enhanceMutation.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1.5 h-4 w-4" />}
                                Regenerate enhancement
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => {
                                setCropItem(cropItem === item.id ? null : item.id);
                                setCropValues(item.cropBox);
                              }}>
                                <ScanLine className="mr-1.5 h-4 w-4" />Adjust crop
                              </Button>
                              <a href={`${separatorPath}/items/${encodeURIComponent(item.id)}/download/0`} className="inline-flex h-9 items-center justify-center rounded-md border px-3 text-sm font-medium hover:bg-accent">
                                <Download className="mr-1.5 h-4 w-4" />Download
                              </a>
                              <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => deleteMutation.mutate(item.id)} disabled={deleteMutation.isPending}>
                                <Trash2 className="mr-1.5 h-4 w-4" />Delete
                              </Button>
                            </div>
                            {cropItem === item.id && (
                              <CropBoxEditor
                                imageUrl={job.sourceImageUrl}
                                value={cropValues}
                                onChange={setCropValues}
                                onCancel={() => setCropItem(null)}
                                onApply={() => cropMutation.mutate({ id: item.id, box: cropValues })}
                                isPending={cropMutation.isPending}
                              />
                            )}
                            <details className="rounded-lg border p-3">
                              <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Original reference and detection status</summary>
                              <div className="mt-3 flex gap-3">
                                <img src={job.sourceImageUrl} alt="Original group photo reference" className="h-16 w-16 rounded-md border object-cover" />
                                <div className="min-w-0 text-xs text-muted-foreground">
                                  <a className="font-medium text-primary underline" href={job.sourceImageUrl} target="_blank" rel="noreferrer">Open original image</a>
                                  <p className="mt-1">Crop: x {item.cropBox.x}, y {item.cropBox.y}, width {item.cropBox.width}, height {item.cropBox.height} (0-1000 scale).</p>
                                  <p className="mt-1">{item.needsReview ? "Manual review requested." : "Detection confidence acceptable; approval is still required."}</p>
                                </div>
                              </div>
                            </details>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </>
              )}

              {job.status === "completed" && job.items?.length === 0 && (
                <Card className="rounded-2xl"><CardContent className="p-6 text-sm text-muted-foreground">No products were separated. Retry or define a manual crop from the original photo.</CardContent></Card>
              )}
            </>
          ) : jobId ? (
            <Card className="rounded-2xl"><CardContent className="p-6 text-sm text-muted-foreground">Could not load this processing job.</CardContent></Card>
          ) : (
            <Card className="flex min-h-72 items-center justify-center rounded-2xl border-dashed">
              <CardContent className="max-w-sm py-10 text-center">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary"><ImagePlus className="h-7 w-7" /></span>
                <h2 className="mt-4 text-lg font-semibold">Your review gallery will appear here</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Upload a photo to detect products, create independent crops, and review the source-backed results.</p>
              </CardContent>
            </Card>
          )}

          {collectionId && (
            <Card className="rounded-2xl">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base"><Check className="h-4 w-4 text-primary" /> Saved collection preview</CardTitle>
                <CardDescription>These are approved image sets saved to the selected collection. They are not storefront listings.</CardDescription>
              </CardHeader>
              <CardContent>
                {(collectionItemsQuery.data || []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">{collectionItemsQuery.isLoading ? "Loading collection..." : "No approved images saved yet."}</p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {(collectionItemsQuery.data || []).slice(0, 8).map((item) => (
                      <a key={item.id} href={item.mainImageUrl} target="_blank" rel="noreferrer" className="overflow-hidden rounded-xl border bg-background">
                        <img src={item.mainImageUrl} alt={item.name} className="h-32 w-full object-contain" />
                        <span className="block truncate p-2 text-xs font-medium">{item.name}</span>
                      </a>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <MobileSellerShell
        title="AI Image Separator"
        testId="m-admin-product-image-separator"
        right={<button type="button" aria-label="Choose product photo" onClick={() => document.querySelector<HTMLInputElement>('input[aria-label="Upload a group product photograph"]')?.click()} className="grid h-11 w-11 place-items-center border-0 bg-transparent text-foreground"><ImagePlus className="h-5 w-5" /></button>}
      >
        {content}
      </MobileSellerShell>
    );
  }

  return <DashboardLayout role={user?.role as any}>{content}</DashboardLayout>;
}
