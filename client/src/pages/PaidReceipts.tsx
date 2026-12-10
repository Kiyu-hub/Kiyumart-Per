import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ChevronRight, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import ThemeToggle from "@/components/ThemeToggle";
import { SubpageShell, subpageColors, useSubpageDark } from "@/components/mobile/MobileSubpage";
import { useLanguage } from "@/contexts/LanguageContext";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { useAuth } from "@/lib/auth";
import { displayOrderNumber } from "@/lib/orderNumber";

interface ReceiptOrder {
  id: string;
  orderNumber?: string | null;
  paymentStatus?: string | null;
  createdAt?: string | null;
  totalAmount?: string | number | null;
}

const isPaid = (order: ReceiptOrder) =>
  ["paid", "completed", "success", "successful"].includes(
    String(order.paymentStatus || "").toLowerCase(),
  );

function receiptDate(value?: string | null) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleDateString("en-GH", { year: "numeric", month: "short", day: "numeric" });
}

export default function PaidReceipts() {
  const [, navigate] = useLocation();
  const { user, isLoading: authLoading } = useAuth();
  const { formatPrice } = useLanguage();
  const { isMobile } = useMobileDevice();
  const isDark = useSubpageDark();
  const colors = subpageColors(isDark);

  const { data: orders = [], isLoading, isError, error, refetch } = useQuery<ReceiptOrder[]>({
    queryKey: ["/api/orders", "buyer-orders"],
    queryFn: async () => {
      const response = await fetch("/api/orders?context=buyer", { credentials: "include" });
      if (!response.ok) throw new Error("Failed to load paid receipts");
      return response.json();
    },
    enabled: user?.role === "buyer",
  });

  const receipts = useMemo(
    () =>
      orders
        .filter(isPaid)
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()),
    [orders],
  );
  const loading = authLoading || (user?.role === "buyer" && isLoading);

  const openReceipt = (orderId: string) =>
    navigate(`/orders/${encodeURIComponent(orderId)}/receipt`);

  const errorContent = (
    <div className="py-12 text-center">
      <p className="font-semibold">Couldn't load receipts</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
      <Button variant="outline" className="mt-4" onClick={() => void refetch()}>
        Try again
      </Button>
    </div>
  );

  const signInContent = (
    <div className="py-12 text-center">
      <p className="font-semibold">Sign in to view your receipts</p>
      <Button className="mt-4" onClick={() => navigate("/auth")}>
        Sign in
      </Button>
    </div>
  );

  const emptyContent = (
    <div className="py-12 text-center">
      <FileText className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden="true" />
      <p className="mt-3 font-semibold">No paid receipts yet</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Receipts for successful payments will appear here.
      </p>
    </div>
  );

  if (isMobile) {
    return (
      <SubpageShell title="Receipts" isDark={isDark} testId="paid-receipts">
        <main className="px-5 pt-4">
          {loading ? (
            <p className="py-12 text-center text-sm" style={{ color: colors.soft }}>Loading receipts...</p>
          ) : !user ? (
            signInContent
          ) : user.role !== "buyer" ? (
            <p className="py-12 text-center text-sm" style={{ color: colors.soft }}>Receipts are available to buyers.</p>
          ) : isError ? (
            errorContent
          ) : receipts.length === 0 ? (
            emptyContent
          ) : (
            <div>
              {receipts.map((order, index) => {
                const amount = Number(order.totalAmount);
                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => openReceipt(order.id)}
                    data-testid={`button-paid-receipt-${order.id}`}
                    className="flex w-full items-center gap-3 border-0 bg-transparent py-4 text-left"
                    style={{
                      color: colors.ink,
                      borderBottom: index === receipts.length - 1 ? "none" : `1px solid ${colors.line}`,
                    }}
                  >
                    <FileText size={21} strokeWidth={1.8} color={colors.link} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        Order #{displayOrderNumber(order)}
                      </span>
                      <span className="mt-1 block text-xs" style={{ color: colors.soft }}>
                        Paid · {receiptDate(order.createdAt)}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      {Number.isFinite(amount) && (
                        <span className="block text-sm font-semibold">{formatPrice(amount)}</span>
                      )}
                      <span className="mt-1 block text-xs font-semibold" style={{ color: colors.link }}>
                        Open receipt
                      </span>
                    </span>
                    <ChevronRight size={17} color={colors.chev} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          )}
        </main>
      </SubpageShell>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <div className="flex items-center justify-end border-b bg-background p-2">
        <ThemeToggle />
      </div>
      <Header />
      <main className="flex-1">
        <div className="mx-auto max-w-4xl px-4 py-8">
          <Card>
            <CardHeader>
              <CardTitle>Receipts</CardTitle>
              <CardDescription>Download or view receipts for your successful payments.</CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <p className="py-12 text-center text-sm text-muted-foreground">Loading receipts...</p>
              ) : !user ? (
                signInContent
              ) : user.role !== "buyer" ? (
                <p className="py-12 text-center text-sm text-muted-foreground">Receipts are available to buyers.</p>
              ) : isError ? (
                errorContent
              ) : receipts.length === 0 ? (
                emptyContent
              ) : (
                <div className="divide-y">
                  {receipts.map((order) => {
                    const amount = Number(order.totalAmount);
                    return (
                      <div key={order.id} className="flex items-center gap-4 py-4">
                        <FileText className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">Order #{displayOrderNumber(order)}</p>
                          <p className="mt-1 text-sm text-muted-foreground">
                            Paid · {receiptDate(order.createdAt)}
                          </p>
                        </div>
                        {Number.isFinite(amount) && (
                          <span className="hidden shrink-0 text-sm font-semibold sm:block">
                            {formatPrice(amount)}
                          </span>
                        )}
                        <Button variant="outline" size="sm" onClick={() => openReceipt(order.id)}>
                          Open receipt
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
      <Footer />
    </div>
  );
}
