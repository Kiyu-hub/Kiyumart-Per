import { useEffect, useState } from "react";
import { displayOrderNumber } from "@/lib/orderNumber";
import { useLocation, useParams } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { fetchSameOriginJson, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, CreditCard, AlertCircle, ChevronLeft } from "lucide-react";
import { PageLoadingState } from "@/components/ui/loading-state";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { loadPaystackInlineScript, PaystackInlineService, resetPaystackGuard } from "@/lib/paystackInline";
import { getPaymentFailureMessage, isInsufficientFundsReason } from "@/lib/paymentFailure";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { useSubpageDark, subpageColors, SUB_F, SUB_TEAL } from "@/components/mobile/MobileSubpage";
import { MomoApproveScreen, MomoNumberScreen, PayMethodSheet, type MomoProvider } from "@/components/mobile/MobilePayScreens";
import PaymentStatusScreen from "@/components/mobile/PaymentStatusScreen";

interface Order {
  id: string;
  orderNumber: string;
  total: string;
  currency: string;
  status: string;
  paymentStatus: string;
  buyerId: string;
}

interface InlinePaymentInitializeResponse {
  reference: string;
  access_code?: string;
  authorization_url?: string;
  momo?: boolean | Record<string, unknown>;
  status?: string;
  inline?: {
    publicKey: string;
    email: string;
    amount: number;
    currency: string;
    reference: string;
    accessCode?: string;
    channels?: string[];
  };
}

type PaymentChoice =
  | { method: "card" }
  | { method: "momo"; provider: MomoProvider; phone: string };

type PaymentInitializationResult =
  | { kind: "momo"; reference: string; phone: string; provider: MomoProvider; status: string }
  | { kind: "verified"; verified: boolean; message: string; orderId?: string; reference: string };

interface PaymentVerificationResult {
  verified: boolean;
  message: string;
  orderId?: string;
  transaction?: {
    id: string;
    orderId: string;
    amount: string;
    status: string;
  };
}

