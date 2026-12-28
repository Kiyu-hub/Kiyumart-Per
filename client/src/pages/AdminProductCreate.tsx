import { firstFormError } from "@/lib/formErrors";
import { useState, useEffect } from "react";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { PhoneProductForm } from "@/components/mobile/PhoneProductForm";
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
import MediaUploadInput from "@/components/MediaUploadInput";
import ProductVideoField from "@/components/ProductVideoField";
import { CategorySelect } from "@/components/CategorySelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Loader2, Plus, X } from "lucide-react";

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
    },
  });

  // Photos and video live outside the form fields; keep the form's copy in step
  // so its checks (3 photos, optional video) see them. Without this the form could never be sent.
  useEffect(() => {
    form.setValue("images", imageUrls, { shouldValidate: form.formState.isSubmitted });
    form.setValue("video", videoUrl, { shouldValidate: form.formState.isSubmitted });
  }, [imageUrls, videoUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  const createProductMutation = useMutation({
    mutationFn: async (data: ProductFormData) => {
      const payload: any = {
        ...data,
        images: imageUrls,
        video: videoUrl,
      };

      // Admin creates on behalf of seller via admin endpoint
      if (user?.role === 'admin' || user?.role === 'super_admin') {
        if (!payload.sellerId) throw new Error('Please select a seller');
        return apiRequest("POST", "/api/admin/products", payload);
      }

      // Seller creates their own product
      return apiRequest("POST", "/api/products", payload);
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Product created successfully",
      });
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

  const onSubmit = (data: ProductFormData) => {
    if (imageUrls.length < 3) {
      toast({
        title: "Error",
        description: "Add at least 3 product photos. More are optional.",
        variant: "destructive",
      });
      return;
    }

    createProductMutation.mutate({
      ...data,
      images: imageUrls,
      video: videoUrl,
    });
  };

  const addImageUrl = (url: string) => {
    setImageUrls([...imageUrls, url]);
  };

  const removeImageUrl = (index: number) => {
    setImageUrls(imageUrls.filter((_, i) => i !== index));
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

                  {/* Admin only: pick seller to create on behalf */}
                  {(user?.role === 'admin' || user?.role === 'super_admin') && (
                    <div>
                      <Label htmlFor="sellerId">Seller</Label>
                      <select id="sellerId" {...form.register('sellerId')} className="w-full mt-1 p-2 border rounded" data-testid="select-seller">
                        <option value="">Select seller</option>
                        {sellers && sellers.map((s: any) => (
                          <option key={s.id} value={s.id}>{s.name || s.email}</option>
                        ))}
                      </select>
                      {form.formState.errors.sellerId && (
                        <p className="text-sm text-destructive mt-1">{form.formState.errors.sellerId.message}</p>
                      )}
                    </div>
                  )}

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
                    onChange={(url: string) => { if (imageUrls.length < 8) addImageUrl(url); }}
                    accept="image"
                    placeholder="https://example.com/image.jpg"
                    description="Upload product images (max 10MB each)"
                  />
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
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon"
                          className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"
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
                disabled={createProductMutation.isPending}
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
