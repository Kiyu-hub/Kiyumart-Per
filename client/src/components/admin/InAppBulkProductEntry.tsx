import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { STORE_TYPE_CONFIG, type StoreType } from "@shared/storeTypes";
import ProductGallery from "@/components/ProductGallery";
import { CategorySelect } from "@/components/CategorySelect";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { validateInAppProductDraft, type InAppProductDraft } from "@/lib/inAppBulkProductValidation";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { AlertCircle, Check, Loader2, Plus, Trash2, Upload } from "lucide-react";

interface ProductStore {
  id: string;
  name: string;
  storeType?: string | null;
}

interface ImportResult {
  createdCount: number;
  failedCount: number;
  results: Array<{ row: number; success: boolean; productId?: string; name?: string; error?: string }>;
}

function createDraft(): InAppProductDraft {
  return {
    id: crypto.randomUUID(),
    name: "",
    description: "",
    price: "",
    costPrice: "",
    stock: "0",
    discount: "0",
    deliveryDuration: "",
    categoryId: "",
    images: [],
    tags: "",
    availabilityType: "instant",
    preOrderDeliveryTime: "",
    storeSpecific: {},
  };
}

function ProductStoreFields({
  storeType,
  values,
  onChange,
}: {
  storeType?: string | null;
  values: InAppProductDraft["storeSpecific"];
  onChange: (fieldName: string, value: string | string[] | number) => void;
}) {
  if (!storeType || !(storeType in STORE_TYPE_CONFIG)) return null;
  const fields = STORE_TYPE_CONFIG[storeType as StoreType].productFields.filter((field) => !field.hidden);
  if (!fields.length) return null;

  return (
    <div className="space-y-4 rounded-lg border p-4">
      <div>
        <h4 className="text-sm font-semibold">Store-specific product details</h4>
        <p className="mt-1 text-xs text-muted-foreground">Complete the required details for this store type.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => {
          const value = values[field.name];
          return (
            <div key={field.name} className={field.type === "textarea" || field.type === "multiselect" ? "sm:col-span-2" : ""}>
              <Label>
                {field.label}{field.required ? " *" : ""}
              </Label>
              {field.type === "multiselect" ? (
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {(field.options || []).map((option) => {
                    const selected = Array.isArray(value) && value.includes(option);
                    return (
                      <label key={option} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={(event) => {
                            const current = Array.isArray(value) ? value : [];
                            onChange(field.name, event.target.checked
                              ? [...current, option]
                              : current.filter((entry) => entry !== option));
                          }}
                        />
                        {option}
                      </label>
                    );
                  })}
                </div>
              ) : field.type === "select" ? (
                <select
                  value={String(value || "")}
                  onChange={(event) => onChange(field.name, event.target.value)}
                  className="mt-2 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="">Select {field.label}</option>
                  {(field.options || []).map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              ) : field.type === "textarea" ? (
                <Textarea
                  className="mt-2"
                  value={String(value || "")}
                  placeholder={field.placeholder}
                  onChange={(event) => onChange(field.name, event.target.value)}
                />
              ) : (
                <Input
                  className="mt-2"
                  type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"}
                  value={value === undefined ? "" : String(value)}
                  placeholder={field.placeholder}
                  onChange={(event) => onChange(
                    field.name,
                    field.type === "number" && event.target.value ? Number(event.target.value) : event.target.value,
                  )}
                />
              )}
              {field.description && <p className="mt-1 text-xs text-muted-foreground">{field.description}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function InAppBulkProductEntry({
  store,
}: {
  store: ProductStore | undefined;
}) {
  const { toast } = useToast();
  const [drafts, setDrafts] = useState<InAppProductDraft[]>([createDraft()]);
  const storeType = store?.storeType;
  const storeFields = storeType && storeType in STORE_TYPE_CONFIG
    ? STORE_TYPE_CONFIG[storeType as StoreType].productFields
    : [];
  const errorsById = useMemo(
    () => new Map(drafts.map((draft) => [draft.id, validateInAppProductDraft(draft, storeFields)])),
    [drafts, storeFields],
  );
  const validCount = Array.from(errorsById.values()).filter((errors) => errors.length === 0).length;
  const invalidCount = drafts.length - validCount;

  const updateDraft = (id: string, changes: Partial<InAppProductDraft>) => {
    setDrafts((current) => current.map((draft) =>
      draft.id === id ? { ...draft, ...changes, error: undefined } : draft,
    ));
  };

  const importMutation = useMutation({
    mutationFn: async () => {
      if (!store) throw new Error("Choose a managed store first.");
      const products = drafts.map((draft, index) => ({
        rowNumber: index + 2,
        name: draft.name.trim(),
        description: draft.description.trim(),
        price: draft.price,
        costPrice: draft.costPrice,
        stock: Number(draft.stock),
        discount: Number(draft.discount),
        deliveryDuration: draft.deliveryDuration.trim(),
        categoryId: draft.categoryId,
        images: draft.images,
        tags: draft.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
        dynamicFields: {
          availabilityType: draft.availabilityType,
          preOrderDeliveryTime: draft.preOrderDeliveryTime.trim(),
          storeType,
          storeSpecific: draft.storeSpecific,
        },
      }));
      const response = await apiRequest("POST", "/api/admin/products/bulk-import", {
        storeId: store.id,
        products,
      });
      return response.json() as Promise<ImportResult>;
    },
    onSuccess: async (result) => {
      const outcomes = new Map(result.results.map((item) => [item.row - 2, item]));
      const failedDrafts = drafts.flatMap((draft, index) => {
        const outcome = outcomes.get(index);
        if (outcome?.success) return [];
        return [{
          ...draft,
          error: outcome?.error || "No result was returned for this product.",
        }];
      });
      setDrafts(failedDrafts.length ? failedDrafts : [createDraft()]);
      toast({
        title: "Bulk product entry finished",
        description: `${result.createdCount} created, ${result.failedCount} failed. Failed entries remain for correction.`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/admin/products"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/products"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/stores"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/homepage/featured-products"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/admin/my-stores"] }),
      ]);
    },
    onError: (error: Error) => toast({
      title: "Could not create products",
      description: error.message || "The product batch could not be completed.",
      variant: "destructive",
    }),
  });

  const readyToSubmit = Boolean(store) && drafts.length > 0 && drafts.length <= 100 && invalidCount === 0;

  return (
    <div className="space-y-5" data-testid="in-app-bulk-product-entry">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
        <div>
          <p className="font-semibold">{drafts.length} product{drafts.length === 1 ? "" : "s"} · {validCount} ready</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Add products one at a time in the app, upload and preview photos, then create the ready products together.
          </p>
        </div>
        <Badge variant={invalidCount ? "outline" : "secondary"}>
          {invalidCount ? `${invalidCount} need attention` : "Ready to create"}
        </Badge>
      </div>

      {drafts.length > 100 && (
        <Alert variant="destructive">
          <AlertTitle>Batch limit reached</AlertTitle>
          <AlertDescription>Create up to 100 products in one batch.</AlertDescription>
        </Alert>
      )}

      {drafts.map((draft, index) => {
        const errors = errorsById.get(draft.id) || [];
        return (
          <Card key={draft.id} data-testid={`bulk-product-card-${index + 1}`}>
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
              <div>
                <CardTitle className="text-lg">Product {index + 1}</CardTitle>
                <CardDescription className="mt-1">Enter the product details and add at least three photos.</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                {draft.error && <Badge variant="destructive">Could not create</Badge>}
                {errors.length === 0 && !draft.error && <Badge variant="secondary"><Check className="mr-1 h-3 w-3" />Ready</Badge>}
                {drafts.length > 1 && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => setDrafts((current) => current.filter((entry) => entry.id !== draft.id))}
                    aria-label={`Remove product ${index + 1} from this batch`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {draft.error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{draft.error}</AlertDescription>
                </Alert>
              )}
              {errors.length > 0 && (
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Complete this product</AlertTitle>
                  <AlertDescription>{errors.join(" ")}</AlertDescription>
                </Alert>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor={`bulk-product-name-${draft.id}`}>Product name *</Label>
                  <Input
                    id={`bulk-product-name-${draft.id}`}
                    value={draft.name}
                    maxLength={200}
                    onChange={(event) => updateDraft(draft.id, { name: event.target.value })}
                    placeholder="e.g. Cotton shirt"
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor={`bulk-product-description-${draft.id}`}>Description *</Label>
                  <Textarea
                    id={`bulk-product-description-${draft.id}`}
                    value={draft.description}
                    onChange={(event) => updateDraft(draft.id, { description: event.target.value })}
                    rows={3}
                    placeholder="Describe the product for customers"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`bulk-product-price-${draft.id}`}>Price (GHS) *</Label>
                  <Input
                    id={`bulk-product-price-${draft.id}`}
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={draft.price}
                    onChange={(event) => updateDraft(draft.id, { price: event.target.value })}
                    placeholder="0.00"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`bulk-product-stock-${draft.id}`}>Stock quantity *</Label>
                  <Input
                    id={`bulk-product-stock-${draft.id}`}
                    type="number"
                    min="0"
                    step="1"
                    value={draft.stock}
                    onChange={(event) => updateDraft(draft.id, { stock: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`bulk-product-cost-${draft.id}`}>Original price (GHS)</Label>
                  <Input
                    id={`bulk-product-cost-${draft.id}`}
                    type="number"
                    min="0"
                    step="0.01"
                    value={draft.costPrice}
                    onChange={(event) => updateDraft(draft.id, { costPrice: event.target.value })}
                    placeholder="Optional"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`bulk-product-discount-${draft.id}`}>Discount (%)</Label>
                  <Input
                    id={`bulk-product-discount-${draft.id}`}
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={draft.discount}
                    onChange={(event) => updateDraft(draft.id, { discount: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`bulk-product-delivery-${draft.id}`}>Delivery duration *</Label>
                  <Input
                    id={`bulk-product-delivery-${draft.id}`}
                    value={draft.deliveryDuration}
                    onChange={(event) => updateDraft(draft.id, { deliveryDuration: event.target.value })}
                    placeholder="e.g. 2-4 business days"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`bulk-product-tags-${draft.id}`}>Tags</Label>
                  <Input
                    id={`bulk-product-tags-${draft.id}`}
                    value={draft.tags}
                    onChange={(event) => updateDraft(draft.id, { tags: event.target.value })}
                    placeholder="Separate tags with commas"
                  />
                </div>
                <div className="sm:col-span-2">
                  <CategorySelect
                    value={draft.categoryId || undefined}
                    onValueChange={(categoryId) => updateDraft(draft.id, { categoryId })}
                    storeType={storeType || undefined}
                    testId={`bulk-product-category-${index + 1}`}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`bulk-product-availability-${draft.id}`}>Availability *</Label>
                  <select
                    id={`bulk-product-availability-${draft.id}`}
                    value={draft.availabilityType}
                    onChange={(event) => updateDraft(draft.id, { availabilityType: event.target.value as InAppProductDraft["availabilityType"] })}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="instant">Ready for immediate order</option>
                    <option value="pre_order">Pre-order</option>
                  </select>
                </div>
                {draft.availabilityType === "pre_order" && (
                  <div className="space-y-2">
                    <Label htmlFor={`bulk-product-preorder-${draft.id}`}>Pre-order delivery estimate *</Label>
                    <Input
                      id={`bulk-product-preorder-${draft.id}`}
                      value={draft.preOrderDeliveryTime}
                      onChange={(event) => updateDraft(draft.id, { preOrderDeliveryTime: event.target.value })}
                      placeholder="e.g. Ships within 10-14 days"
                    />
                  </div>
                )}
              </div>

              <ProductGallery
                images={draft.images}
                onChange={(images) => updateDraft(draft.id, { images })}
                maxImages={8}
                required
                idPrefix={`bulk-product-${draft.id}`}
                description="Upload photos, choose from your library, or add image URLs. The first photo is the cover image."
              />

              <ProductStoreFields
                storeType={storeType}
                values={draft.storeSpecific}
                onChange={(fieldName, value) => updateDraft(draft.id, {
                  storeSpecific: { ...draft.storeSpecific, [fieldName]: value },
                })}
              />
            </CardContent>
          </Card>
        );
      })}

      <div className="flex flex-col-reverse justify-between gap-3 sm:flex-row">
        <Button
          type="button"
          variant="outline"
          onClick={() => setDrafts((current) => [...current, createDraft()])}
          disabled={drafts.length >= 100 || importMutation.isPending}
        >
          <Plus className="mr-2 h-4 w-4" /> Add another product
        </Button>
        <Button
          type="button"
          onClick={() => importMutation.mutate()}
          disabled={!readyToSubmit || importMutation.isPending}
        >
          {importMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
          {importMutation.isPending ? "Creating products…" : `Create ${validCount} product${validCount === 1 ? "" : "s"}`}
        </Button>
      </div>
    </div>
  );
}
