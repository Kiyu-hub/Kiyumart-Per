import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Loader2, PackageCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

export default function WholesaleQuoteAction({
  productId,
  productName,
  sellerId,
  enabled,
  minimumQuantity,
  variantRequired,
  variantChoiceRequired,
  variantId,
  selectedColor,
  selectedSize,
}: {
  productId: string;
  productName: string;
  sellerId: string;
  enabled?: boolean;
  minimumQuantity?: number;
  variantRequired?: boolean;
  variantChoiceRequired?: boolean;
  variantId?: string | null;
  selectedColor?: string | null;
  selectedSize?: string | null;
}) {
  const [, navigate] = useLocation();
  const { user, isAuthenticated, ensureAuthenticated } = useAuth();
  const { toast } = useToast();
  const minimum = Math.max(2, Number(minimumQuantity) || 10);
  const [open, setOpen] = useState(false);
  const [quantity, setQuantity] = useState(String(minimum));
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setQuantity(String(minimum));
  }, [productId, minimum]);

  if (!enabled || user?.id === sellerId) return null;

  const submit = async () => {
    if ((variantRequired && !variantId) || variantChoiceRequired) {
      toast({ title: "Choose the product colour or size first.", variant: "destructive" });
      return;
    }
    const requestedQuantity = Number(quantity);
    if (!Number.isSafeInteger(requestedQuantity) || requestedQuantity < minimum || requestedQuantity > 10000) {
      toast({ title: `Enter a quantity from ${minimum} to 10,000.`, variant: "destructive" });
      return;
    }
    if (!isAuthenticated) {
      const user = await ensureAuthenticated();
      if (!user) return;
    }
    setSubmitting(true);
    try {
      const response = await apiRequest("POST", "/api/wholesale-quotes", {
        productId,
        quantity: requestedQuantity,
        buyerNote: note,
        variantId,
        selectedColor,
        selectedSize,
      });
      const request = await response.json();
      setOpen(false);
      navigate(`/wholesale-quotes/${request.id}`);
    } catch (error: any) {
      toast({ title: error?.message || "Could not send your quote request.", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-12 w-full rounded-xl border-primary/40 text-primary hover:bg-primary/5"
        data-testid="button-request-wholesale-quote"
      >
        <PackageCheck className="mr-2 h-4 w-4" />
        Request wholesale quote
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Request a wholesale quote</DialogTitle>
            <DialogDescription>
              Ask the seller for a total price for your quantity of {productName}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {(variantRequired && !variantId) || variantChoiceRequired ? (
              <p role="status" className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">
                Close this window and select the product colour and size first.
              </p>
            ) : variantRequired ? (
              <p className="rounded-xl bg-muted p-3 text-sm">
                Option: {[selectedColor, selectedSize].filter(Boolean).join(" / ")}
              </p>
            ) : null}
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold">Quantity (minimum {minimum})</span>
              <Input
                type="number"
                min={minimum}
                max={10000}
                step="1"
                inputMode="numeric"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                data-testid="input-wholesale-quantity"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold">Message to seller <span className="font-normal text-muted-foreground">(optional)</span></span>
              <Textarea
                value={note}
                onChange={(event) => setNote(event.target.value.slice(0, 1000))}
                rows={3}
                maxLength={1000}
                placeholder="Add any details about your order"
                data-testid="input-wholesale-note"
              />
            </label>
            <Button type="button" className="h-12 w-full rounded-full font-bold" disabled={submitting || (variantRequired && !variantId) || !!variantChoiceRequired} onClick={() => void submit()}>
              {submitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Sending request…</> : "Send quote request"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
