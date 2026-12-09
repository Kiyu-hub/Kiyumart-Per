import { useMemo, useState } from "react";
import { displayOrderNumber } from "@/lib/orderNumber";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/lib/auth";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import type { IconSource } from "@/components/mobile/MobileSellerDrawer";
import { MobileSellerShell, SectionLabel, Pills, NavRow, PrimaryButton, Spinner, Ico, MI, MTEAL, sellerPalette, shortWhen } from "@/components/mobile/MobileSellerShell";
import {
  buildCsv,
  logReportActivity,
  triggerDownload,
} from "@/lib/reporting";
import { buildExcelXml, downloadTextFile } from "@/lib/dataExport";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { DollarSign, Download, Loader2, ShoppingCart, TrendingUp } from "lucide-react";
import { downloadReportPdf } from "@/lib/reportPdf";
import { useToast } from "@/hooks/use-toast";

type OrderRow = {
  id: string;
  status: string;
  paymentStatus?: string;
  total: string;
  subtotal?: string | number | null;
  couponDiscount?: string | number | null;
  deliveryMethod: string;
  createdAt: string;
  deliveredAt?: string | null;
};

type Analytics = {
  totalRevenue?: number;
  totalOrders?: number;
  totalReceivedMoney?: number;
  sellerSettlementTotal?: number;
  pendingPayoutValue?: number;
  availableBalance?: number;
  completedPayoutValue?: number;
  platformCommissionTotal?: number;
  processingFeesTotal?: number;
};
type ReceiptSummary = {
  id: string;
  receiptNumber: string;
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  paymentStatus: string;
  total: string;
  currency: string;
  updatedAt: string;
};

