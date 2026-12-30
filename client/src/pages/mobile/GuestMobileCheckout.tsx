import { useEffect, useState } from "react";
import MobileCheckout, { type CheckoutShopGroup } from "@/pages/mobile/MobileCheckout";
import { MomoApproveScreen, MomoNumberScreen, PayMethodSheet, type MomoProvider } from "@/components/mobile/MobilePayScreens";
import PaymentStatusScreen from "@/components/mobile/PaymentStatusScreen";
import { getPaymentFailureMessage } from "@/lib/paymentFailure";
import { PaystackInlineService, resetPaystackGuard } from "@/lib/paystackInline";
import { fetchSameOriginJson } from "@/lib/queryClient";
import type { SavedMobileDelivery } from "@/lib/deliveryLocation";

export interface GuestPaymentPrepared {
  orderId: string;
  orderNumber: string;
  subtotal: number;
  processingFee: number;
  finalTotal: number;
  paystackConfig: {
    key?: string;
    publicKey?: string;
    email: string;
    amount: number;
    currency?: string;
    ref?: string;
    reference?: string;
    accessCode?: string;
    access_code?: string;
    authorization_url?: string;
  };
}

export interface GuestMomoSession {
  orderId: string;
  orderNumber: string;
  subtotal: number;
  processingFee: number;
  finalTotal: number;
  reference: string;
  phone: string;
  provider: MomoProvider;
  status: string;
  guestPaymentAccess: { orderId: string; token: string };
}

interface Props {
  isDark: boolean;
  details: SavedMobileDelivery | null;
  externalMode: boolean;
  groups: CheckoutShopGroup[];
  itemCount: number;
  subtotal: number;
  processingFee: number;
  total: number;
  processingPercent: number;
  formatPrice: (value: number) => string;
  onBack: () => void;
  onEditDetails: () => void;
  prepareCardPayment: () => Promise<GuestPaymentPrepared>;
  startMomoPayment: (provider: MomoProvider, phone: string) => Promise<GuestMomoSession>;
  onComplete: (payment: { orderId: string; orderNumber: string; total: number; reference: string }) => void;
}