export default function PaymentPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const [, navigate] = useLocation();
  const { isAuthenticated, isLoading: authLoading, ensureAuthenticated } = useAuth();
  const { toast } = useToast();
  const { formatPrice } = useLanguage();
  const { isMobile } = useMobileDevice();
  const isDarkMobile = useSubpageDark();
  const [isInitializing, setIsInitializing] = useState(false);
  const [mobilePayStep, setMobilePayStep] = useState<null | "choose" | "number">("choose");
  const [mobilePaymentState, setMobilePaymentState] = useState<null | "opening" | "confirming">(null);
  const [mobilePaymentFailure, setMobilePaymentFailure] = useState("");
  const [momoError, setMomoError] = useState("");
  const [momoSession, setMomoSession] = useState<{
    reference: string;
    phone: string;
    provider: MomoProvider;
    status: string;
  } | null>(null);
  const [paymentChoice, setPaymentChoice] = useState<PaymentChoice | null>(null);
  const [mobilePaystackOpen, setMobilePaystackOpen] = useState(false);
  const normalizePaymentStatus = (value?: string) => {
    const s = (value || "").toLowerCase().trim();
    if (s === "payment_pending") return "pending";
    if (s === "payment_failed") return "failed";
    if (s === "completed" || s === "paid") return "paid";
    return s || "pending";
  };
  const normalizeOrderStatus = (value?: string) => (value || "").toLowerCase().trim();

  useEffect(() => {
    if (!isAuthenticated && !authLoading) {
      navigate("/auth");
    }
  }, [isAuthenticated, authLoading, navigate]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void loadPaystackInlineScript().catch(() => {
      // Let the on-demand initialize flow surface errors if preload fails.
    });
  }, [isAuthenticated]);

  const { data: order, isLoading: orderLoading, error } = useQuery<Order>({
    queryKey: ["/api/orders", orderId],
    queryFn: async () => {
      try {
        return await fetchSameOriginJson<Order>(`/api/orders/${orderId}`, {
          cache: "no-store",
        });
      } catch (error: any) {
        const message = String(error?.message || "");
        if (message.startsWith("404:")) throw new Error("Order not found");
        if (message.startsWith("403:")) throw new Error("You don't have permission to access this order");
        throw new Error(message.replace(/^\d+:\s*/, "") || "Failed to load order");
      }
    },
    enabled: !!orderId && isAuthenticated,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    staleTime: 0,
  });

  const initializePaymentMutation = useMutation<PaymentInitializationResult, Error, PaymentChoice | undefined>({
    mutationFn: async (choice) => {
      const authenticated = await ensureAuthenticated();
      if (!authenticated) {
        throw new Error("Your session has expired. Please log in again to continue.");
      }

      const data = await fetchSameOriginJson<InlinePaymentInitializeResponse>("/api/payments/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          forceRetry: true,
          inline: true,
          ...(choice?.method === "momo"
            ? { momo: { provider: choice.provider, phone: choice.phone } }
            : choice?.method === "card"
              ? { channel: "card" }
              : {}),
        }),
      }, { timeoutMs: choice?.method === "momo" ? 70_000 : 30_000 });

      if (choice?.method === "momo") {
        if (!data.momo || !data.reference) {
          throw new Error("Mobile Money payment could not be started. Please check the number and try again.");
        }
        return {
          kind: "momo",
          reference: data.reference,
          phone: choice.phone,
          provider: choice.provider,
          status: data.status || "pay_offline",
        };
      }

      const inline = data.inline;
      if (!inline?.publicKey || !inline.reference || !inline.amount) {
        throw new Error("Payment system returned invalid data. Please try again.");
      }

      resetPaystackGuard();
      let reference: string;
      try {
        reference = await PaystackInlineService.pay({
          publicKey: inline.publicKey,
          email: inline.email,
          amount: inline.amount,
          currency: inline.currency || "GHS",
          reference: inline.reference,
          accessCode: inline.accessCode,
          channels: inline.channels,
          onStart: () => {
            if (isMobile) setMobilePaymentState("opening");
          },
          onOpen: () => {
            if (isMobile) {
              setMobilePaymentState(null);
              setMobilePaystackOpen(true);
            }
          },
        });
        if (isMobile) {
          setMobilePaystackOpen(false);
          setMobilePaymentState("confirming");
        }
      } catch (inlineError: any) {
        const inlineMessage = String(inlineError?.message || "");
        const canFallbackToHostedCheckout =
          /could not load paystack payment tools|paystack payment tools took too long to load/i.test(
            inlineMessage,
          ) && data.authorization_url;
        if (canFallbackToHostedCheckout) {
          window.location.assign(data.authorization_url!);
          return { kind: "verified", verified: false, message: "Redirecting to secure payment...", orderId, reference: inline.reference };
        }
        throw inlineError;
      }

      try {
        const verification = await fetchSameOriginJson<PaymentVerificationResult>(
          `/api/payments/verify/${encodeURIComponent(reference)}`,
          { cache: "no-store" },
          { timeoutMs: 30_000 },
        );
        const resolvedOrderId = verification.orderId || verification.transaction?.orderId;
        if (!verification.verified || !resolvedOrderId) {
          throw new Error(verification.message || "Payment could not be confirmed.");
        }
        return { kind: "verified", ...verification, orderId: resolvedOrderId, reference };
      } catch (verifyError: any) {
        const verifyMessage = String(verifyError?.message || "");
        if (!verifyMessage.startsWith("401:")) {
          throw verifyError;
        }

        const verification = await fetchSameOriginJson<PaymentVerificationResult>(
          `/api/payments/verify-public/${encodeURIComponent(reference)}`,
          { cache: "no-store" },
          { timeoutMs: 30_000 },
        );
        const resolvedOrderId = verification.orderId || verification.transaction?.orderId;
        if (!verification.verified || !resolvedOrderId) {
          throw new Error(verification.message || "Payment could not be confirmed.");
        }
        return { kind: "verified", ...verification, orderId: resolvedOrderId, reference };
      }
    },
    onSuccess: (data) => {
      setIsInitializing(false);
      if (data.kind === "momo") {
        setMobilePaystackOpen(false);
        setMobilePaymentState(null);
        setMomoSession(data);
        return;
      }
      setMobilePaystackOpen(false);
      setMobilePaymentState(null);
      if (data.verified && data.orderId) {
        queryClient.setQueryData(["/api/cart"], []);
        void queryClient.invalidateQueries({ queryKey: ["/api/cart"] });
        void queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
        void queryClient.invalidateQueries({ queryKey: ["/api/orders", data.orderId] });
        navigate(`/payment/success?orderId=${encodeURIComponent(data.orderId)}&reference=${encodeURIComponent(data.reference)}`);
      }
    },
    onError: (error: any, choice) => {
      const rawMessage = String(error?.message || "");
      const wasCancelled = /cancelled/i.test(rawMessage);
      const normalizedMessage = rawMessage.replace(/^\d+:\s*/, "").trim();
      const isPaystackLoadIssue =
        /could not load paystack payment tools|paystack payment tools took too long to load/i.test(
          normalizedMessage,
        );
      const errorMessage = rawMessage.startsWith("401:")
        ? "Your session expired while preparing payment. Please log in again and try once more."
        : wasCancelled
          ? "Payment was cancelled. You can try again whenever you are ready."
          : isPaystackLoadIssue
            ? "Secure payment is taking longer than expected to open. Please try again in a moment."
            : isInsufficientFundsReason(normalizedMessage)
              ? getPaymentFailureMessage(normalizedMessage)
              : normalizedMessage || "Failed to initialize payment. Please check your connection and try again.";
      setMobilePaystackOpen(false);
      setMobilePaymentState(null);
      if (isMobile) {
        if (choice?.method === "momo" && !rawMessage.startsWith("401:")) {
            setMomoError(isInsufficientFundsReason(normalizedMessage)
              ? getPaymentFailureMessage(normalizedMessage)
              : normalizedMessage || "We couldn't send the payment request. Check the number and try again.");
            setMobilePayStep("number");
        } else {
            setMobilePaymentFailure(errorMessage);
        }
        setIsInitializing(false);
        return;
      }
      toast({
        title: wasCancelled ? "Payment Cancelled" : isInsufficientFundsReason(normalizedMessage) ? "Insufficient funds" : "Payment Initialization Failed",
        description: errorMessage,
        variant: wasCancelled ? "default" : "destructive",
      });
      setIsInitializing(false);
    },
  });

  const handlePayNow = (choice?: PaymentChoice) => {
    setIsInitializing(true);
    if (isMobile) {
      setMobilePaymentFailure("");
      setMomoError("");
      setMobilePayStep(null);
      setMobilePaymentState("opening");
      setMobilePaystackOpen(false);
      if (choice) setPaymentChoice(choice);
    }
    initializePaymentMutation.mutate(choice);
  };

  if (authLoading || orderLoading) {
    return isMobile
      ? <PaymentStatusScreen state="opening" isDark={isDarkMobile} />
      : <PageLoadingState title="Loading payment page" description="Checking the order and preparing secure payment details." />;
  }

  if (error || !order) {
    const errorMessage = error 
      ? (error as Error).message 
      : "We couldn't find the order you're trying to pay for";

    if (isMobile) {
      const c = subpageColors(isDarkMobile);
      return (
        <div data-fullscreen="" style={{ minHeight: "100dvh", background: c.bg, color: c.ink, fontFamily: SUB_F }}>
          <header style={{ display: "flex", alignItems: "center", height: 56, padding: "env(safe-area-inset-top, 0px) 8px 0" }}>
            <button type="button" aria-label="Back to orders" onClick={() => navigate("/orders")} style={{ width: 44, height: 44, border: 0, background: "transparent", display: "grid", placeItems: "center" }}>
              <ChevronLeft size={24} color={c.ink} />
            </button>
            <strong style={{ flex: 1, textAlign: "center" }}>Payment</strong>
            <span style={{ width: 44 }} />
          </header>
          <div style={{ padding: "32px 24px", textAlign: "center" }}>
            <div style={{ fontSize: 18, fontWeight: 700 }}>Unable to load this order</div>
            <div style={{ marginTop: 8, color: c.soft, fontSize: 14 }}>{errorMessage}</div>
          </div>
        </div>
      );
    }
    
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" />
              <CardTitle>Unable to Load Order</CardTitle>
            </div>
            <CardDescription>{errorMessage}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => navigate("/")} className="w-full" data-testid="button-home">
              Return to Home
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const paymentStatus = normalizePaymentStatus(order.paymentStatus);
  const orderStatus = normalizeOrderStatus(order.status);

  if (paymentStatus === "paid") {
    if (isMobile) {
      const c = subpageColors(isDarkMobile);
      return (
        <div data-fullscreen="" style={{ minHeight: "100dvh", background: c.bg, color: c.ink, fontFamily: SUB_F }}>
          <header style={{ display: "flex", alignItems: "center", height: 56, padding: "env(safe-area-inset-top, 0px) 8px 0" }}>
            <button type="button" aria-label="Back to orders" onClick={() => navigate("/orders")} style={{ width: 44, height: 44, border: 0, background: "transparent", display: "grid", placeItems: "center" }}>
              <ChevronLeft size={24} color={c.ink} />
            </button>
            <strong style={{ flex: 1, textAlign: "center" }}>Payment</strong>
            <span style={{ width: 44 }} />
          </header>
          <main style={{ padding: "36px 24px", textAlign: "center" }}>
            <div style={{ fontSize: 20, fontWeight: 700 }}>Payment already completed</div>
            <div style={{ marginTop: 8, color: c.soft, fontSize: 14 }}>Order #{displayOrderNumber(order)} has already been paid.</div>
            <button type="button" onClick={() => navigate(`/track/${encodeURIComponent(order.id)}`)} style={{ width: "100%", height: 50, marginTop: 24, border: 0, borderRadius: 25, background: SUB_TEAL, color: "#fff", fontSize: 15, fontWeight: 700, fontFamily: SUB_F }}>
              Track order
            </button>
          </main>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle>Payment Already Completed</CardTitle>
            <CardDescription>
              Order #{displayOrderNumber(order)} has already been paid
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button onClick={() => navigate(`/track/${encodeURIComponent(order.id)}`)} className="w-full" data-testid="button-track">
              Track Order
            </Button>
            <Button onClick={() => navigate("/")} variant="outline" className="w-full" data-testid="button-home">
              Continue Shopping
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isMobile) {
    const c = subpageColors(isDarkMobile);
    const amount = Number.parseFloat(order.total);
    const amountLabel = formatPrice(Number.isFinite(amount) ? amount : 0);

    if (momoSession) {
      return (
        <MomoApproveScreen
          isDark={isDarkMobile}
          reference={momoSession.reference}
          phone={momoSession.phone}
          provider={momoSession.provider}
          initialStatus={momoSession.status}
          amountLabel={amountLabel}
          onPaid={(resolvedOrderId) => {
            setMomoSession(null);
            queryClient.setQueryData(["/api/cart"], []);
            void queryClient.invalidateQueries({ queryKey: ["/api/cart"] });
            void queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
            void queryClient.invalidateQueries({ queryKey: ["/api/orders", resolvedOrderId] });
            navigate(`/payment/success?orderId=${encodeURIComponent(resolvedOrderId)}&reference=${encodeURIComponent(momoSession.reference)}`);
          }}
          onFailed={(reason) => {
            setMomoSession(null);
            setMobilePaymentFailure(getPaymentFailureMessage(reason || ""));
            void queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
          }}
          onChangeNumber={() => {
            setMomoSession(null);
            setMobilePaymentState(null);
            setMobilePayStep("number");
          }}
        />
      );
    }

    if (mobilePaymentFailure) {
      return (
        <PaymentStatusScreen
          state="failed"
          isDark={isDarkMobile}
          amountLabel={amountLabel}
          failureMessage={mobilePaymentFailure}
          onRetry={() => {
            setMobilePaymentFailure("");
            setMobilePaystackOpen(false);
            setPaymentChoice(null);
            setMobilePayStep("choose");
          }}
          onClose={() => navigate("/orders")}
        />
      );
    }

    if (mobilePaymentState) {
      return (
        <PaymentStatusScreen
          state={mobilePaymentState}
          isDark={isDarkMobile}
          amountLabel={mobilePaymentState === "confirming" ? amountLabel : undefined}
          methodLabel={mobilePaymentState === "confirming" ? (paymentChoice?.method === "momo" ? "Mobile Money" : "Card") : undefined}
        />
      );
    }

    return (
      <div data-fullscreen="" data-testid="mobile-resume-payment" style={{ minHeight: "100dvh", background: c.bg, color: c.ink, fontFamily: SUB_F, paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
        <header style={{ display: "flex", alignItems: "center", height: 56, padding: "env(safe-area-inset-top, 0px) 8px 0" }}>
          <button type="button" aria-label="Back to orders" onClick={() => navigate("/orders")} style={{ width: 44, height: 44, border: 0, background: "transparent", display: "grid", placeItems: "center" }}>
            <ChevronLeft size={24} color={c.ink} />
          </button>
          <strong style={{ flex: 1, textAlign: "center", fontSize: 17 }}>Continue payment</strong>
          <span style={{ width: 44 }} />
        </header>
        <main style={{ padding: "28px 24px" }}>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Complete your payment</h1>
          <p style={{ margin: "8px 0 0", color: c.soft, fontSize: 14, lineHeight: 1.5 }}>
            {paymentStatus === "failed" ? "Your last payment didn't go through. Choose a method to try again." : "Choose how you'd like to pay for this order."}
          </p>
          <div style={{ marginTop: 24, padding: "16px 0", borderTop: `1px solid ${c.line}`, borderBottom: `1px solid ${c.line}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14 }}>
              <span style={{ color: c.soft }}>Order number</span>
              <span style={{ fontWeight: 600 }}>#{displayOrderNumber(order)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 12, fontSize: 16 }}>
              <span style={{ color: c.soft }}>Amount due</span>
              <span style={{ fontWeight: 800 }}>{amountLabel}</span>
            </div>
          </div>
          {mobilePaystackOpen && (
            <p role="status" style={{ marginTop: 18, color: c.soft, fontSize: 13, lineHeight: 1.5 }}>
              Complete the secure payment in the Paystack window.
            </p>
          )}
        </main>
        {mobilePayStep === "choose" && (
          <PayMethodSheet
            isDark={isDarkMobile}
            amountLabel={amountLabel}
            onClose={() => navigate("/orders")}
            onMobileMoney={() => {
              setMomoError("");
              setPaymentChoice(null);
              setMobilePayStep("number");
            }}
            onCard={() => handlePayNow({ method: "card" })}
          />
        )}
        {mobilePayStep === "number" && (
          <MomoNumberScreen
            isDark={isDarkMobile}
            amountLabel={amountLabel}
            initialNumber={paymentChoice?.method === "momo" ? paymentChoice.phone : ""}
            initialNetwork={paymentChoice?.method === "momo" ? paymentChoice.provider : ""}
            busy={isInitializing}
            error={momoError}
            onBack={() => setMobilePayStep("choose")}
            onPay={(provider, phone) => handlePayNow({ method: "momo", provider, phone })}
          />
        )}
      </div>
    );
  }

  if (paymentStatus === "processing" && orderStatus !== "pending") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle>Payment Not Completed</CardTitle>
            <CardDescription>
              Order #{displayOrderNumber(order)} has an unfinished payment attempt. Continue payment to complete checkout.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button onClick={() => handlePayNow()} className="w-full" data-testid="button-pay-now-processing" disabled={isInitializing}>
              {isInitializing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Opening secure payment...
                </>
              ) : (
                <>
                  <CreditCard className="mr-2 h-4 w-4" />
                  Continue Payment
                </>
              )}
            </Button>
            <Button onClick={() => navigate("/")} variant="outline" className="w-full" data-testid="button-home">
              Continue Shopping
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="max-w-md w-full">
        <CardHeader>
          <div className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-primary" />
            <CardTitle>Complete Your Payment</CardTitle>
          </div>
          <CardDescription>
            You're about to pay for order #{displayOrderNumber(order)}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="bg-muted p-4 rounded-lg space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Order Number</span>
              <span className="font-medium" data-testid="text-order-number">#{displayOrderNumber(order)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Amount</span>
              <span className="font-medium" data-testid="text-payment-amount">
                {formatPrice(parseFloat(order.total))}
              </span>
            </div>
          </div>

          <div className="space-y-3">
            <Button
              className="w-full"
              size="lg"
              onClick={() => handlePayNow()}
              disabled={isInitializing}
              data-testid="button-pay-now"
            >
              {isInitializing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Opening secure payment...
                </>
              ) : (
                <>
                  <CreditCard className="mr-2 h-4 w-4" />
                  Pay Securely
                </>
              )}
            </Button>

            <Button
              variant="outline"
              className="w-full"
              onClick={() => navigate("/")}
              disabled={isInitializing}
              data-testid="button-cancel-payment"
            >
              Cancel
            </Button>
          </div>

          <p className="text-xs text-center text-muted-foreground">
            Secure payment powered by Paystack. Your payment opens in-app without leaving checkout.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
