import { firstFormError } from "@/lib/formErrors";
import { useState, useEffect } from "react";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import MobileAddProductWizard from "@/components/mobile/MobileAddProductWizard";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { z } from "zod";
import { insertProductSchema } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import DashboardLayout from "@/components/DashboardLayout";
import ProductGallery from "@/components/ProductGallery";
import ProductVideoField from "@/components/ProductVideoField";
import { CategorySelect } from "@/components/CategorySelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Loader2 } from "lucide-react";

interface Category {
  id: string;
  name: string;
  slug: string;
}

interface Product {
  id: string;
  name: string;
  description: string;
  category: string | null;
  categoryId: string | null;
  price: string;
  discount: number | null;
  costPrice: string | null;
  stock: number;
  images?: string[] | null;
  video: string | null;
  deliveryDuration: string | null;
  sellerId: string;
  storeId: string | null;
  dynamicFields?: Record<string, any>;
}

interface ProductVariant {
  id: string;
  color: string | null;
  size: string | null;
  stock: number;
  images: string[];
}

const productFormSchema = insertProductSchema.extend({
  name: z.string().min(1, "Product name is required"),
  description: z.string().min(1, "Description is required"),
  categoryId: z.string().optional(),
  price: z.string().min(1, "Price is required"),
  discount: z.number().int().min(0).max(99).default(0),
  costPrice: z.string().optional(),
  stock: z.number().min(0, "Stock must be 0 or greater"),
  // Editing: older products may have fewer than 3 photos; they can still be saved (new products need 3).
  images: z.array(z.string().min(1)).min(1, "Add at least one photo").max(8, "Maximum 8 photos"),
  video: z.string().url("Enter a valid video link").optional().or(z.literal("")),
  deliveryDuration: z.string().trim().min(1, "Delivery duration is required"),
});

type ProductFormData = z.infer<typeof productFormSchema>;