export default function GuestMobileCheckout({
  isDark,
  details,
  externalMode,
  groups,
  itemCount,
  subtotal,
  processingFee,
  total,
  processingPercent,
  formatPrice,
  onBack,
  onEditDetails,
  prepareCardPayment,
  startMomoPayment,
  onComplete,
}: Props) {
  const [amounts, setAmounts] = useState({ subtotal, processingFee, total });
  const [prepared, setPrepared] = useState<GuestPaymentPrepared | null>(null);
  const [momoSession, setMomoSession] = useState<GuestMomoSession | null>(null);
  const [payStep, setPayStep] = useState<null | "choose" | "number">(null);
  const [paymentState, setPaymentState] = useState<null | "opening" | "confirming">(null);
  const [failure, setFailure] = useState("");
  const [showFailure, setShowFailure] = useState(false);
  const [momoError, setMomoError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setAmounts({ subtotal, processingFee, total });
  }, [subtotal, processingFee, total]);

  const amountLabel = formatPrice(amounts.total);

  const openPaymentMethods = async () => {
    setBusy(true);
    setFailure("");
    try {
      const next = await prepareCardPayment();
      if (!next.orderId || !next.orderNumber || !next.paystackConfig) {
        throw new Error("Checkout returned incomplete payment details. Please try again.");
      }
      setPrepared(next);
      setAmounts({ subtotal: next.subtotal, processingFee: next.processingFee, total: next.finalTotal });
      setPayStep("choose");
    } catch (error: any) {
      setFailure(error?.message || "We couldn't prepare your checkout. Please try again.");
      setShowFailure(true);
    } finally {
      setBusy(false);
    }
  };

  const verifyCardPayment = async (reference: string, orderId: string) => {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const result = await fetchSameOriginJson<{ verified?: boolean; orderId?: string }>(
        `/api/payments/verify-public/${encodeURIComponent(reference)}`,
        { cache: "no-store" },
        { timeoutMs: 30_000 },
      );
      if (result.verified && String(result.orderId || "") === orderId) return;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    throw new Error("We're still checking this payment. Please contact support before trying again.");
  };

  const payByCard = async () => {
    setPayStep(null);
    setPaymentState("opening");
    setFailure("");
    try {
      const payment = prepared || await prepareCardPayment();
      setPrepared(payment);
      setAmounts({ subtotal: payment.subtotal, processingFee: payment.processingFee, total: payment.finalTotal });
      const cfg = payment.paystackConfig;
      const reference = String(cfg.reference || cfg.ref || "");
      const publicKey = String(cfg.key || cfg.publicKey || "");
      if (!reference || !publicKey || !cfg.email || !cfg.amount) {
        throw new Error("Payment system returned incomplete details. Please try again.");
      }

      resetPaystackGuard();
      const completedReference = await PaystackInlineService.pay({
        publicKey,
        email: cfg.email,
        amount: cfg.amount,
        currency: cfg.currency || "GHS",
        reference,
        accessCode: cfg.accessCode || cfg.access_code,
        onStart: () => setPaymentState("opening"),
        onOpen: () => setPaymentState(null),
      });

      setPaymentState("confirming");
      await verifyCardPayment(completedReference, payment.orderId);
      setPaymentState(null);
      onComplete({
        orderId: payment.orderId,
        orderNumber: payment.orderNumber,
        total: payment.finalTotal,
        reference: completedReference,
      });
    } catch (error: any) {
      setPaymentState(null);
      const message = String(error?.message || "Payment was not completed.");
      const cfg = prepared?.paystackConfig;
      if (cfg?.authorization_url && message.toLowerCase().includes("could not load paystack payment tools")) {
        window.location.assign(cfg.authorization_url);
        return;
      }
      setFailure(message);
      setShowFailure(true);
    }
  };

  const submitMomo = async (provider: MomoProvider, phone: string) => {
    setBusy(true);
    setMomoError("");
    setPrepared(null);
    try {
      const session = await startMomoPayment(provider, phone);
      if (!session.reference || !session.guestPaymentAccess?.token || !session.guestPaymentAccess?.orderId || !session.orderId) {
        throw new Error("Mobile Money request returned incomplete details. Please try again.");
      }
      setMomoSession(session);
      setAmounts({ subtotal: session.subtotal, processingFee: session.processingFee, total: session.finalTotal });
      setPayStep(null);
    } catch (error: any) {
      setMomoError(error?.message || "We couldn't start the Mobile Money request. Check the number and try again.");
    } finally {
      setBusy(false);
    }
  };

  const retryPayment = () => {
    setShowFailure(false);
    setFailure("");
    setPrepared(null);
    setMomoSession(null);
    setPayStep("choose");
  };

  const completeMomoPayment = (orderId: string) => {
    if (!momoSession || orderId !== momoSession.orderId) {
      setMomoSession(null);
      setFailure("We couldn't match the payment to this order. Please contact support before trying again.");
      setShowFailure(true);
      return;
    }
    onComplete({
      orderId,
      orderNumber: momoSession.orderNumber,
      total: momoSession.finalTotal,
      reference: momoSession.reference,
    });
  };

  return (
    <>
      {paymentState === "opening" && <PaymentStatusScreen state="opening" isDark={isDark} />}
      {paymentState === "confirming" && (
        <PaymentStatusScreen state="confirming" isDark={isDark} amountLabel={amountLabel} methodLabel="Card" />
      )}
      {!paymentState && showFailure && (
        <PaymentStatusScreen
          state="failed"
          isDark={isDark}
          amountLabel={amountLabel}
          failureMessage={getPaymentFailureMessage(failure)}
          onRetry={retryPayment}
          onClose={() => setShowFailure(false)}
        />
      )}
      {!paymentState && !showFailure && payStep === "choose" && (
        <PayMethodSheet
          isDark={isDark}
          amountLabel={amountLabel}
          onClose={() => setPayStep(null)}
          onMobileMoney={() => { setMomoError(""); setPayStep("number"); }}
          onCard={() => void payByCard()}
        />
      )}
      {!paymentState && !showFailure && payStep === "number" && !momoSession && (
        <MomoNumberScreen
          isDark={isDark}
          amountLabel={amountLabel}
          initialNumber={details?.phone || ""}
          busy={busy}
          error={momoError}
          onBack={() => setPayStep("choose")}
          onPay={(provider, phone) => void submitMomo(provider, phone)}
        />
      )}
      {!paymentState && !showFailure && momoSession && (
        <MomoApproveScreen
          isDark={isDark}
          reference={momoSession.reference}
          phone={momoSession.phone}
          initialStatus={momoSession.status}
          provider={momoSession.provider}
          amountLabel={amountLabel}
          guestPaymentAccess={momoSession.guestPaymentAccess}
          onPaid={completeMomoPayment}
          onFailed={(reason) => {
            setMomoSession(null);
            setFailure(reason || "");
            setShowFailure(true);
          }}
          onChangeNumber={() => { setMomoSession(null); setPayStep("number"); }}
        />
      )}
      <MobileCheckout
        isDark={isDark}
        details={details}
        externalMode={externalMode}
        pickupStations={[]}
        onChooseDelivery={() => undefined}
        groups={groups}
        itemCount={itemCount}
        subtotal={amounts.subtotal}
        couponTotal={0}
        deliveryFee={0}
        processingPercent={processingPercent}
        processingFee={amounts.processingFee}
        total={amounts.total}
        busy={busy}
        busyLabel={momoError ? "Starting Mobile Money…" : "Preparing payment…"}
        formatPrice={formatPrice}
        onBack={onBack}
        onEditDetails={onEditDetails}
        onPay={() => void openPaymentMethods()}
      />
    </>
  );
}
