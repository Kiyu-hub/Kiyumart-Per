import { useEffect, useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ArrowRightLeft, Loader2 } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface MoveableProduct {
  id: string;
  name: string;
  sellerId: string;
  storeId?: string | null;
}

interface DestinationStore {
  id: string;
  name: string;
  primarySellerId?: string | null;
  isActive?: boolean | null;
  isApproved?: boolean | null;
}

interface MoveProductDialogProps {
  product: MoveableProduct | null;
  stores: DestinationStore[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MoveProductDialog({ product, stores, open, onOpenChange }: MoveProductDialogProps) {
  const { toast } = useToast();
  const [destinationStoreId, setDestinationStoreId] = useState("");
  const destinationStores = useMemo(
    () =>
      stores.filter(
        (store) =>
          Boolean(store.id && store.primarySellerId) &&
          store.id !== product?.storeId &&
          store.primarySellerId !== product?.sellerId &&
          store.isActive !== false &&
          store.isApproved !== false,
      ),
    [stores, product?.sellerId, product?.storeId],
  );

  useEffect(() => {
    if (open) setDestinationStoreId("");
  }, [open, product?.id]);

  const moveMutation = useMutation({
    mutationFn: async ({
      productId,
      storeId,
    }: {
      productId: string;
      storeId: string;
      productName: string;
      destinationName: string;
    }) => {
      const response = await apiRequest("POST", `/api/admin/products/${productId}/move`, { storeId });
      return await response.json() as { success: boolean };
    },
    onSuccess: (_result, variables) => {
      toast({
        title: "Product moved",
        description: `${variables.productName} moved to ${variables.destinationName}.`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/seller/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/homepage/featured-products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/homepage/new-arrivals"] });
      onOpenChange(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Couldn't move product",
        description: error.message || "Please try again.",
        variant: "destructive",
      });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Move product to another store</DialogTitle>
          <DialogDescription>
            {product
              ? `Move "${product.name}" to another store. Its details, stock, visibility, variants, and existing orders will remain unchanged.`
              : "Choose a destination store for this product."}
          </DialogDescription>
        </DialogHeader>
        {destinationStores.length > 0 ? (
          <div className="space-y-2">
            <Label htmlFor="move-product-destination">Destination store</Label>
            <select
              id="move-product-destination"
              value={destinationStoreId}
              onChange={(event) => setDestinationStoreId(event.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              data-testid="select-product-destination-store"
            >
              <option value="">Select a store</option>
              {destinationStores.map((store) => (
                <option key={store.id} value={store.id}>{store.name || "Unnamed store"}</option>
              ))}
            </select>
          </div>
        ) : (
          <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
            There are no other active, approved stores available for this product.
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => {
              if (product && destinationStoreId) {
                moveMutation.mutate({
                  productId: product.id,
                  storeId: destinationStoreId,
                  productName: product.name,
                  destinationName: destinationStores.find((store) => store.id === destinationStoreId)?.name || "the selected store",
                });
              }
            }}
            disabled={!product || !destinationStoreId || moveMutation.isPending}
            data-testid="button-confirm-move-product"
          >
            {moveMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowRightLeft className="mr-2 h-4 w-4" />}
            Move product
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