export default function AdminProductEdit() {
  const [, navigate] = useLocation();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState("");
  const [variantEdits, setVariantEdits] = useState<Record<string, { color: string; stock: number }>>({});
  const { isMobile } = useMobileDevice();
  // Admins need "Manage products" (super admins always have it).
  const { data: myPerms } = useQuery<Record<string, boolean> | null>({
    queryKey: ["/api/admin/my-permissions"],
    queryFn: async () => { const r = await fetch("/api/admin/my-permissions", { credentials: "include" }); return r.ok ? r.json() : null; },
    enabled: user?.role === "admin",
    staleTime: 60_000,
  });
  const lacksProductPermission = user?.role === "admin" && myPerms != null && myPerms.canManageProducts === false;

  // Extract product ID from URL
  const productId = window.location.pathname.split("/")[3];

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || (user?.role !== "admin" && user?.role !== "super_admin"))) {
      navigate("/auth");
    }
  }, [isAuthenticated, authLoading, user, navigate]);

  const { data: product, isLoading: productLoading } = useQuery<Product>({
    queryKey: ["/api/admin/products", productId],
    queryFn: async () => {
      if (!productId) throw new Error("Missing product id");
      const res = await fetch(`/api/admin/products/${productId}`, { credentials: "include" });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || "Failed to load product");
      }
      return res.json();
    },
    enabled: !!productId,
  });

  const {
    data: productVariants = [],
    isLoading: variantsLoading,
    error: variantsError,
  } = useQuery<ProductVariant[]>({
    queryKey: ["/api/admin/products", productId, "variants"],
    queryFn: async () => {
      const response = await fetch(`/api/admin/products/${encodeURIComponent(productId)}/variants`, { credentials: "include" });
      if (!response.ok) throw new Error("Could not load this product's color options.");
      return response.json();
    },
    enabled: Boolean(productId),
  });

  const productSellerId = product?.sellerId;
  const { data: productStore } = useQuery<{ id: string; storeType?: string | null }>({
    queryKey: ["/api/stores/by-seller", productSellerId],
    queryFn: async () => {
      if (!productSellerId) throw new Error("The product does not have a seller");
      const response = await fetch(`/api/stores/by-seller/${encodeURIComponent(productSellerId)}`, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to load the product's store");
      return response.json();
    },
    enabled: isMobile && Boolean(productSellerId),
  });

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ["/api/categories"],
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
    },
  });

  // Update form when product data loads
  useEffect(() => {
    if (product) {
      form.reset({
        name: product.name,
        description: product.description,
        categoryId: product.categoryId || undefined,
        price: String(product.price ?? ""),
        discount: Number.isFinite(Number(product.discount)) ? Number(product.discount) : 0,
        costPrice: product.costPrice ? String(product.costPrice) : "",
        // Older products can have no stock saved; treat it as 0 so the form can be saved.
        stock: Number.isFinite(Number(product.stock)) ? Number(product.stock) : 0,
        images: Array.isArray(product.images) ? product.images : [],
        video: product.video || "",
        deliveryDuration: String(product.deliveryDuration || ""),
      });
      setImageUrls(Array.isArray(product.images) ? product.images : []);
      setVideoUrl(product.video || "");
    }
  }, [product, form]);

  useEffect(() => {
    setVariantEdits(Object.fromEntries(productVariants.map((variant) => [
      variant.id,
      { color: String(variant.color || ""), stock: Math.max(0, Number(variant.stock) || 0) },
    ])));
  }, [productVariants]);

  // Photos and video live outside the form fields; keep the form's copy in step
  // so its checks (3 photos, optional video) see them. Without this the form could never be sent.
  useEffect(() => {
    form.setValue("images", imageUrls, { shouldValidate: form.formState.isSubmitted });
    form.setValue("video", videoUrl, { shouldValidate: form.formState.isSubmitted });
  }, [imageUrls, videoUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateProductMutation = useMutation({
    mutationFn: async (data: ProductFormData) => {
      const normalizedCategoryId = String(data.categoryId || "").trim() || undefined;
      const response = await apiRequest("PATCH", `/api/products/${productId}`, {
        ...data,
        categoryId: normalizedCategoryId,
        images: imageUrls,
        video: videoUrl || undefined,
      });
      const updatedProduct = await response.json();
      const variantErrors: string[] = [];
      for (const variant of productVariants) {
        const edit = variantEdits[variant.id];
        if (!edit || (edit.color.trim() === String(variant.color || "").trim() && edit.stock === Number(variant.stock || 0))) {
          continue;
        }
        try {
          const variantResponse = await apiRequest("PUT", `/api/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variant.id)}`, {
            color: edit.color.trim(),
            size: variant.size || "",
            images: Array.isArray(variant.images) ? variant.images : [],
            stock: edit.stock,
          });
          const result = await variantResponse.json();
          if (result?.imageCleanupWarning) variantErrors.push(`${edit.color}: ${result.imageCleanupWarning}`);
        } catch (error: any) {
          variantErrors.push(`${edit.color || "Unnamed color"}: ${error?.message || "could not save"}`);
        }
      }
      return { updatedProduct, variantErrors };
    },
    onSuccess: ({ updatedProduct, variantErrors }: { updatedProduct: any; variantErrors: string[] }) => {
      toast({
        title: variantErrors.length ? "Product updated with color issues" : updatedProduct?.imageCleanupWarning ? "Product updated" : "Success",
        description: [
          updatedProduct?.imageCleanupWarning,
          variantErrors.length ? `Color options could not all be saved: ${variantErrors.join("; ")}` : null,
          !updatedProduct?.imageCleanupWarning && !variantErrors.length ? "Product updated successfully" : null,
        ].filter(Boolean).join(" "),
        variant: updatedProduct?.imageCleanupWarning || variantErrors.length ? "destructive" : "default",
      });
      if (updatedProduct?.id) {
        queryClient.setQueryData(["/api/admin/products", updatedProduct.id], updatedProduct);
      }
      queryClient.invalidateQueries({ queryKey: ["/api/admin/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/products", productId] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/products", productId, "variants"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", productId, "variants"] });
      queryClient.invalidateQueries({ queryKey: ["/api/homepage/featured-products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/homepage/new-arrivals"] });
      navigate("/admin/products");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update product",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: ProductFormData) => {
    if (imageUrls.length < 1) {
      toast({
        title: "Error",
        description: "Add at least one photo.",
        variant: "destructive",
      });
      return;
    }

    updateProductMutation.mutate({
      ...data,
      images: imageUrls,
      video: videoUrl,
    });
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

  if (productLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Phone (approved design, 6 Dec 2026).
  if (isMobile) {
    return (
      <MobileAddProductWizard
        open
        editProduct={product}
        adminMode
        onClose={() => navigate("/admin/products")}
        store={productStore || (product ? { id: product.storeId || "", storeType: product.dynamicFields?.storeType } : null)}
        userId={product?.sellerId || user?.id || ""}
      />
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
              <h1 className="text-3xl font-bold text-foreground" data-testid="heading-edit-product">
                Edit Product
              </h1>
              <p className="text-muted-foreground mt-1">Update product information</p>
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

                <div>
                  <Label htmlFor="discount">Discount (%)</Label>
                  <Input
                    id="discount"
                    type="number"
                    min="0"
                    max="99"
                    step="1"
                    {...form.register("discount", { valueAsNumber: true })}
                    data-testid="input-discount"
                  />
                  <p className="mt-1 text-sm text-muted-foreground">Applied to the selling price; buyers see the original price crossed out.</p>
                  {form.formState.errors.discount && (
                    <p className="mt-1 text-sm text-destructive">{form.formState.errors.discount.message}</p>
                  )}
                </div>

                <div>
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
                </div>
                <div>
                  <Label htmlFor="deliveryDuration">
                    Delivery Duration <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="deliveryDuration"
                    {...form.register("deliveryDuration")}
                    placeholder="e.g. 3 days or 4-6 business days"
                    data-testid="input-delivery-duration"
                  />
                  {form.formState.errors.deliveryDuration && (
                    <p className="mt-1 text-sm text-destructive">{form.formState.errors.deliveryDuration.message}</p>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Color options &amp; stock</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {variantsLoading ? (
                  <p className="text-sm text-muted-foreground">Loading saved color options…</p>
                ) : variantsError ? (
                  <p role="alert" className="text-sm text-destructive">{variantsError.message}</p>
                ) : productVariants.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No saved color options for this product.</p>
                ) : (
                  <div className="space-y-3">
                    {productVariants.map((variant, index) => {
                      const edit = variantEdits[variant.id] || { color: String(variant.color || ""), stock: Number(variant.stock) || 0 };
                      const variantImages = Array.isArray(variant.images) ? variant.images : [];
                      return (
                        <div key={variant.id} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
                          <label className="space-y-1">
                            <span className="text-xs font-medium text-muted-foreground">
                              Color option{variant.size ? ` · ${variant.size}` : ""} {productVariants.filter((row) => row.color === variant.color).length > 1 ? `(${index + 1})` : ""}
                            </span>
                            <Input
                              aria-label={`Color option ${index + 1}`}
                              value={edit.color}
                              maxLength={100}
                              onChange={(event) => setVariantEdits((current) => ({
                                ...current,
                                [variant.id]: { ...edit, color: event.target.value },
                              }))}
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-xs font-medium text-muted-foreground">Stock</span>
                            <Input
                              aria-label={`Stock for color option ${index + 1}`}
                              type="number"
                              min={0}
                              step={1}
                              value={edit.stock}
                              onChange={(event) => setVariantEdits((current) => ({
                                ...current,
                                [variant.id]: { ...edit, stock: Math.max(0, Number(event.target.value) || 0) },
                              }))}
                            />
                          </label>
                          {variantImages.length > 0 && (
                            <div className="flex flex-wrap gap-2 sm:col-span-2">
                              {variantImages.map((image, imageIndex) => (
                                <img key={`${image}-${imageIndex}`} src={image} alt={`${variant.color || "Color"} option photo ${imageIndex + 1}`} className="h-14 w-14 rounded-md border object-cover" />
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Product photos <span className="text-sm font-normal text-muted-foreground">(up to 8)</span></CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <ProductGallery
                  images={imageUrls}
                  onChange={setImageUrls}
                  maxImages={8}
                  required
                  description="Preview photos, rotate Cloudinary images, and choose which image appears first on the product."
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
                disabled={updateProductMutation.isPending}
                data-testid="button-submit"
              >
                {updateProductMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Update Product
              </Button>
            </div>
          </form>
      </div>
    </DashboardLayout>
  );
}
