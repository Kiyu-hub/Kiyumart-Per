import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import { buildCsv, logReportActivity, triggerDownload } from "@/lib/reporting";
import { buildExcelXml, downloadTextFile } from "@/lib/dataExport";
import { generateBrandedReceiptPdf, svgElementToPngDataUrl } from "@/lib/pdfReceipt";
import { displayOrderNumber } from "@/lib/orderNumber";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import QRCode from "react-qr-code";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { SubpageShell, useSubpageDark } from "@/components/mobile/MobileSubpage";
import { goBack } from "@/lib/navigation";
import { stepLabel, stepTone } from "@shared/orderSteps";
import logoLight from "@assets/kiyumart_logo_light.png";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const PAYMENT_WORDS: Record<string, string> = { paid: "Paid", success: "Paid", pending: "Not paid yet", failed: "Payment failed", refunded: "Refunded" };
const TONE_COLOUR: Record<string, string> = { ok: "text-green-600 dark:text-green-400", act: "text-primary", wait: "text-amber-600 dark:text-amber-400", no: "text-red-600 dark:text-red-400" };
const deliveryWords = (method?: string | null) => {
  const m = String(method || "").toLowerCase();
  if (m.includes("pickup")) return "Collect at pickup point";
  if (m.includes("bus")) return "Bus";
  if (m === "rider" || m.includes("courier") || m.includes("delivery")) return "Delivery to your address";
  return m ? m.charAt(0).toUpperCase() + m.slice(1) : "Not set";
};

type ReceiptPayload = {
  receipt: {
    id: string;
    receiptNumber: string;
    orderId: string;
    trigger: string;
    status: string;
    createdAt: string;
    updatedAt: string;
  };
  order: {
    id: string;
    orderNumber: string;
    status: string;
    paymentStatus: string;
    deliveryMethod: string;
    deliveryAddress?: string | null;
    createdAt: string;
    updatedAt?: string | null;
    deliveredAt?: string | null;
  };
  items: Array<{
    productId: string;
    productName: string;
    quantity: number;
    price: number;
    lineTotal: number;
  }>;
  financial: {
    subtotal: number;
    deliveryFee: number;
    processingFee: number;
    couponDiscount: number;
    total: number;
    currency: string;
    sellerPaidAmount: number;
    platformCommissionAmount: number;
    platformAmount: number;
    commissionRate: number;
    commissionStatus?: string | null;
  };
  transaction: {
    id?: string | null;
    status?: string | null;
    amount?: number;
    provider?: string | null;
    reference?: string | null;
    createdAt?: string | null;
  } | null;
  statusFlow?: string;
  completion?: { isCompleted: boolean; completedAt?: string | null };
  busDeliveryWorkflow?: { stage?: string | null; proofSubmitted?: boolean } | null;
};

function AutoDownloadReceipt({
  enabled,
  onDownload,
}: {
  enabled: boolean;
  onDownload: () => void;
}) {
  const startedRef = useRef(false);

  useEffect(() => {
    if (!enabled || startedRef.current) return;
    startedRef.current = true;
    onDownload();
  }, [enabled, onDownload]);

  return null;
}

