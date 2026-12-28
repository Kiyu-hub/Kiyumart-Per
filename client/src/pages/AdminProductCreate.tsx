import { firstFormError } from "@/lib/formErrors";
import { useState, useEffect } from "react";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { PhoneProductForm } from "@/components/mobile/PhoneProductForm";
import { DetectedColorInventory } from "@/components/DetectedColorInventory";
import { detectDominantImageColor, type DetectedImageColor } from "@/lib/imageColorDetection";
import { getDetectedColorGroups } from "@/lib/productColorInventory";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { z } from "zod";
import { insertProductSchema } from "@shared/schema";
import { buildStoreTypeProductDefaults, getStoreTypeProductFields, getStoreTypeProductSchema, STORE_TYPES, type StoreType } from "@shared/storeTypes";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import DashboardLayout from "@/components/DashboardLayout";
import MediaUploadInput from "@/components/MediaUploadInput";
import ProductVideoField from "@/components/ProductVideoField";
import { CategorySelect } from "@/components/CategorySelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Loader2, Plus, Upload, X } from "lucide-react";

const productFormSchema = insertProductSchema.extend({
  name: z.string().min(1, "Product name is required"),
  description: z.string().min(1, "Description is required"),
  categoryId: z.string().optional(),
  price: z.string().min(1, "Price is required"),
  discount: z.number().int().min(0).max(99).default(0),
  costPrice: z.string().optional(),
  stock: z.number().min(0, "Stock must be 0 or greater"),
  images: z.array(z.string().min(1)).min(3, "Add at least 3 product photos").max(8, "Maximum 8 photos"),
  video: z.string().url("Enter a valid video link").optional().or(z.literal("")),
  dynamicFields: z.record(z.any()).optional(),
  deliveryDuration: z.string().trim().min(1, "Delivery duration is required"),
  // When an admin creates on behalf of a seller, they must pick a seller
  sellerId: z.string().optional(),
});

type ProductFormData = z.infer<typeof productFormSchema>;