const n = (v?: string | null) => String(v || "").toLowerCase().trim();
const num = (v: unknown) => Number(v || 0) || 0;
const paid = (s?: string | null) => ["completed", "paid", "success"].includes(n(s));
const completed = (s?: string | null) => ["completed", "delivered"].includes(n(s));
const formatDateTime = (value?: string | null) => {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return date.toLocaleString("en-GH", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
};
const dayKey = (v?: string | null) => {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
};

export default function SellerAnalytics() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { formatPrice } = useLanguage();
  const { isExternalRiderSystemEnabled } = usePlatformSettings();
  const showInternalRiderFeatures = !isExternalRiderSystemEnabled;
  const [range, setRange] = useState<"7d" | "30d" | "90d" | "all">("all");
  const [exporting, setExporting] = useState<"none" | "csv" | "excel" | "pdf">("none");
  const [, navigate] = useLocation();
  const { isMobile } = useMobileDevice();

  const { data: stats, isLoading: statsLoading, isFetching: statsFetching } = useQuery<Analytics>({
    queryKey: ["/api/analytics"],
    enabled: !!user && user.role === "seller",
    refetchInterval: 120_000,
    refetchOnWindowFocus: false,
    refetchIntervalInBackground: false,
    staleTime: 60_000,
  });

  const { data: orders = [], isLoading: ordersLoading, isFetching: ordersFetching } = useQuery<OrderRow[]>({
    queryKey: ["/api/orders", "seller-analytics"],
    queryFn: async () => {
      const r = await fetch("/api/orders?context=seller", { credentials: "include" });
      if (!r.ok) throw new Error("Failed to fetch seller orders");
      const p = await r.json();
      return Array.isArray(p) ? p : [];
    },
    enabled: !!user && user.role === "seller",
    refetchInterval: 120_000,
    refetchOnWindowFocus: false,
    refetchIntervalInBackground: false,
    staleTime: 60_000,
  });

  const { data: receipts = [] } = useQuery<ReceiptSummary[]>({
    queryKey: ["/api/receipts", "seller-analytics"],
    queryFn: async () => {
      const r = await fetch("/api/receipts?limit=8", { credentials: "include" });
      if (!r.ok) return [];
      const p = await r.json();
      return Array.isArray(p) ? p : [];
    },
    enabled: !!user && user.role === "seller",
    refetchInterval: 120_000,
    refetchOnWindowFocus: false,
    refetchIntervalInBackground: false,
    staleTime: 60_000,
  });

  const startDate = useMemo(() => {
    if (range === "all") return new Date(0);
    const d = new Date();
    d.setDate(d.getDate() - (range === "7d" ? 6 : range === "30d" ? 29 : 89));
    d.setHours(0, 0, 0, 0);
    return d;
  }, [range]);

  const scoped = useMemo(() => orders.filter((o) => new Date(o.createdAt) >= startDate), [orders, startDate]);
  const paidCompleted = useMemo(() => scoped.filter((o) => paid(o.paymentStatus) && completed(o.status)), [scoped]);

  // Gross product revenue = subtotal - couponDiscount (excludes delivery fee and processing fee
  // since those go to riders/platform, not the seller).
  const productRevenue = (o: OrderRow) =>
    Math.max(0, num(o.subtotal ?? o.total) - num(o.couponDiscount ?? 0));

  const totals = useMemo(() => {
    const completedCount = scoped.filter((o) => completed(o.status)).length;
    const cancelledCount = scoped.filter((o) => ["cancelled", "disputed"].includes(n(o.status))).length;
    const revenue = paidCompleted.reduce((sum, o) => sum + productRevenue(o), 0);
    const aov = paidCompleted.length ? revenue / paidCompleted.length : 0;
    const paidRate = scoped.length ? (paidCompleted.length / scoped.length) * 100 : 0;
    return { completedCount, cancelledCount, revenue, aov, paidRate };
  }, [paidCompleted, scoped]);

  const salesTrend = useMemo(() => {
    const map = new Map<string, { revenue: number; orders: number }>();
    paidCompleted.forEach((o) => {
      const k = dayKey(o.deliveredAt || o.createdAt);
      const row = map.get(k) || { revenue: 0, orders: 0 };
      row.revenue += productRevenue(o);
      row.orders += 1;
      map.set(k, row);
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, v]) => ({ day: day.slice(5), revenue: v.revenue, orders: v.orders }))
      .slice(-30);
  }, [paidCompleted]);

  const byMethod = useMemo(() => {
    const map = new Map<string, number>();
    paidCompleted.forEach((o) => {
      const method = n(o.deliveryMethod);
      const normalizedMethod = !showInternalRiderFeatures && method === "rider" ? "delivery" : method;
      map.set(normalizedMethod, (map.get(normalizedMethod) || 0) + 1);
    });
    return [
      { method: showInternalRiderFeatures ? "Rider" : "External Delivery", count: showInternalRiderFeatures ? (map.get("rider") || 0) : (map.get("delivery") || 0) },
      { method: "VIP Bus", count: map.get("bus") || 0 },
      { method: "Pickup", count: map.get("pickup") || 0 },
    ];
  }, [paidCompleted, showInternalRiderFeatures]);

  const peakHours = useMemo(() => {
    const map = new Map<number, number>();
    scoped.forEach((o) => {
      const h = new Date(o.createdAt).getHours();
      map.set(h, (map.get(h) || 0) + 1);
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a - b)
      .map(([hour, orders]) => ({ hour: `${hour.toString().padStart(2, "0")}:00`, orders }))
      .slice(0, 24);
  }, [scoped]);

  const loading = statsLoading || ordersLoading;
  const refreshing = !loading && (statsFetching || ordersFetching);

  // Date-scoped financial metrics computed from orders
  const scopedGrossSales = totals.revenue;
  const allTimeGross = num(stats?.totalRevenue);
  const commissionRate = allTimeGross > 0 && num(stats?.platformCommissionTotal) > 0
    ? num(stats?.platformCommissionTotal) / allTimeGross
    : 0.01; // default 1%
  const scopedNetPayout = Math.max(0, scopedGrossSales * (1 - commissionRate));
  const scopedCommission = Math.max(0, scopedGrossSales * commissionRate);

  // All-time wallet/payout figures from server (not date-filterable without backend changes)
  const availableWallet = num(stats?.availableBalance ?? stats?.sellerSettlementTotal ?? stats?.totalReceivedMoney);
  const pendingPayoutTotal = num(stats?.pendingPayoutValue);
  const sellerWalletTotal = num(stats?.completedPayoutValue);
  const reportType = "seller_performance_analytics";
  const reportScope = { range, scopedOrders: scoped.length };
  const exportRows = scoped.map((order) => ({
    order_id: order.id,
    status: order.status,
    payment_status: order.paymentStatus || "",
    delivery_method: order.deliveryMethod,
    total: Number(order.total || 0).toFixed(2),
    created_at: order.createdAt,
    delivered_at: order.deliveredAt || "",
  }));

  const handleExportCsv = async () => {
    await logReportActivity({ action: "request", reportType, format: "csv", scope: reportScope, status: "success" });
    try {
      setExporting("csv");
      const data = buildCsv(exportRows);
      if (!data) return;
      await logReportActivity({ action: "generate", reportType, format: "csv", scope: reportScope, status: "success" });
      triggerDownload(new Blob([data], { type: "text/csv;charset=utf-8;" }), `seller-analytics-${new Date().toISOString().slice(0, 10)}.csv`);
      await logReportActivity({ action: "download", reportType, format: "csv", scope: reportScope, status: "success" });
    } catch {
      await logReportActivity({ action: "generate", reportType, format: "csv", scope: reportScope, status: "failed" });
    } finally {
      setExporting("none");
    }
  };

  const handleExportExcel = async () => {
    try {
      await logReportActivity({ action: "request", reportType, format: "excel", scope: reportScope, status: "success" });
      setExporting("excel");
      const columns = [
        { key: "order_id", label: "Order ID" },
        { key: "status", label: "Status" },
        { key: "payment_status", label: "Payment status" },
        { key: "delivery_method", label: "Delivery method" },
        { key: "total", label: "Total", alignRight: true },
        { key: "created_at", label: "Created" },
        { key: "delivered_at", label: "Delivered" },
      ];
      downloadTextFile(
        buildExcelXml("Store analytics", columns, exportRows),
        `seller-analytics-${new Date().toISOString().slice(0, 10)}.xls`,
        "application/vnd.ms-excel;charset=utf-8",
      );
      await logReportActivity({ action: "generate", reportType, format: "excel", scope: reportScope, status: "success" });
      await logReportActivity({ action: "download", reportType, format: "excel", scope: reportScope, status: "success" });
    } catch (error) {
      toast({
        title: "Excel export failed",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
      await logReportActivity({ action: "generate", reportType, format: "excel", scope: reportScope, status: "failed" });
    } finally {
      setExporting("none");
    }
  };

  const handleExportPdf = async () => {
    await logReportActivity({ action: "request", reportType, format: "pdf", scope: reportScope, status: "success" });
    try {
      setExporting("pdf");
      await downloadReportPdf({
        title: "Store analytics",
        summary: [
          ["Range", range.toUpperCase()],
          ["Orders", String(scoped.length)],
          ["Sales", `GHS ${totals.revenue.toFixed(2)}`],
          ["Settlement", `GHS ${num(stats?.sellerSettlementTotal).toFixed(2)}`],
          ["Pending payout", `GHS ${pendingPayoutTotal.toFixed(2)}`],
          ["Paid out", `GHS ${sellerWalletTotal.toFixed(2)}`],
        ],
        detailsTitle: "Performance",
        details: [
          ["Completed orders", String(totals.completedCount)],
          ["Cancelled orders", String(totals.cancelledCount)],
          ["Average order", `GHS ${totals.aov.toFixed(2)}`],
          ["Paid and completed", `${totals.paidRate.toFixed(1)}%`],
        ],
        tables: [
          {
            title: "Last 7 days",
            columns: ["Day", "Sales", "Orders"],
            alignRight: [1, 2],
            rows: salesTrend.slice(-7).map((p) => [p.day, `GHS ${p.revenue.toFixed(2)}`, String(p.orders)]),
          },
          {
            title: "Delivery methods",
            columns: ["Method", "Completed"],
            alignRight: [1],
            rows: byMethod.map((e) => [e.method, String(e.count)]),
          },
          {
            title: "Orders",
            columns: ["Order", "Date", "Status", "Payment", "Total"],
            widths: [1.9, 1.4, 1.1, 0.8, 0.9],
            alignRight: [4],
            rows: scoped.slice(0, 300).map((o) => [
              displayOrderNumber(o as any),
              formatDateTime(o.createdAt),
              String(o.status || ""),
              String(o.paymentStatus || "pending"),
              `GHS ${Number(o.total || 0).toFixed(2)}`,
            ]),
          },
        ],
        fileName: `kiyumart-store-analytics-${new Date().toISOString().slice(0, 10)}.pdf`,
      });
      await logReportActivity({ action: "generate", reportType, format: "pdf", scope: reportScope, status: "success" });
      await logReportActivity({ action: "download", reportType, format: "pdf", scope: reportScope, status: "success" });
    } catch (error: any) {
      toast({ title: "Couldn't make the PDF", description: error?.message || "Please try again.", variant: "destructive" });
      await logReportActivity({ action: "generate", reportType, format: "pdf", scope: reportScope, status: "failed" });
    } finally {
      setExporting("none");
    }
  };

  // ── Phone layout (approved design, 6 Dec 2026): desktop numbers and icons, laid out for a phone ──
  if (isMobile) {
    const p = sellerPalette();
    const rangeLabel = range === "7d" ? "last 7 days" : range === "30d" ? "last 30 days" : range === "90d" ? "last 90 days" : "all time";
    const trend = salesTrend.slice(-10);
    const maxRev = Math.max(1, ...trend.map((t) => t.revenue));
    const peak = [...peakHours].sort((a, b) => b.orders - a.orders)[0];
    const topMethod = [...byMethod].sort((a, b) => b.count - a.count)[0];
    const hourLabel = (h: string) => {
      const hr = Number(h.slice(0, 2));
      const fmt = (x: number) => `${((x + 11) % 12) + 1} ${x < 12 ? "am" : "pm"}`;
      return `${fmt(hr)} – ${fmt((hr + 1) % 24)}`;
    };
    const recent = [...scoped].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 5);
    const stat = (label: string, value: string, sub: string, icon: IconSource) => (
      <div style={{ padding: "12px 12px 12px 14px", border: `1px solid ${p.line}`, borderRadius: 16, minHeight: 108, boxSizing: "border-box", minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: p.soft }}>{label}</span>
          <Ico d={icon} size={18} color={MTEAL} />
        </div>
        <div style={{ fontSize: value.length > 10 ? 18 : 22, fontWeight: 700, marginTop: 6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</div>
        <div style={{ fontSize: 11.5, color: p.faint, marginTop: 2, lineHeight: 1.35 }}>{sub}</div>
      </div>
    );
    return (
      <MobileSellerShell title="Earnings and sales" testId="m-seller-analytics">
        <Pills items={[{ value: "7d", label: "7 days" }, { value: "30d", label: "30 days" }, { value: "90d", label: "90 days" }, { value: "all", label: "All time" }]}
          value={range} onChange={(v) => setRange(v)} />
        {loading ? <Spinner /> : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: "14px 24px 0" }}>
              {stat("Revenue", formatPrice(totals.revenue), `Paid orders, ${rangeLabel}`, DollarSign)}
              {stat("Orders", String(scoped.length), `${totals.completedCount} completed · ${totals.cancelledCount} cancelled`, ShoppingCart)}
              {stat("Average order", formatPrice(totals.aov), "Per paid order", TrendingUp)}
              {stat("Completed", String(totals.completedCount), "Delivered or collected", MI.package)}
            </div>

            <SectionLabel>Sales trend</SectionLabel>
            <div style={{ margin: "0 24px", padding: "16px 14px 12px", border: `1px solid ${p.line}`, borderRadius: 16 }}>
              {trend.length === 0 ? (
                <div style={{ fontSize: 14, color: p.soft, textAlign: "center", padding: "24px 0" }}>No paid sales in this range yet.</div>
              ) : (
                <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 130 }}>
                  {trend.map((t, i) => (
                    <div key={t.day} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, minWidth: 0 }} title={`${t.day}: ${formatPrice(t.revenue)}`}>
                      <div style={{ width: "100%", maxWidth: 26, height: Math.max(4, Math.round((t.revenue / maxRev) * 100)), borderRadius: "6px 6px 2px 2px", background: i === trend.length - 1 ? MTEAL : (p.dark ? "#1F3F3B" : "#CFE5E2") }} />
                      <span style={{ fontSize: 10.5, color: p.faint, whiteSpace: "nowrap" }}>{t.day.split("-").reverse().join("/")}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {(peak || (topMethod && topMethod.count > 0)) && (
              <>
                <SectionLabel>When your customers buy most</SectionLabel>
                <div style={{ padding: "0 24px" }}>
                  {peak && <NavRow icon={MI.clock} title={hourLabel(peak.hour)} sub={`${peak.orders} order${peak.orders === 1 ? "" : "s"} at this time`} last={!(topMethod && topMethod.count > 0)} />}
                  {topMethod && topMethod.count > 0 && <NavRow icon={topMethod.method === "Pickup" ? MI.store : MI.truck} title={topMethod.method === "Pickup" ? "Pick up at the shop" : topMethod.method} sub="Your most used delivery method" last />}
                </div>
              </>
            )}

            <SectionLabel>Recent orders</SectionLabel>
            <div style={{ padding: "0 24px" }}>
              {recent.length === 0 ? <div style={{ fontSize: 14, color: p.soft, padding: "8px 0" }}>No orders in this range.</div> : recent.map((o, i) => (
                <button key={o.id} type="button" onClick={() => navigate(`/seller/orders/${encodeURIComponent(o.id)}`)}
                  style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", border: "none", borderBottom: i === recent.length - 1 ? "none" : `1px solid ${p.line}`, background: "transparent", color: p.ink, textAlign: "left", fontFamily: "inherit", cursor: "pointer" }}>
                  <span style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
                    <span style={{ display: "block", fontSize: 14, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>#{displayOrderNumber(o as any)}</span>
                    <span style={{ display: "block", fontSize: 13, color: p.soft, marginTop: 2 }}>{shortWhen(o.createdAt)} · {["cancelled", "disputed"].includes(n(o.status)) ? "Cancelled" : completed(o.status) ? "Completed" : paid(o.paymentStatus) ? "Paid" : "Not paid"}</span>
                  </span>
                  <span style={{ fontSize: 15, fontWeight: 600, flexShrink: 0 }}>{formatPrice(num(o.total))}</span>
                </button>
              ))}
            </div>
            <div style={{ padding: "18px 24px 0" }}>
              <PrimaryButton outline testId="m-analytics-download" disabled={exporting !== "none" || scoped.length === 0} onClick={handleExportCsv}>
                <Ico d={Download} size={18} color={MTEAL} /> {exporting === "csv" ? "Preparing…" : "Download CSV"}
              </PrimaryButton>
              <div style={{ height: 10 }} />
              <PrimaryButton outline testId="m-analytics-download-excel" disabled={exporting !== "none"} onClick={() => void handleExportExcel()}>
                <Ico d={Download} size={18} color={MTEAL} /> {exporting === "excel" ? "Preparing…" : "Download Excel"}
              </PrimaryButton>
              <div style={{ height: 10 }} />
              <PrimaryButton outline testId="m-analytics-download-pdf" disabled={exporting !== "none"} onClick={() => void handleExportPdf()}>
                <Ico d={Download} size={18} color={MTEAL} /> {exporting === "pdf" ? "Preparing…" : "Download PDF"}
              </PrimaryButton>
            </div>
          </>
        )}
      </MobileSellerShell>
    );
  }


  return (
    <DashboardLayout role="seller">
      <div className="p-4 md:p-6 space-y-4">
        <Card className="border-border/70 bg-card text-card-foreground shadow-sm dark:border-emerald-500/30 dark:bg-[linear-gradient(100deg,rgba(6,78,59,0.32)_0%,rgba(2,6,23,0.96)_50%,rgba(12,74,110,0.36)_100%)] dark:text-white">
          <CardContent className="p-4 md:p-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h1 className="text-2xl font-semibold" data-testid="text-page-title">Seller Analytics</h1>
              <p className="text-sm text-muted-foreground dark:text-white/80">Business-focused insights to optimize revenue, fulfillment, and {showInternalRiderFeatures ? "delivery" : "manual-delivery"} performance.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
               <Badge className="border-sky-200 bg-sky-50 text-sky-700 dark:border-white/30 dark:bg-white/20 dark:text-white">Live DB Data</Badge>
               {refreshing && <Badge variant="outline" className="gap-1 text-xs"><Loader2 className="h-3 w-3 animate-spin" />Refreshing</Badge>}
               <select className="h-9 rounded-md border border-border bg-background px-3 text-sm text-foreground dark:border-white/30 dark:bg-white/10 dark:text-white" value={range} onChange={(e) => setRange(e.target.value as any)}>
                <option value="all" className="text-black">All Time</option>
                <option value="7d" className="text-black">Last 7 days</option>
                <option value="30d" className="text-black">Last 30 days</option>
                <option value="90d" className="text-black">Last 90 days</option>
              </select>
               <Button variant="outline" size="sm" className="border-border bg-background/90 text-foreground hover:bg-muted dark:border-white/35 dark:bg-transparent dark:text-white dark:hover:bg-white/10" onClick={() => void handleExportCsv()} disabled={exporting !== "none"}>
                <Download className="h-4 w-4 mr-2" />
                {exporting === "csv" ? "Preparing..." : "CSV"}
              </Button>
              <Button variant="outline" size="sm" className="border-border bg-background/90 text-foreground hover:bg-muted dark:border-white/35 dark:bg-transparent dark:text-white dark:hover:bg-white/10" onClick={() => void handleExportExcel()} disabled={exporting !== "none"}>
                <Download className="h-4 w-4 mr-2" />
                {exporting === "excel" ? "Preparing..." : "Excel"}
              </Button>
              <Button variant="outline" size="sm" className="border-border bg-background/90 text-foreground hover:bg-muted dark:border-white/35 dark:bg-transparent dark:text-white dark:hover:bg-white/10" onClick={() => void handleExportPdf()} disabled={exporting !== "none"}>
                <Download className="h-4 w-4 mr-2" />
                {exporting === "pdf" ? "Preparing..." : "PDF"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {loading ? (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Card key={i}><CardContent className="p-4"><Skeleton className="h-3 w-24 mb-2" /><Skeleton className="h-8 w-28" /></CardContent></Card>)}</div>
            <div className="grid gap-4 xl:grid-cols-2"><Card><CardContent className="p-5"><Skeleton className="h-64 w-full" /></CardContent></Card><Card><CardContent className="p-5"><Skeleton className="h-64 w-full" /></CardContent></Card></div>
          </div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <Card className="border-emerald-200 dark:border-emerald-500/30">
                <CardHeader className="pb-2">
                  <CardDescription>Gross Sales {range !== "all" && <span className="text-xs">({range})</span>}</CardDescription>
                  <CardTitle className="text-2xl">{formatPrice(scopedGrossSales)}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />Everything buyers paid for your products
                </CardContent>
              </Card>
              <Card className="border-sky-200 dark:border-sky-500/30">
                <CardHeader className="pb-2">
                  <CardDescription>Your Earnings (Net Payout) {range !== "all" && <span className="text-xs">({range})</span>}</CardDescription>
                  <CardTitle className="text-2xl">{formatPrice(scopedNetPayout)}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />What you receive from these sales
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Wallet — Available to Cash Out</CardDescription>
                  <CardTitle className="text-2xl">{formatPrice(availableWallet)}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />Settled earnings ready for payout request
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Pending Payout (Processing)</CardDescription>
                  <CardTitle className="text-2xl">{formatPrice(pendingPayoutTotal)}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />Payout requested — being processed
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Total Paid Out (All Time)</CardDescription>
                  <CardTitle className="text-2xl">{formatPrice(sellerWalletTotal)}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />Successfully transferred to your account
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardDescription>Orders Completed {range !== "all" && <span className="text-xs">({range})</span>}</CardDescription><CardTitle className="text-2xl">{totals.completedCount}</CardTitle></CardHeader>
                <CardContent className="text-sm text-muted-foreground flex items-center gap-2"><ShoppingCart className="h-4 w-4" />Vs {totals.cancelledCount} cancelled • {totals.paidRate.toFixed(1)}% paid rate</CardContent>
              </Card>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>Sales Overview</CardTitle><CardDescription>Revenue trend by day</CardDescription></CardHeader>
                <CardContent>
                  <ChartContainer config={{ revenue: { label: "Revenue", color: "#10b981" } }} className="h-[260px] w-full">
                    <AreaChart data={salesTrend}><CartesianGrid vertical={false} /><XAxis dataKey="day" tickLine={false} axisLine={false} /><YAxis tickLine={false} axisLine={false} /><ChartTooltip content={<ChartTooltipContent />} /><Area dataKey="revenue" stroke="var(--color-revenue)" fill="var(--color-revenue)" fillOpacity={0.22} /></AreaChart>
                  </ChartContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle>Delivery Method Performance</CardTitle><CardDescription>{showInternalRiderFeatures ? "Completed orders by channel" : "Completed orders by external delivery, VIP bus, or pickup"}</CardDescription></CardHeader>
                <CardContent>
                  <ChartContainer config={{ count: { label: "Orders", color: "#0ea5e9" } }} className="h-[260px] w-full">
                    <BarChart data={byMethod}><CartesianGrid vertical={false} /><XAxis dataKey="method" tickLine={false} axisLine={false} /><YAxis tickLine={false} axisLine={false} /><ChartTooltip content={<ChartTooltipContent />} /><Bar dataKey="count" fill="var(--color-count)" radius={[6, 6, 0, 0]} /></BarChart>
                  </ChartContainer>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>Peak Order Times</CardTitle><CardDescription>When your customers buy most</CardDescription></CardHeader>
                <CardContent>
                  <ChartContainer config={{ orders: { label: "Orders", color: "#22c55e" } }} className="h-[240px] w-full">
                    <BarChart data={peakHours}><CartesianGrid vertical={false} /><XAxis dataKey="hour" tickLine={false} axisLine={false} /><YAxis tickLine={false} axisLine={false} /><ChartTooltip content={<ChartTooltipContent />} /><Bar dataKey="orders" fill="var(--color-orders)" radius={[6, 6, 0, 0]} /></BarChart>
                  </ChartContainer>
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>Actionable Insights</CardTitle><CardDescription>Auto-generated from current range</CardDescription></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="rounded-lg border p-3">Paid revenue in this window: <span className="font-semibold">{formatPrice(totals.revenue)}</span></div>
                  <div className="rounded-lg border p-3">Completion quality: <span className="font-semibold">{totals.completedCount}</span> completed vs <span className="font-semibold">{totals.cancelledCount}</span> cancelled.</div>
                  <div className="rounded-lg border p-3">Top delivery method: <span className="font-semibold">{[...byMethod].sort((a, b) => b.count - a.count)[0]?.method || "N/A"}</span>.</div>
                  <div className="rounded-lg border p-3">Catalog at a glance: <span className="font-semibold">{num(stats?.totalOrders)}</span> lifetime orders, <span className="font-semibold">{formatPrice(num(stats?.totalRevenue))}</span> lifetime revenue.</div>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Receipt History</CardTitle>
                <CardDescription>Live receipt records generated from payment and completion events.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {receipts.slice(0, 6).map((receipt) => (
                  <button
                    key={receipt.id}
                    type="button"
                    onClick={() => navigate(`/orders/${receipt.orderId}/receipt`)}
                    className="w-full flex items-center justify-between rounded-lg border p-3 text-sm transition-colors hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-primary/10 text-left"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{receipt.receiptNumber}</p>
                      <p className="text-xs text-muted-foreground truncate">Order #{displayOrderNumber(receipt)} • {receipt.orderStatus}</p>
                    </div>
                    <p className="font-semibold">{formatPrice(Number(receipt.total || 0))}</p>
                  </button>
                ))}
                {!receipts.length && <p className="text-sm text-muted-foreground">No receipts generated yet for this seller scope.</p>}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
