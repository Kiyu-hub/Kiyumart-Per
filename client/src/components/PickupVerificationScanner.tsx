import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Camera, CameraOff, CheckCircle2, Loader2, QrCode, RotateCcw, XCircle } from "lucide-react";

/*
 * Verifies a buyer collecting a pickup order: scan the buyer's QR code or type
 * their 6-digit pickup code. Used by pickup agents and, for "Pick up at the
 * shop" orders, by the seller. Works on phones (rear camera, large targets)
 * and in light or dark theme.
 */

interface PickupVerificationScannerProps {
  orderId: string;
  orderNumber: string;
  onSuccess?: () => void;
  title?: string;
  description?: string;
}

function cleanError(error: any) {
  const raw = String(error?.message || "We couldn't verify this pickup.").replace(/^\d{3}:\s*/, "");
  try {
    const parsed = JSON.parse(raw);
    return parsed.userMessage || parsed.error || raw;
  } catch {
    return raw;
  }
}

export default function PickupVerificationScanner({
  orderId,
  orderNumber,
  onSuccess,
  title = "Verify pickup",
  description = "Scan the buyer's QR code on their Track order page, or type their 6-digit pickup code.",
}: PickupVerificationScannerProps) {
  const { toast } = useToast();
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scanningRef = useRef(false);
  const scannerId = `pickup-qr-reader-${orderId}`;
  const [isScanning, setIsScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [result, setResult] = useState<"success" | "error" | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [pickupOtp, setPickupOtp] = useState("");

  const verify = useMutation({
    mutationFn: async (payload: { qrCode?: string; otp?: string }) =>
      apiRequest("POST", `/api/orders/${orderId}/verify-customer-pickup`, payload),
    onSuccess: () => {
      setResult("success");
      toast({ title: "Pickup verified", description: `Order #${orderNumber} is now completed.` });
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders", orderId] });
      onSuccess?.();
    },
    onError: (error: any) => {
      setResult("error");
      setErrorMessage(cleanError(error));
    },
  });

  const stopScanner = async () => {
    try {
      if (scannerRef.current && scanningRef.current) await scannerRef.current.stop();
    } catch {
      // camera already stopped
    } finally {
      scanningRef.current = false;
      setIsScanning(false);
    }
  };

  const startScanner = async () => {
    setStarting(true);
    setResult(null);
    setErrorMessage("");
    try {
      if (!scannerRef.current) scannerRef.current = new Html5Qrcode(scannerId);
      await scannerRef.current.start(
        { facingMode: "environment" },
        {
          fps: 10,
          // Square scan box sized to the screen, so it fits small phones.
          qrbox: (w: number, h: number) => {
            const size = Math.max(160, Math.floor(Math.min(w, h) * 0.72));
            return { width: size, height: size };
          },
          aspectRatio: 1,
        },
        async (decodedText) => {
          await stopScanner();
          verify.mutate({ qrCode: decodedText.trim() });
        },
        () => {
          // keep scanning
        },
      );
      scanningRef.current = true;
      setIsScanning(true);
    } catch {
      toast({
        title: "Camera unavailable",
        description: "Allow camera access, or type the buyer's 6-digit pickup code instead.",
        variant: "destructive",
      });
    } finally {
      setStarting(false);
    }
  };

  const verifyWithCode = () => {
    const otp = pickupOtp.replace(/\D/g, "");
    if (otp.length !== 6) {
      setResult("error");
      setErrorMessage("Enter the buyer's 6-digit pickup code.");
      return;
    }
    verify.mutate({ otp });
  };

  const reset = () => {
    setResult(null);
    setErrorMessage("");
    setPickupOtp("");
  };

  useEffect(() => {
    return () => {
      if (scannerRef.current && scanningRef.current) scannerRef.current.stop().catch(() => {});
    };
  }, []);

  return (
    <div className="space-y-4" data-testid="pickup-verification">
      <div className="flex items-start gap-3">
        <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <div>
          <p className="text-base font-semibold">{title}</p>
          <p className="text-sm text-muted-foreground">{description}</p>
          <p className="mt-1 text-xs text-muted-foreground">Order #{orderNumber}</p>
        </div>
      </div>

      <div
        id={scannerId}
        className="mx-auto w-full max-w-sm overflow-hidden rounded-2xl bg-black"
        style={{ display: isScanning ? "block" : "none", aspectRatio: "1 / 1" }}
      />

      {result === "success" && (
        <div className="rounded-2xl border border-green-600/30 bg-green-600/10 p-5 text-center">
          <CheckCircle2 className="mx-auto mb-2 h-12 w-12 text-green-600" aria-hidden="true" />
          <p className="text-lg font-semibold">Pickup verified</p>
          <p className="mt-1 text-sm text-muted-foreground">Order #{orderNumber} is completed. Thank the buyer for shopping on KiyuMart.</p>
        </div>
      )}

      {result === "error" && (
        <div className="rounded-2xl border border-red-600/30 bg-red-600/10 p-5 text-center">
          <XCircle className="mx-auto mb-2 h-12 w-12 text-red-600" aria-hidden="true" />
          <p className="text-lg font-semibold">Not verified</p>
          <p className="mt-1 text-sm text-muted-foreground">{errorMessage}</p>
          <Button variant="outline" onClick={reset} className="mt-4 h-11 gap-2">
            <RotateCcw className="h-4 w-4" /> Try again
          </Button>
        </div>
      )}

      {!result && (
        <div className="space-y-3">
          {!isScanning ? (
            <Button onClick={startScanner} disabled={starting || verify.isPending} className="h-12 w-full gap-2 text-base" data-testid="button-start-scan">
              {starting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
              Scan buyer's QR code
            </Button>
          ) : (
            <Button variant="outline" onClick={stopScanner} className="h-12 w-full gap-2 text-base">
              <CameraOff className="h-5 w-5" /> Stop camera
            </Button>
          )}

          {!isScanning && (
            <>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" /> or type the code <span className="h-px flex-1 bg-border" />
              </div>
              <div className="flex gap-2">
                <Input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={pickupOtp}
                  onChange={(e) => setPickupOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="6-digit pickup code"
                  aria-label="Buyer's 6-digit pickup code"
                  className="h-12 text-center text-lg tracking-[0.4em]"
                  data-testid="input-pickup-code"
                />
                <Button variant="outline" onClick={verifyWithCode} disabled={verify.isPending} className="h-12 shrink-0 px-5" data-testid="button-verify-code">
                  Verify
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {verify.isPending && (
        <div className="flex items-center justify-center gap-2 py-1 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Verifying…
        </div>
      )}
    </div>
  );
}