export default function AdminProductCreate() {
  const [, navigate] = useLocation();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [imageColors, setImageColors] = useState<Record<string, DetectedImageColor | null>>({});
  const [imageColorNames, setImageColorNames] = useState<Record<string, string>>({});
  const [colorStockByName, setColorStockByName] = useState<Record<string, string>>({});
  const [uploadingImages, setUploadingImages] = useState(false);
  const [imageUploadStatus, setImageUploadStatus] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const { isMobile } = useMobileDevice();
  // Admins need "Manage products" (super admins always have it).
  const { data: myPerms } = useQuery<Record<string, boolean> | null>({
    queryKey: ["/api/admin/my-permissions"],
    queryFn: async () => { const r = await fetch("/api/admin/my-permissions", { credentials: "include" }); return r.ok ? r.json() : null; },
    enabled: user?.role === "admin",
    staleTime: 60_000,
  });
  const lacksProductPermission = user?.role === "admin" && myPerms != null && myPerms.canManageProducts === false;

  useEffect(() => {
    // Product creation via UI is allowed for sellers and admins (admins can create on behalf of sellers)
    const allowedRoles = ["seller", "admin", "super_admin"];
    if (!authLoading && (!isAuthenticated || !allowedRoles.includes(user?.role || ""))) {
      navigate("/auth");
    }
  }, [isAuthenticated, authLoading, user, navigate]);

  // Admin-only: fetch sellers for "create on behalf" workflow
  const { data: sellers = [] } = useQuery<any[]>({
    queryKey: ["/api/users", "role=seller"],
    queryFn: async () => {
      const res = await fetch('/api/users?role=seller');
      return res.json();
    },
    enabled: user?.role === 'admin' || user?.role === 'super_admin',
  });

  const form = useForm<ProductFormData>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      name: "",
      description: "",
      categoryId: undefined,
      price: "",
      discount: 0,
      costPrice: "",
      stock: 0,
      images: [],
      video: "",
      deliveryDuration: "",
      dynamicFields: { storeSpecific: {} },
    },
  });
  const selectedSellerId = form.watch("sellerId");
  const { data: sellerStore, isLoading: isLoadingSellerStore, error: sellerStoreError } = useQuery<{ storeType?: string | null }>({
    queryKey: ["/api/stores/by-seller", selectedSellerId],
    queryFn: async () => {
      const response = await fetch(`/api/stores/by-seller/${encodeURIComponent(selectedSellerId || "")}`, { credentials: "include" });
      if (!response.ok) throw new Error("Could not load this seller's store details.");
      return response.json();
    },
    enabled: Boolean(selectedSellerId),
    retry: false,
  });
  const selectedStoreType = STORE_TYPES.includes(sellerStore?.storeType as StoreType)
    ? sellerStore?.storeType as StoreType
    : undefined;
  const storeSpecificFields = selectedStoreType ? getStoreTypeProductFields(selectedStoreType) : [];
  const colorGroups = getDetectedColorGroups(imageUrls, imageColors, imageColorNames);
  const totalColorStock = colorGroups.reduce((total, group) => {
    const quantity = Number(colorStockByName[group.key]);
    return total + (Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 0);
  }, 0);
  const setFormValue = form.setValue;

  useEffect(() => {
    setFormValue("dynamicFields", { storeSpecific: {} }, { shouldDirty: true });
  }, [selectedSellerId, setFormValue]);

  useEffect(() => {
    if (!selectedStoreType) return;
    setFormValue("dynamicFields", {
      storeType: selectedStoreType,
      storeSpecific: buildStoreTypeProductDefaults(selectedStoreType),
    }, { shouldDirty: true });
  }, [selectedStoreType, setFormValue]);

  // Photos and video live outside the form fields; keep the form's copy in step
  // so its checks (3 photos, optional video) see them. Without this the form could never be sent.
  useEffect(() => {
    form.setValue("images", imageUrls, { shouldValidate: form.formState.isSubmitted });
    form.setValue("video", videoUrl, { shouldValidate: form.formState.isSubmitted });
  }, [imageUrls, videoUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  const createProductMutation = useMutation({
    mutationFn: async (data: ProductFormData) => {
      const normalizedColorGroups = colorGroups.map((group) => ({
        ...group,
        stock: Number(colorStockByName[group.key] || 0),
      }));
      const payload: any = {
        ...data,
        stock: colorGroups.length > 0 ? totalColorStock : data.stock,
        images: imageUrls,
        video: videoUrl,
      };

      // Admin creates on behalf of seller via admin endpoint
      if (user?.role === 'admin' || user?.role === 'super_admin') {
        if (!payload.sellerId) throw new Error('Please select a seller');
        const response = await apiRequest("POST", "/api/admin/products", payload);
        const product = await response.json();
        const variantErrors: string[] = [];
        for (const group of normalizedColorGroups) {
          try {
            await apiRequest("POST", `/api/products/${encodeURIComponent(product.id)}/variants`, {
              color: group.name,
              images: group.images,
              stock: group.stock,
            });
          } catch (error: any) {
            variantErrors.push(`${group.name}: ${error?.message || "could not save color stock"}`);
          }
        }
        return { product, variantErrors };
      }

      // Seller creates their own product
      const response = await apiRequest("POST", "/api/products", payload);
      return { product: await response.json(), variantErrors: [] as string[] };
    },
    onSuccess: ({ variantErrors }) => {
      toast(variantErrors.length > 0
        ? { title: "Product created with inventory issue", description: `Some color stock could not be saved: ${variantErrors.join("; ")}. Edit the product to correct its variants.`, variant: "destructive" }
        : { title: "Success", description: "Product created successfully" });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/homepage/featured-products"] });
      navigate("/admin/products");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create product",
        variant: "destructive",
      });
    },
  });

  const uploadProductImages = async (files: File[]) => {
    const remainingSlots = 8 - imageUrls.length;
    if (remainingSlots <= 0) {
      toast({ title: "Photo limit reached", description: "A product can have up to 8 photos.", variant: "destructive" });
      return;
    }

    const selectedFiles = files.slice(0, remainingSlots);
    const skippedCount = files.length - selectedFiles.length;
    setUploadingImages(true);
    setImageUploadStatus("Preparing image uploads…");
    const failures: string[] = [];
    let uploadedCount = 0;
    try {
      for (let index = 0; index < selectedFiles.length; index += 1) {
        const file = selectedFiles[index];
        setImageUploadStatus(`Uploading ${index + 1} of ${selectedFiles.length}: ${file.name}`);
        if (!file.type.startsWith("image/")) {
          failures.push(`${file.name}: not an image`);
          continue;
        }
        if (file.size > 10 * 1024 * 1024) {
          failures.push(`${file.name}: over 10 MB`);
          continue;
        }

        let detectedColor: DetectedImageColor | null = null;
        try {
          detectedColor = await detectDominantImageColor(file);
        } catch {
          detectedColor = null;
        }

        try {
          const formData = new FormData();
          formData.append("file", file);
          const response = await fetch("/api/upload/image", {
            method: "POST",
            body: formData,
            credentials: "include",
          });
          const responseText = await response.text();
          let result: any = null;
          try {
            result = responseText ? JSON.parse(responseText) : null;
          } catch {
            result = null;
          }
          if (!response.ok) throw new Error(result?.error || responseText || "Image upload failed");
          if (!result?.url) throw new Error("Upload succeeded but no image URL was returned");

          setImageUrls((current) => current.length < 8 ? [...current, result.url] : current);
          setImageColors((current) => ({ ...current, [result.url]: detectedColor }));
          uploadedCount += 1;
        } catch (error: any) {
          failures.push(`${file.name}: ${error?.message || "upload failed"}`);
        }
      }

      const skippedMessage = skippedCount > 0 ? ` ${skippedCount} image(s) skipped because the 8-photo limit was reached.` : "";
      if (failures.length > 0) {
        toast({
          title: uploadedCount > 0 ? "Some images were not uploaded" : "Image upload failed",
          description: `${uploadedCount} uploaded. ${failures.join("; ")}.${skippedMessage}`,
          variant: "destructive",
        });
      } else {
        toast({
          title: "Images uploaded",
          description: `${uploadedCount} image(s) added. Color suggestions are approximate; review them before saving.${skippedMessage}`,
        });
      }
    } finally {
      setUploadingImages(false);
      setImageUploadStatus("");
    }
  };

  const onSubmit = (data: ProductFormData) => {
    if (uploadingImages) {
      toast({ title: "Please wait", description: "Image uploads must finish before saving.", variant: "destructive" });
      return;
    }
    if (!selectedSellerId) {
      toast({ title: "Select a seller", description: "Choose the seller this product belongs to before saving.", variant: "destructive" });
      return;
    }
    if (imageUrls.length < 3) {
      toast({
        title: "Error",
        description: "Add at least 3 product photos. More are optional.",
        variant: "destructive",
      });
      return;
    }
    if ((user?.role === "admin" || user?.role === "super_admin") && selectedSellerId) {
      if (isLoadingSellerStore) {
        toast({ title: "Please wait", description: "Loading the seller's store details.", variant: "destructive" });
        return;
      }
      if (sellerStoreError) {
        toast({ title: "Can't load seller details", description: "Reload the seller's store information and try again.", variant: "destructive" });
        return;
      }
      if (selectedStoreType) {
        const storeSpecific = buildStoreTypeProductDefaults(selectedStoreType, data.dynamicFields?.storeSpecific);
        const validation = getStoreTypeProductSchema(selectedStoreType).safeParse(storeSpecific);
        if (!validation.success) {
          const firstIssue = validation.error.issues[0];
          const fieldLabel = storeSpecificFields.find((field) => field.name === firstIssue?.path[0])?.label;
          toast({
            title: "Complete the product details",
            description: `${fieldLabel || String(firstIssue?.path[0] || "Required field")}: ${firstIssue?.message || "is required."}`,
            variant: "destructive",
          });
          return;
        }
        data.dynamicFields = { ...(data.dynamicFields || {}), storeType: selectedStoreType, storeSpecific };
      }
    }
    if (colorGroups.some((group) => {
      const value = colorStockByName[group.key];
      return value === undefined || value.trim() === "" || !/^\d+$/.test(value) || !Number.isSafeInteger(Number(value));
    })) {
      toast({ title: "Add stock for every color", description: "Enter a whole number of 0 or more for each color, including zero when unavailable.", variant: "destructive" });
      return;
    }

    createProductMutation.mutate({
      ...data,
      stock: colorGroups.length > 0 ? totalColorStock : data.stock,
      images: imageUrls,
      video: videoUrl,
    });
  };

  const addImageUrl = (url: string) => {
    setImageUrls((current) => current.length < 8 ? [...current, url] : current);
  };

  const removeImageUrl = (index: number) => {
    const removedUrl = imageUrls[index];
    setImageUrls(imageUrls.filter((_, i) => i !== index));
    if (removedUrl) {
      setImageColorNames((current) => { const next = { ...current }; delete next[removedUrl]; return next; });
      setImageColors((current) => {
        const next = { ...current };
        delete next[removedUrl];
        return next;
      });
    }
  };

  if (authLoading || !isAuthenticated || (user?.role !== "admin" && user?.role !== "super_admin")) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (lacksProductPermission) {
    return (
      <DashboardLayout role={user?.role as any}>
        <div className="mx-auto max-w-md py-16 text-center" data-testid="no-product-permission">
          <h2 className="text-lg font-semibold">You can't change products yet</h2>
          <p className="mt-2 text-sm text-muted-foreground">Ask the super admin to turn on "Manage products" for you in Permissions.</p>
          <button type="button" onClick={() => navigate("/admin/products")} className="mt-5 h-11 rounded-full border border-border px-5 text-sm font-semibold">Back to products</button>
        </div>
      </DashboardLayout>
    );
  }

  // Phone (approved design, 6 Dec 2026).
  if (isMobile) {
    return (
      <PhoneProductForm title="Add a product" form={form} images={imageUrls} setImages={setImageUrls} video={videoUrl} setVideo={setVideoUrl}
        sellers={Array.isArray(sellers) ? sellers : []} saving={createProductMutation.isPending} saveLabel="Add product"
        showDiscount={false}
        onBulkImageUpload={uploadProductImages}
        uploadingImageStatus={imageUploadStatus}
        imageColorSuggestions={imageColors}
        imageColorNames={imageColorNames}
        colorStockByName={colorStockByName}
        onImageColorChange={(image, value) => setImageColorNames((current) => ({ ...current, [image]: value }))}
        onColorStockChange={(colorKey, value) => setColorStockByName((current) => ({ ...current, [colorKey]: value }))}
        colorGroups={colorGroups}
        totalColorStock={totalColorStock}
        storeSpecificFields={storeSpecificFields}
        onSubmit={form.handleSubmit(onSubmit, (errors) => toast({ title: "Can't save yet", description: firstFormError(errors), variant: "destructive" }))} onCancel={() => navigate("/admin/products")} />
    );
  }

  return (
    <DashboardLayout role={user?.role as any}>
      <div className="p-8">
          <div className="flex items-center gap-4 mb-6">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/admin/products")}
              data-testid="button-back"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex-1">
              <h1 className="text-3xl font-bold text-foreground" data-testid="heading-create-product">
                Create New Product
              </h1>
              <p className="text-muted-foreground mt-1">Add a new product to your catalog</p>
            </div>
          </div>

          <form onSubmit={form.handleSubmit(onSubmit, (errors) => toast({ title: "Can't save yet", description: firstFormError(errors), variant: "destructive" }))} className="max-w-3xl space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Basic Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="name">
                    Product Name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="name"
                    {...form.register("name")}
                    placeholder="Enter product name"
                    data-testid="input-name"
                  />
                  {form.formState.errors.name && (
                    <p className="text-sm text-destructive mt-1">{form.formState.errors.name.message}</p>
                  )}
                </div>

                <div>
                  <Label htmlFor="description">
                    Description <span className="text-destructive">*</span>
                  </Label>
                  <Textarea
                    id="description"
                    {...form.register("description")}
                    placeholder="Enter product description"
                    rows={4}
                    data-testid="input-description"
                  />
                  {form.formState.errors.description && (
                    <p className="text-sm text-destructive mt-1">{form.formState.errors.description.message}</p>
                  )}
                </div>

                <CategorySelect
                  value={form.watch("categoryId")}
                  onValueChange={(value) => form.setValue("categoryId", value)}
                  label="Category"
                  required={false}
                  error={form.formState.errors.categoryId?.message}
                  testId="select-category"
                />
                <div>
                  <Label htmlFor="sellerId">Seller</Label>
                  <select id="sellerId" {...form.register("sellerId")} className="w-full mt-1 p-2 border rounded" data-testid="select-seller">
                    <option value="">Select seller</option>
                    {sellers && sellers.map((seller: any) => (
                      <option key={seller.id} value={seller.id}>{seller.name || seller.email}</option>
                    ))}
                  </select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Seller product details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {!selectedSellerId ? (
                  <p className="text-sm text-muted-foreground">Select a seller to load the required details for their store.</p>
                ) : isLoadingSellerStore ? (
                  <p className="text-sm text-muted-foreground">Loading seller store details…</p>
                ) : sellerStoreError ? (
                  <p className="text-sm text-destructive">Could not load this seller's store details. Try selecting the seller again.</p>
                ) : storeSpecificFields.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No additional store-specific details are required.</p>
                ) : (
                  storeSpecificFields.map((field) => {
                    const dynamicFields = form.watch("dynamicFields") || {};
                    const values = dynamicFields.storeSpecific || {};
                    const value = values[field.name] ?? (field.type === "multiselect" ? [] : "");
                    const update = (nextValue: any) => form.setValue("dynamicFields", {
                      ...dynamicFields,
                      storeType: selectedStoreType,
                      storeSpecific: { ...values, [field.name]: nextValue },
                    }, { shouldDirty: true });
                    return (
                      <div key={field.name} className="space-y-2">
                        <Label htmlFor={`store-field-${field.name}`}>{field.label}{field.required ? " *" : ""}</Label>
                        {field.type === "select" ? (
                          <select id={`store-field-${field.name}`} value={value} onChange={(event) => update(event.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                            <option value="">Select</option>
                            {(field.options || []).map((option) => <option key={option} value={option}>{option}</option>)}
                          </select>
                        ) : field.type === "multiselect" ? (
                          <div className="flex flex-wrap gap-2">
                            {(field.options || []).map((option) => {
                              const selected: string[] = Array.isArray(value) ? value : [];
                              const active = selected.includes(option);
                              return (
                                <Button key={option} type="button" size="sm" variant={active ? "default" : "outline"}
                                  onClick={() => update(active ? selected.filter((item) => item !== option) : [...selected, option])}>
                                  {option}
                                </Button>
                              );
                            })}
                          </div>
                        ) : field.type === "textarea" ? (
                          <Textarea id={`store-field-${field.name}`} value={value} placeholder={field.placeholder} onChange={(event) => update(event.target.value)} rows={3} />
                        ) : (
                          <Input id={`store-field-${field.name}`} type={field.type === "date" || field.type === "number" ? field.type : "text"} value={value} placeholder={field.placeholder} onChange={(event) => update(event.target.value)} />
                        )}
                        {field.description && <p className="text-xs text-muted-foreground">{field.description}</p>}
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Pricing & Inventory</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="price">
                      Selling Price (GHS) <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="price"
                      type="number"
                      step="0.01"
                      {...form.register("price")}
                      placeholder="0.00"
                      data-testid="input-price"
                    />
                    {form.formState.errors.price && (
                      <p className="text-sm text-destructive mt-1">{form.formState.errors.price.message}</p>
                    )}
                  </div>

                  <div>
                    <Label htmlFor="costPrice">Was Price / Seller Cost (GHS)</Label>
                    <Input
                      id="costPrice"
                      type="number"
                      step="0.01"
                      {...form.register("costPrice")}
                      placeholder="0.00"
                      data-testid="input-cost-price"
                    />
                    <p className="mt-1 text-sm text-muted-foreground">Shown to buyers crossed out when higher than the sale price.</p>
                  </div>
                </div>

                {colorGroups.length > 0 ? (
                  <div className="rounded-md border bg-muted/30 p-3 text-sm">
                    Total stock across selected colors: <strong>{totalColorStock}</strong>
                  </div>
                ) : <div>
                  <Label htmlFor="stock">
                    Stock Quantity <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="stock"
                    type="number"
                    {...form.register("stock", { valueAsNumber: true })}
                    placeholder="0"
                    data-testid="input-stock"
                  />
                  {form.formState.errors.stock && (
                    <p className="text-sm text-destructive mt-1">{form.formState.errors.stock.message}</p>
                  )}
                </div>}

                <div>
                  <Label htmlFor="deliveryDuration">Delivery Duration <span className="text-destructive">*</span></Label>
                  <Input
                    id="deliveryDuration"
                    {...form.register("deliveryDuration")}
                    placeholder="1-2 business days"
                    data-testid="input-delivery-duration"
                  />
                  {form.formState.errors.deliveryDuration && (
                    <p className="mt-1 text-sm text-destructive">{form.formState.errors.deliveryDuration.message}</p>
                  )}
                  <p className="text-sm text-muted-foreground mt-1">How long it takes to deliver this product</p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Product photos <span className="text-sm font-normal text-muted-foreground">(3 needed, up to 8)</span></CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <MediaUploadInput
                    id="product-image"
                    label="Add Product Image"
                    value=""
                    onChange={(url: string) => addImageUrl(url)}
                    accept="image"
                    placeholder="https://example.com/image.jpg"
                    description="Upload product images (max 10MB each)"
                    disabled={uploadingImages || imageUrls.length >= 8}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label
                    htmlFor="bulk-product-images"
                    className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-4 text-sm font-medium hover:bg-accent ${uploadingImages || imageUrls.length >= 8 ? "pointer-events-none opacity-50" : ""}`}
                  >
                    {uploadingImages ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    {uploadingImages ? imageUploadStatus || "Uploading…" : "Upload multiple photos"}
                  </label>
                  <input
                    id="bulk-product-images"
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    disabled={uploadingImages || imageUrls.length >= 8}
                    onChange={(event) => {
                      const files = Array.from(event.target.files || []);
                      if (files.length) void uploadProductImages(files);
                      event.target.value = "";
                    }}
                  />
                  <span className="text-sm text-muted-foreground">Review the locally detected color for each photo and set stock per color below.</span>
                </div>

                {imageUrls.length > 0 && (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-4">
                    {imageUrls.map((url, index) => (
                      <div key={index} className="relative group" data-testid={`image-preview-${index}`}>
                        <img
                          src={url}
                          alt={`Product ${index + 1}`}
                          className="w-full h-32 object-cover rounded border"
                        />
                        {imageColors[url] && (
                          <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground" title="Approximate color suggestion">
                            <span className="h-3 w-3 rounded-full border border-border" style={{ backgroundColor: imageColors[url]?.hex || "transparent" }} />
                            Detected: {imageColors[url]?.name || "Color unavailable"}
                          </div>
                        )}
                        {imageColors[url] === null && (
                          <div className="mt-2 text-sm text-muted-foreground">Color not detected</div>
                        )}
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon"
                          className="absolute right-2 top-2 opacity-0 transition-opacity group-hover:opacity-100"
                          disabled={uploadingImages}
                          onClick={() => removeImageUrl(index)}
                          data-testid={`button-remove-image-${index}`}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                {imageUrls.length === 0 && (
                  <p className="text-sm text-destructive">Add at least 3 photos</p>
                )}
                <DetectedColorInventory
                  images={imageUrls}
                  suggestions={imageColors}
                  colorNames={imageColorNames}
                  stockByColor={colorStockByName}
                  onColorChange={(image, value) => setImageColorNames((current) => ({ ...current, [image]: value }))}
                  onStockChange={(colorKey, value) => setColorStockByName((current) => ({ ...current, [colorKey]: value }))}
                />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <ProductVideoField value={videoUrl} onChange={setVideoUrl} />
              </CardContent>
            </Card>

            <div className="flex gap-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/admin/products")}
                data-testid="button-cancel"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createProductMutation.isPending || uploadingImages}
                data-testid="button-submit"
              >
                {createProductMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Create Product
              </Button>
            </div>
          </form>
      </div>
    </DashboardLayout>
  );
}