export default function EReceipt() {
  const { id } = useParams();
  const [, navigate] = useLocation();
  const { formatPrice } = useLanguage();
  const { toast } = useToast();
  const { user } = useAuth();
  const qrCodeRef = useRef<HTMLDivElement>(null);
  const platform = usePlatformSettings();
  const { isMobile } = useMobileDevice();
  const isDark = useSubpageDark();
  const [exporting, setExporting] = useState<"none" | "csv" | "excel" | "pdf">("none");
  const isReceiptAdmin = ["admin", "super_admin"].includes(
    String(user?.role || "").toLowerCase().trim().replace(/[\s-]+/g, "_"),
  );

  const { data, isLoading, error } = useQuery<ReceiptPayload>({
    queryKey: ["/api/receipts", id],
    queryFn: async () => {
      const res = await fetch(`/api/receipts/${id}`, { credentials: "include" });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload?.error || "Receipt not found");
      }
      return res.json();
    },
    enabled: Boolean(id),
    refetchInterval: 20000,
  });

  const reportScope = useMemo(() => ({ orderId: id || null, receiptId: data?.receipt?.id || null }), [data?.receipt?.id, id]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading receipt...</p>
        </div>
      </div>
    );
  }

  if (!data?.receipt || !data?.order) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center">
          <h2 className="text-xl font-semibold mb-2">
            {error instanceof Error ? error.message : "Receipt not found"}
          </h2>
          <Button onClick={() => navigate("/profile/receipts")}>View Receipts</Button>
        </div>
      </div>
    );
  }

  const exportCsv = async () => {
    if (!isReceiptAdmin) return;
    await logReportActivity({ action: "request", reportType: "order_receipt", format: "csv", scope: reportScope, status: "success" });
    try {
      setExporting("csv");
      const rows = data.items.map((item) => ({
        receipt_number: data.receipt.receiptNumber,
        order_number: data.order.orderNumber,
        order_id: data.order.id,
        product_name: item.productName,
        quantity: item.quantity,
        unit_price: item.price.toFixed(2),
        line_total: item.lineTotal.toFixed(2),
        order_status: data.order.status,
        payment_status: data.order.paymentStatus,
        delivery_method: data.order.deliveryMethod,
        bus_stage: data.busDeliveryWorkflow?.stage || "",
        is_completed: data.completion?.isCompleted ? "yes" : "no",
        transaction_reference: data.transaction?.reference || "",
      }));
      const csvData = buildCsv(rows);
      if (!csvData) return;
      await logReportActivity({ action: "generate", reportType: "order_receipt", format: "csv", scope: reportScope, status: "success" });
      triggerDownload(new Blob([csvData], { type: "text/csv;charset=utf-8;" }), `${data.receipt.receiptNumber}.csv`);
      await logReportActivity({ action: "download", reportType: "order_receipt", format: "csv", scope: reportScope, status: "success" });
    } catch {
      await logReportActivity({ action: "generate", reportType: "order_receipt", format: "csv", scope: reportScope, status: "failed" });
    } finally {
      setExporting("none");
    }
  };

  const exportExcel = async () => {
    if (!isReceiptAdmin) return;
    try {
      await logReportActivity({ action: "request", reportType: "order_receipt", format: "excel", scope: reportScope, status: "success" });
      setExporting("excel");
      const rows = data.items.map((item) => ({
        receiptNumber: data.receipt.receiptNumber,
        orderNumber: data.order.orderNumber,
        orderId: data.order.id,
        productName: item.productName,
        quantity: item.quantity,
        unitPrice: Number(item.price),
        lineTotal: Number(item.lineTotal),
        orderStatus: data.order.status,
        paymentStatus: data.order.paymentStatus,
        deliveryMethod: data.order.deliveryMethod,
        transactionReference: data.transaction?.reference || "",
        subtotal: Number(data.financial.subtotal || 0),
        deliveryFee: Number(data.financial.deliveryFee || 0),
        paystackProcessingFee: Number(data.financial.processingFee || 0),
        couponDiscount: Number(data.financial.couponDiscount || 0),
        totalPaid: Number(data.financial.total || 0),
      }));
      const columns = [
        { key: "receiptNumber", label: "Receipt number" },
        { key: "orderNumber", label: "Order number" },
        { key: "orderId", label: "Order ID" },
        { key: "productName", label: "Product" },
        { key: "quantity", label: "Quantity", alignRight: true },
        { key: "unitPrice", label: "Unit price", alignRight: true },
        { key: "lineTotal", label: "Line total", alignRight: true },
        { key: "orderStatus", label: "Order status" },
        { key: "paymentStatus", label: "Payment status" },
        { key: "deliveryMethod", label: "Delivery method" },
        { key: "transactionReference", label: "Payment reference" },
        { key: "subtotal", label: "Subtotal", alignRight: true },
        { key: "deliveryFee", label: "Delivery fee", alignRight: true },
        { key: "paystackProcessingFee", label: "Paystack processing fee", alignRight: true },
        { key: "couponDiscount", label: "Coupon discount", alignRight: true },
        { key: "totalPaid", label: "Total paid", alignRight: true },
      ];
      downloadTextFile(
        buildExcelXml("Order receipt", columns, rows),
        `${data.receipt.receiptNumber}.xls`,
        "application/vnd.ms-excel;charset=utf-8",
      );
      await logReportActivity({ action: "generate", reportType: "order_receipt", format: "excel", scope: reportScope, status: "success" });
      await logReportActivity({ action: "download", reportType: "order_receipt", format: "excel", scope: reportScope, status: "success" });
      toast({ title: "Excel receipt downloaded" });
    } catch (error) {
      await logReportActivity({ action: "generate", reportType: "order_receipt", format: "excel", scope: reportScope, status: "failed" });
      toast({
        title: "Couldn't generate Excel receipt",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setExporting("none");
    }
  };

  const exportPdf = async () => {
    await logReportActivity({ action: "request", reportType: "order_receipt", format: "pdf", scope: reportScope, status: "success" });
    try {
      setExporting("pdf");
      const qrSvg = qrCodeRef.current?.querySelector("svg");
      if (!qrSvg) throw new Error("The receipt QR code is not available.");
      const qrCodeDataUrl = await svgElementToPngDataUrl(qrSvg);
      // Platform-branded PDF — same A5 layout as the magic-link receipt
      // but pulling brand info from platform_settings instead of the store.
      const blob = await generateBrandedReceiptPdf({
        brandColor: platform.primaryColor || "#009688",
        logoUrl: platform.logoLight || platform.logo || platform.favicon || logoLight,
        fallbackLogoUrl: logoLight,
        qrCodeDataUrl,
        orderNumber: displayOrderNumber(data.order) || data.receipt.receiptNumber,
        date: new Date(data.order.createdAt).toLocaleDateString("en-GH", {
          year: "numeric",
          month: "short",
          day: "numeric",
        }),
        address: data.order.deliveryAddress || null,
        items: data.items.map((item) => ({
          name: item.productName,
          quantity: item.quantity,
          price: item.price,
        })),
        subtotal: Number(data.financial.subtotal || 0),
        deliveryFee: Number(data.financial.deliveryFee || 0),
        processingFee: Number(data.financial.processingFee || 0),
        couponDiscount: Number(data.financial.couponDiscount || 0),
        total: Number(data.financial.total || 0),
        currency: data.financial.currency || "GHS",
        contactEmail: platform.contactEmail || null,
        contactPhone: platform.contactPhone || null,
        footerLabel: "Secured by Paystack",
      });
      await logReportActivity({ action: "generate", reportType: "order_receipt", format: "pdf", scope: reportScope, status: "success" });
      triggerDownload(blob, `receipt-${displayOrderNumber(data.order)}.pdf`);
      await logReportActivity({ action: "download", reportType: "order_receipt", format: "pdf", scope: reportScope, status: "success" });
      toast({ title: "PDF receipt downloaded" });
    } catch (error) {
      await logReportActivity({ action: "generate", reportType: "order_receipt", format: "pdf", scope: reportScope, status: "failed" });
      toast({
        title: "Couldn't generate PDF",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setExporting("none");
    }
  };

  const exportMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          aria-label="Download receipt"
          data-testid="button-receipt-download-menu"
          disabled={exporting !== "none"}
        >
          <Download className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Download receipt</DropdownMenuLabel>
        <DropdownMenuItem disabled={exporting !== "none"} onSelect={() => void exportPdf()}>
          <Download className="h-4 w-4" />
          {exporting === "pdf" ? "Preparing PDF..." : "PDF"}
        </DropdownMenuItem>
        {isReceiptAdmin && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={exporting !== "none"} onSelect={() => void exportCsv()}>
              <Download className="h-4 w-4" />
              {exporting === "csv" ? "Preparing CSV..." : "CSV"}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={exporting !== "none"} onSelect={() => void exportExcel()}>
              <Download className="h-4 w-4" />
              {exporting === "excel" ? "Preparing Excel..." : "Excel (.xls)"}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const internalRiders = !platform.isExternalRiderSystemEnabled;
  const statusOrder = { status: data.order.status, deliveryMethod: data.order.deliveryMethod } as any;
  const orderStatusText = stepLabel(statusOrder, internalRiders);
  const orderStatusTone = TONE_COLOUR[stepTone(statusOrder, internalRiders)] || "text-foreground";
  const paidKey = String(data.order.paymentStatus || "pending").toLowerCase();
  const isPaid = ["paid", "completed", "success", "successful"].includes(paidKey);
  const paymentText = isPaid ? "Paid" : PAYMENT_WORDS[paidKey] || paidKey.charAt(0).toUpperCase() + paidKey.slice(1);
  const provider = data.transaction?.provider ? data.transaction.provider.charAt(0).toUpperCase() + data.transaction.provider.slice(1) : "Not recorded";
  const busStage = data.busDeliveryWorkflow?.stage;
  const receiptQrUrl = new URL(
    `/orders/${encodeURIComponent(data.order.id)}/receipt?download=1`,
    window.location.origin,
  ).toString();

  const body = (
        <div className="space-y-6">
          <AutoDownloadReceipt
            enabled={new URLSearchParams(window.location.search).get("download") === "1"}
            onDownload={() => void exportPdf()}
          />
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-4 border-b bg-primary/5 p-5">
              <div className="flex min-w-0 items-center gap-3">
                <CheckCircle className="h-8 w-8 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="font-semibold">{isPaid ? "Payment successful" : "Order receipt"}</p>
                  <p className="truncate text-sm text-muted-foreground">Order #{displayOrderNumber(data.order)}</p>
                </div>
              </div>
              <span className={`shrink-0 text-sm font-semibold ${isPaid ? "text-green-600 dark:text-green-400" : "text-amber-600 dark:text-amber-400"}`}>
                {paymentText}
              </span>
            </div>
            <div className="space-y-4 p-6 text-center">
              <div>
                <p className="mb-1 text-sm text-muted-foreground">Receipt Number</p>
                <h2 className="text-xl font-bold" data-testid="text-receipt-number">{data.receipt.receiptNumber}</h2>
                <p className={`mt-1 text-sm font-medium ${orderStatusTone}`}>{orderStatusText}</p>
              </div>
              <div ref={qrCodeRef} className="inline-block rounded-lg bg-white p-4" aria-label="Scan to download this receipt">
                <QRCode value={receiptQrUrl} size={240} level="M" bgColor="#FFFFFF" fgColor="#000000" data-testid="qr-code-receipt" />
                <p className="mt-2 text-xs text-gray-600">Scan to download this receipt</p>
              </div>
            </div>
          </Card>

          <Card className="p-4 space-y-3">
            <h3 className="font-bold text-sm text-muted-foreground">Products</h3>
            <div className="space-y-3">
              {data.items.map((item, index) => (
                <div key={`${item.productId}-${index}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <h4 className="font-medium text-sm">{item.productName}</h4>
                      <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                        <span>{item.quantity} x {formatPrice(item.price)}</span>
                      </div>
                    </div>
                    <div className="text-right text-sm font-bold text-primary">{formatPrice(item.lineTotal)}</div>
                  </div>
                  {index < data.items.length - 1 && <Separator className="mt-3" />}
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-4 space-y-2">
            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Subtotal</span><span className="font-medium">{formatPrice(data.financial.subtotal || 0)}</span></div>
            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Delivery Fee</span><span className="font-medium">{formatPrice(data.financial.deliveryFee || 0)}</span></div>
            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Paystack (charges)</span><span className="font-medium">{formatPrice(data.financial.processingFee || 0)}</span></div>
            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Coupon Discount</span><span className="font-medium">{formatPrice(data.financial.couponDiscount || 0)}</span></div>
            <Separator />
            <div className="flex justify-between text-base font-bold"><span>Total</span><span className="text-primary">{formatPrice(data.financial.total || 0)}</span></div>
          </Card>

          <Card className="p-4 space-y-2">
            <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">Paid with</span><span className="font-medium">{provider}</span></div>
            <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">Payment reference</span><span className="font-mono text-xs break-all text-right">{data.transaction?.reference || "Not recorded"}</span></div>
            <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">How you get it</span><span className="font-medium text-right">{deliveryWords(data.order.deliveryMethod)}</span></div>
            {busStage ? <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">Bus progress</span><span className="font-medium text-right capitalize">{String(busStage).replace(/_/g, " ")}</span></div> : null}
            <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">Order status</span><span className={`font-medium text-right ${orderStatusTone}`}>{orderStatusText}</span></div>
          </Card>

          <div className="text-center">
            <Button variant="ghost" className="text-primary underline-offset-4 hover:underline" onClick={() => navigate(`/orders/${id}`)}>
              View Order Details
            </Button>
          </div>

          <p className="text-xs text-muted-foreground text-center">
            This receipt updates as your order moves along.
          </p>
        </div>
  );

  if (isMobile) {
    return (
      <SubpageShell title="Receipt" isDark={isDark} right={exportMenu} onBack={() => goBack("/profile/receipts")} testId="mobile-receipt">
        <div className="px-4 pb-10 pt-1">{body}</div>
      </SubpageShell>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />

      <main className="flex-1 container mx-auto px-4 py-8 max-w-3xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <Button variant="ghost" onClick={() => navigate("/profile/receipts")} className="mb-4" data-testid="button-back">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Receipts
            </Button>
            <h1 className="text-3xl font-bold">Receipt</h1>
          </div>
          {exportMenu}
        </div>
        {body}
      </main>

      <Footer />
    </div>
  );
}
