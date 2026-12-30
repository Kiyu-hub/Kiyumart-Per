import { useEffect, useMemo, useState } from "react";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { MobileSellerShell, Pills, Spinner, EmptyState, StatusBadge, SectionLabel, MI } from "@/components/mobile/MobileSellerShell";
import { ListRow, PhoneSearch, Thumb, Initial, SmallButton, Muted, ghs, shortDate } from "@/components/mobile/AdminPhone";
import { useQuery } from "@tanstack/react-query";
import DashboardLayout from "@/components/DashboardLayout";
import UserAvatar from "@/components/UserAvatar";
import { useAuth } from "@/lib/auth";
import { apiRequest } from "@/lib/queryClient";
import { DataExportButtons } from "@/components/DataExportButtons";
import PaystackReconciliationPanel from "@/components/admin/PaystackReconciliationPanel";
import {
  calculateSellerPayoutTransferAmounts,
  normalizeSellerPayoutType,
} from "@shared/payoutTransfer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ArrowLeft,
  Banknote,
  Calendar,
  CheckCircle,
  Clock,
  CreditCard,
  DollarSign,
  Eye,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";

interface Seller {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  profileImage?: string | null;
  isApproved: boolean;
  hasPayoutSetup?: boolean;
  payoutType?: string | null;
  hasActiveStore?: boolean;
  storeName?: string | null;
  totalPaid: number | string;
  pendingAmount: number | string;
  payoutCount: number;
  completedPayoutCount?: number;
  lastPayoutAt: string | null;
}

interface Payout {
  id: string;
  sellerId: string;
  amount: number | string;
  status: "pending" | "processing" | "completed" | "failed";
  method?: string;
  reference?: string | null;
  paymentMethod: string;
  paymentDetails: string;
  bankDetails?: {
    transferFee?: string;
    settlementMode?: string;
    transferReference?: string;
    transferCode?: string;
    recipientCode?: string;
    transferStatus?: string;
    transferFeeDeducted?: string;
    amountSent?: string;
    heldForOwner?: boolean;
    manualTransfer?: boolean;
    paidBySplit?: boolean;
    setupRequired?: boolean;
    needsAudit?: boolean;
    auditReason?: string;
    mobileNumber?: string;
    provider?: string;
    accountNumber?: string;
    bankCode?: string;
    bankName?: string;
    accountName?: string;
  } | null;
  createdAt: string;
  processedAt: string | null;
  notes: string | null;
}

interface PayoutLedgerRow {
  commissionId: string;
  orderId: string;
  orderNumber: string | null;
  orderStatus: string | null;
  paymentStatus: string | null;
  paymentReference: string | null;
  orderCreatedAt: string | null;
  orderSubtotal: string | null;
  couponDiscount: string | null;
  deliveryFee: string | null;
  checkoutProcessingFee: string | null;
  orderTotal: string | null;
  commissionStatus: string;
  commissionRate: string;
  commissionAmount: string;
  sellerAmount: string;
  platformAmount: string;
  payoutId: string | null;
  payoutStatus: string;
  payoutReference: string | null;
  payoutTransferFee: string;
  payoutReason: string;
}

type FilterTab = "all" | "pending" | "processing" | "completed" | "verified_paid" | "audit_required" | "missing_setup";
type HistoryTab = "all" | "pending" | "processing" | "completed";

const statusTone: Record<Payout["status"] | "audit_required", string> = {
  pending: "text-amber-700 dark:text-amber-300",
  processing: "text-sky-700 dark:text-sky-300",
  completed: "text-emerald-700 dark:text-emerald-300",
  failed: "text-red-700 dark:text-red-300",
  audit_required: "text-red-700 dark:text-red-300",
};

function PayoutStatRow({ items }: { items: { value: string | number; label: string }[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, gap: 8, padding: "6px 24px 0" }}>
      {items.map((item) => (
        <div key={item.label} style={{ minWidth: 0, padding: 12, border: "1px solid #E5E7EB", borderRadius: 14 }}>
          <div style={{ overflowWrap: "anywhere", fontSize: 14, lineHeight: 1.35, fontWeight: 700 }}>{item.value}</div>
          <div style={{ marginTop: 3, fontSize: 12, color: "#6B7280" }}>{item.label}</div>
        </div>
      ))}
    </div>
  );
}

export default function AdminSellersPayouts() {
  const { user } = useAuth();

  const [selectedSeller, setSelectedSeller] = useState<Seller | null>(null);
  const [queueTab, setQueueTab] = useState<FilterTab>("all");
  const [historyTab, setHistoryTab] = useState<HistoryTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const { isMobile } = useMobileDevice();
  const [isReconciling, setIsReconciling] = useState(false);
  const [reconcileResult, setReconcileResult] = useState<string | null>(null);
  const [triggeringPayouts, setTriggeringPayouts] = useState(false);
  const [triggerResult, setTriggerResult] = useState<string | null>(null);
  const [manualTransferPayoutId, setManualTransferPayoutId] = useState<string | null>(null);
  const [manualTransferReference, setManualTransferReference] = useState("");
  const [recordingManualTransfer, setRecordingManualTransfer] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [lastGoodSellers, setLastGoodSellers] = useState<Seller[]>([]);
  const [lastGoodPendingPayouts, setLastGoodPendingPayouts] = useState<Payout[]>([]);
  const [lastGoodSellerPayouts, setLastGoodSellerPayouts] = useState<Payout[]>([]);

  useEffect(() => {
    setLastGoodSellerPayouts([]);
    setDateFrom("");
    setDateTo("");
    setTriggerResult(null);
  }, [selectedSeller?.id]);

  const toNumber = (value: unknown): number => {
    if (typeof value === "number") return Number.isFinite(value) ? value : 0;
    if (typeof value === "string") {
      const parsed = Number.parseFloat(value);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
  };

  const formatCurrency = (amount: number | string) =>
    `GH₵${new Intl.NumberFormat("en-GH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(toNumber(amount))}`;

  const formatDate = (value: string | null) => {
    if (!value) return "Never";
    return new Date(value).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const hasVerifiedPayoutEvidence = (payout: Payout) => {
    const settlementMode = String(payout.bankDetails?.settlementMode || "").toLowerCase().trim();
    const transferStatus = String(payout.bankDetails?.transferStatus || "").toLowerCase().trim();
    return (
      settlementMode === "split" ||
      ["success", "successful", "completed"].includes(transferStatus) ||
      Boolean(String(payout.bankDetails?.transferReference || "").trim()) ||
      Boolean(String(payout.bankDetails?.transferCode || "").trim())
    );
  };

  const getPayoutDisplayStatus = (payout: Payout) => {
    if (payout.status === "completed" && !hasVerifiedPayoutEvidence(payout)) {
      return "audit_required";
    }
    return payout.status;
  };

  const normalizeMobileProvider = (provider?: string | null) => {
    const value = String(provider || "").trim().toLowerCase();
    if (value === "mtn") return "MTN";
    if (value === "vod") return "Telecel";
    if (value === "atl") return "AirtelTigo";
    return value ? value.toUpperCase() : "";
  };

  const normalizeGhanaMobileNumber = (mobileNumber?: string | null) => {
    const digits = String(mobileNumber || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.length === 9) return `0${digits}`;
    if (digits.length === 10 && digits.startsWith("0")) return digits;
    if (digits.length === 12 && digits.startsWith("233")) return `0${digits.slice(3)}`;
    if (digits.length === 13 && digits.startsWith("2330")) return `0${digits.slice(4)}`;
    return digits;
  };

  const isValidProviderNumberPair = (provider?: string | null, mobileNumber?: string | null) => {
    const normalizedProvider = String(provider || "").trim().toLowerCase();
    const normalizedNumber = normalizeGhanaMobileNumber(mobileNumber);
    if (!/^0\d{9}$/.test(normalizedNumber)) return false;
    const validPrefixes: Record<string, string[]> = {
      mtn: ["024", "025", "053", "054", "055", "059"],
      vod: ["020", "050"],
      atl: ["026", "027", "056", "057"],
    };
    return (validPrefixes[normalizedProvider] || []).includes(normalizedNumber.slice(0, 3));
  };

  const getSellerBlockedReason = (seller: Seller, payoutsForSeller: Payout[]) => {
    if (seller.hasPayoutSetup !== false) {
      return null;
    }

    const latestSetupBlockedPayout = [...payoutsForSeller]
      .filter((payout) => payout.bankDetails?.setupRequired)
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())[0];

    const payoutDetails = latestSetupBlockedPayout?.bankDetails;
    const method = String(latestSetupBlockedPayout?.method || latestSetupBlockedPayout?.paymentMethod || seller.payoutType || "").toLowerCase().trim();

    if (method === "mobile_money") {
      const provider = String(payoutDetails?.provider || "").toLowerCase().trim();
      const mobileNumber = payoutDetails?.mobileNumber;
      if (!provider && !mobileNumber) {
        return "Missing mobile money payout setup";
      }
      if (!provider) {
        return "Missing mobile money provider";
      }
      if (!mobileNumber) {
        return `Missing ${normalizeMobileProvider(provider)} mobile money number`;
      }
      if (!isValidProviderNumberPair(provider, mobileNumber)) {
        return `Invalid ${normalizeMobileProvider(provider)} mobile money number`;
      }
      return `${normalizeMobileProvider(provider)} mobile money setup needs attention`;
    }

    if (method === "bank_account" || method === "bank_transfer") {
      if (!payoutDetails?.bankCode && !payoutDetails?.accountNumber && !payoutDetails?.bankName && !payoutDetails?.accountName) {
        return "Missing bank payout setup";
      }
      if (!payoutDetails?.bankName || !payoutDetails?.bankCode) {
        return "Missing bank details";
      }
      if (!payoutDetails?.accountNumber) {
        return "Missing bank account number";
      }
      if (!payoutDetails?.accountName) {
        return "Missing account name";
      }
      return "Bank payout setup needs attention";
    }

    return payoutDetails?.auditReason || "Payout setup is incomplete";
  };

  const {
    data: sellers = [],
    isLoading: sellersLoading,
    isError: sellersError,
    refetch: refetchSellers,
  } = useQuery<Seller[]>({
    queryKey: ["/api/admin/sellers", "payout-summary"],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/admin/sellers");
      const payload = await res.json();
      if (!Array.isArray(payload)) {
        throw new Error("Invalid seller payout summary response");
      }
      return payload;
    },
    placeholderData: (previousData) => previousData ?? [],
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    retry: 1,
    refetchInterval: 60000,
  });

  const { data: payoutAutomation } = useQuery<{ enabled: boolean }>({
    queryKey: ["/api/admin/payouts/automation-status"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/admin/payouts/automation-status");
      const payload = await response.json();
      if (typeof payload?.enabled !== "boolean") {
        throw new Error("Invalid payout automation status response");
      }
      return payload;
    },
    staleTime: 30000,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const {
    data: pendingPayouts = [],
    isError: pendingPayoutsError,
    refetch: refetchPendingPayouts,
  } = useQuery<Payout[]>({
    queryKey: ["/api/admin/payouts/pending", "seller-payouts"],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/admin/payouts/pending");
      const payload = await res.json();
      if (!Array.isArray(payload)) {
        throw new Error("Invalid pending payout response");
      }
      return payload;
    },
    placeholderData: (previousData) => previousData ?? [],
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    retry: 1,
    refetchInterval: 60000,
  });

  const {
    data: payoutLedger = [],
    isLoading: ledgerLoading,
    isError: ledgerError,
    refetch: refetchPayoutLedger,
  } = useQuery<PayoutLedgerRow[]>({
    queryKey: ["/api/admin/sellers", "payout-ledger", selectedSeller?.id],
    queryFn: async () => {
      if (!selectedSeller) return [];
      const res = await apiRequest("GET", `/api/admin/sellers/${selectedSeller.id}/payout-ledger`);
      const payload = await res.json();
      if (!Array.isArray(payload)) throw new Error("Invalid seller payout ledger response");
      return payload;
    },
    enabled: !!selectedSeller,
    refetchInterval: 60000,
  });

  const {
    data: sellerPayouts = [],
    isLoading: payoutsLoading,
    isError: sellerPayoutsError,
    refetch: refetchSellerPayouts,
  } = useQuery<Payout[]>({
    queryKey: ["/api/admin/sellers", "payout-history", selectedSeller?.id],
    queryFn: async () => {
      if (!selectedSeller) return [];
      const res = await apiRequest("GET", `/api/admin/sellers/${selectedSeller.id}/payouts`);
      const payload = await res.json();
      if (!Array.isArray(payload)) {
        throw new Error("Invalid seller payout history response");
      }
      return payload;
    },
    enabled: !!selectedSeller,
    placeholderData: (previousData) => previousData ?? [],
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    retry: 1,
    refetchInterval: 60000,
  });

  useEffect(() => {
    if (!selectedSeller || sellersError) return;
    const latest = sellers.find((seller) => seller.id === selectedSeller.id);
    if (latest && latest !== selectedSeller) setSelectedSeller(latest);
  }, [sellers, sellersError, selectedSeller]);

  useEffect(() => {
    if (Array.isArray(sellers) && !sellersError) {
      setLastGoodSellers(sellers);
    }
  }, [sellers, sellersError]);

  useEffect(() => {
    if (Array.isArray(pendingPayouts) && !pendingPayoutsError) {
      setLastGoodPendingPayouts(pendingPayouts);
    }
  }, [pendingPayouts, pendingPayoutsError]);

  useEffect(() => {
    if (Array.isArray(sellerPayouts) && !sellerPayoutsError) {
      setLastGoodSellerPayouts(sellerPayouts);
    }
  }, [sellerPayouts, sellerPayoutsError]);

  const sellerRows = !sellersError && Array.isArray(sellers)
    ? sellers
    : lastGoodSellers;
  const pendingPayoutRows = !pendingPayoutsError && Array.isArray(pendingPayouts)
    ? pendingPayouts
    : lastGoodPendingPayouts;
  const sellerPayoutRows = !sellerPayoutsError && Array.isArray(sellerPayouts)
    ? sellerPayouts
    : lastGoodSellerPayouts;

  const stats = useMemo(() => {
    const totalPaid = sellerRows.reduce((sum, seller) => sum + toNumber(seller.totalPaid), 0);
    const totalPending = sellerRows.reduce((sum, seller) => sum + toNumber(seller.pendingAmount), 0);
    const activeSellers = sellerRows.filter((seller) =>
      (seller.hasActiveStore !== false || toNumber(seller.pendingAmount) > 0) &&
      seller.isApproved &&
      seller.hasPayoutSetup !== false &&
      (toNumber(seller.pendingAmount) > 0 || Number(seller.completedPayoutCount || 0) > 0)
    ).length;
    const completedPayouts = sellerRows.reduce((sum, seller) => sum + Number(seller.completedPayoutCount || 0), 0);
    const avgPayout = completedPayouts > 0 ? totalPaid / completedPayouts : 0;

    const mostExposedSeller = [...sellerRows]
      .sort((a, b) => toNumber(b.pendingAmount) - toNumber(a.pendingAmount))[0];

    const verifiedPaidCount = sellerRows.reduce((sum, seller) => sum + Number(seller.completedPayoutCount || 0), 0);
    const processingTransferRows = pendingPayoutRows.filter((payout) => payout.status === "processing");
    const processingTransferAmount = processingTransferRows.reduce((sum, payout) => sum + toNumber(payout.amount), 0);
    const awaitingSetupSellers = sellerRows.filter(
      (seller) => seller.hasPayoutSetup === false && toNumber(seller.pendingAmount) > 0,
    );
    const awaitingSetupAmount = awaitingSetupSellers.reduce((sum, seller) => sum + toNumber(seller.pendingAmount), 0);
    const auditRequiredRows = pendingPayoutRows.filter((payout) => payout.bankDetails?.needsAudit);
    const auditRequiredAmount = auditRequiredRows.reduce((sum, payout) => sum + toNumber(payout.amount), 0);

    return {
      totalPaid,
      totalPending,
      activeSellers,
      totalPayouts: completedPayouts,
      avgPayout,
      mostExposedSellerName: mostExposedSeller?.name || "No seller data",
      mostExposedSellerAmount: toNumber(mostExposedSeller?.pendingAmount),
      verifiedPaidCount,
      processingTransferAmount,
      processingTransferCount: processingTransferRows.length,
      awaitingSetupAmount,
      awaitingSetupCount: awaitingSetupSellers.length,
      awaitingSetupSellerNames: awaitingSetupSellers.map((seller) => seller.name).filter(Boolean),
      auditRequiredAmount,
      auditRequiredCount: auditRequiredRows.length,
    };
  }, [pendingPayoutRows, sellerRows]);

  const filteredSellers = useMemo(() => {
    let rows = queueTab === "completed" || queueTab === "verified_paid"
      ? sellerRows
      : sellerRows.filter((seller) =>
          seller.hasActiveStore !== false || toNumber(seller.pendingAmount) > 0
        );
    const processingSellerIds = new Set(
      pendingPayoutRows
        .filter((payout) => payout.status === "processing")
        .map((payout) => payout.sellerId)
        .filter(Boolean)
    );
    const auditRequiredSellerIds = new Set(
      pendingPayoutRows
        .filter((payout) => payout.bankDetails?.needsAudit)
        .map((payout) => payout.sellerId)
        .filter(Boolean)
    );

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      rows = rows.filter((seller) =>
        seller.name?.toLowerCase().includes(query) ||
        seller.email?.toLowerCase().includes(query) ||
        seller.phone?.toLowerCase().includes(query)
      );
    }

    if (queueTab === "pending") {
      rows = rows.filter((seller) => toNumber(seller.pendingAmount) > 0);
    } else if (queueTab === "processing") {
      rows = rows.filter((seller) => processingSellerIds.has(seller.id));
    } else if (queueTab === "completed") {
      rows = rows.filter((seller) => Number(seller.completedPayoutCount || 0) > 0);
    } else if (queueTab === "verified_paid") {
      rows = rows.filter((seller) => Number(seller.completedPayoutCount || 0) > 0);
    } else if (queueTab === "audit_required") {
      rows = rows.filter((seller) => auditRequiredSellerIds.has(seller.id));
    } else if (queueTab === "missing_setup") {
      rows = rows.filter((seller) => seller.isApproved && seller.hasPayoutSetup === false);
    }

    return rows;
  }, [queueTab, pendingPayoutRows, searchQuery, sellerRows]);
  const tabCounts = useMemo(() => ({
    all: sellerRows.filter((seller) => seller.hasActiveStore !== false || toNumber(seller.pendingAmount) > 0).length,
    pending: sellerRows.filter((seller) => toNumber(seller.pendingAmount) > 0).length,
    processing: pendingPayoutRows.filter((payout) => payout.status === "processing").length,
    completed: sellerRows.filter((seller) => Number(seller.completedPayoutCount || 0) > 0).length,
    verified_paid: sellerRows.filter((seller) => Number(seller.completedPayoutCount || 0) > 0).length,
    audit_required: new Set(
      pendingPayoutRows
        .filter((payout) => payout.bankDetails?.needsAudit)
        .map((payout) => payout.sellerId)
        .filter(Boolean)
    ).size,
    missing_setup: sellerRows.filter((seller) => seller.hasActiveStore !== false && seller.isApproved && seller.hasPayoutSetup === false).length,
  }), [pendingPayoutRows, sellerRows]);

  const filteredPayouts = useMemo(() => {
    let rows = sellerPayoutRows;
    if (historyTab === "completed") {
      rows = rows.filter((payout) => getPayoutDisplayStatus(payout) === "completed");
    } else if (historyTab !== "all") {
      rows = rows.filter((payout) => payout.status === historyTab);
    }
    return rows.filter((payout) => {
      const timestamp = new Date(payout.createdAt).getTime();
      if (!Number.isFinite(timestamp)) return !dateFrom && !dateTo;
      const day = new Date(timestamp);
      const payoutDate = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
      return (!dateFrom || payoutDate >= dateFrom) && (!dateTo || payoutDate <= dateTo);
    });
  }, [dateFrom, dateTo, historyTab, sellerPayoutRows]);

  const filteredLedger = useMemo(() => payoutLedger.filter((row) => {
    const timestamp = row.orderCreatedAt ? new Date(row.orderCreatedAt).getTime() : Number.NaN;
    if (!Number.isFinite(timestamp)) return !dateFrom && !dateTo;
    const day = new Date(timestamp);
    const orderDate = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
    return (!dateFrom || orderDate >= dateFrom) && (!dateTo || orderDate <= dateTo);
  }), [dateFrom, dateTo, payoutLedger]);

  const triggerEligiblePayouts = async () => {
    if (!selectedSeller || triggeringPayouts) return;
    setTriggeringPayouts(true);
    setTriggerResult(null);
    try {
      const response = await apiRequest("POST", `/api/admin/sellers/${selectedSeller.id}/payouts/trigger`);
      const result = await response.json();
      setTriggerResult(result.message || "Eligible payouts were queued.");
      await Promise.all([refetchSellerPayouts(), refetchPayoutLedger(), refetchPendingPayouts(), refetchSellers()]);
    } catch (error) {
      setTriggerResult(error instanceof Error ? error.message : "Could not trigger payouts.");
    } finally {
      setTriggeringPayouts(false);
    }
  };

  const manualTransferAmounts = (payout: Payout) => {
    const payoutType = normalizeSellerPayoutType(payout.method) ||
      normalizeSellerPayoutType(payout.paymentMethod) ||
      normalizeSellerPayoutType(selectedSeller?.payoutType);
    if (!payoutType) return null;
    try {
      return calculateSellerPayoutTransferAmounts(payout.amount, payoutType);
    } catch {
      return null;
    }
  };

  const canRecordManualTransfer = (payout: Payout) => {
    const transferStatus = String(payout.bankDetails?.transferStatus || "").toLowerCase().trim();
    const settlementMode = String(payout.bankDetails?.settlementMode || "").toLowerCase().trim();
    return payout.status !== "completed" &&
      settlementMode !== "split" &&
      payout.bankDetails?.paidBySplit !== true &&
      !["success", "successful", "completed"].includes(transferStatus) &&
    !["pending", "requested", "processing", "in_progress"].includes(transferStatus) &&
    payout.bankDetails?.setupRequired !== true &&
    selectedSeller?.hasPayoutSetup !== false &&
      (payout.bankDetails?.heldForOwner === true || payout.status === "failed" || transferStatus === "failed") &&
      manualTransferAmounts(payout) !== null;
  };

  const recordManualTransfer = async (payout: Payout) => {
    const reference = manualTransferReference.trim();
    if (!reference || recordingManualTransfer) {
      setTriggerResult("Enter the Paystack transfer reference before recording the payment.");
      return;
    }

    setRecordingManualTransfer(true);
    setTriggerResult(null);
    try {
      const response = await apiRequest("POST", `/api/admin/payouts/${payout.id}/manual-transfer`, {
        transferReference: reference,
      });
      const result = await response.json();
      setTriggerResult(result.message || "Manual transfer recorded.");
      setManualTransferPayoutId(null);
      setManualTransferReference("");
      await refreshAll();
    } catch (error) {
      setTriggerResult(error instanceof Error ? error.message : "Could not record the manual transfer.");
    } finally {
      setRecordingManualTransfer(false);
    }
  };

  const setQuickDateRange = (range: "all" | "today" | "this_month") => {
    if (range === "all") {
      setDateFrom("");
      setDateTo("");
      return;
    }
    const now = new Date();
    const toInput = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    setDateFrom(range === "today" ? toInput(now) : toInput(new Date(now.getFullYear(), now.getMonth(), 1)));
    setDateTo(toInput(now));
  };

  const payoutHistoryExportRows = filteredPayouts.map((payout) => ({
    payout_id: payout.id,
    amount: toNumber(payout.amount),
    status: getPayoutDisplayStatus(payout),
    method: payout.method || payout.paymentMethod,
    created_at: payout.createdAt,
    processed_at: payout.processedAt || "",
    reference: payout.bankDetails?.transferReference || payout.reference || "",
    transfer_status: payout.bankDetails?.transferStatus || "",
    transfer_fee: toNumber(payout.bankDetails?.transferFee ?? payout.bankDetails?.transferFeeDeducted),
    notes: payout.notes || "",
  }));
  const ledgerExportRows = filteredLedger.map((row) => ({
    order_number: row.orderNumber || row.orderId,
    order_date: row.orderCreatedAt || "",
    order_status: row.orderStatus || "",
    payment_status: row.paymentStatus || "",
    payment_reference: row.paymentReference || "",
    merchandise_subtotal: toNumber(row.orderSubtotal),
    coupon_discount: toNumber(row.couponDiscount),
    delivery_fee: toNumber(row.deliveryFee),
    checkout_paystack_fee: toNumber(row.checkoutProcessingFee),
    customer_order_total: toNumber(row.orderTotal),
    commission_rate_percent: toNumber(row.commissionRate),
    platform_commission: toNumber(row.commissionAmount),
    seller_share: toNumber(row.sellerAmount),
    platform_share: toNumber(row.platformAmount),
    payout_status: row.payoutStatus,
    payout_id: row.payoutId || "",
    payout_reference: row.payoutReference || "",
    payout_transfer_fee: toNumber(row.payoutTransferFee),
    payout_reason: row.payoutReason,
  }));

  const blockedReasonBySellerId = useMemo(() => {
    const grouped = new Map<string, Payout[]>();
    for (const payout of pendingPayoutRows) {
      if (!payout?.sellerId) continue;
      if (!grouped.has(payout.sellerId)) grouped.set(payout.sellerId, []);
      grouped.get(payout.sellerId)!.push(payout);
    }
    const reasons = new Map<string, string>();
    for (const seller of sellerRows) {
      const reason = getSellerBlockedReason(seller, grouped.get(seller.id) || []);
      if (reason) {
        reasons.set(seller.id, reason);
      }
    }
    return reasons;
  }, [pendingPayoutRows, sellerRows]);

  const sellerSummaryExportRows = filteredSellers.map((seller) => ({
    seller_id: seller.id,
    seller: seller.name,
    email: seller.email,
    phone: seller.phone || "",
    payout_type: seller.payoutType || "",
    setup_status: seller.hasPayoutSetup === false ? "needs setup" : "ready",
    total_paid: toNumber(seller.totalPaid),
    pending_amount: toNumber(seller.pendingAmount),
    payout_count: seller.payoutCount,
    last_payout_at: seller.lastPayoutAt || "",
    blocked_reason: blockedReasonBySellerId.get(seller.id) || "",
  }));

  const refreshAll = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        refetchSellers(),
        refetchPendingPayouts(),
        selectedSeller ? refetchSellerPayouts() : Promise.resolve(),
        selectedSeller ? refetchPayoutLedger() : Promise.resolve(),
      ]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const reconcileCommissions = async () => {
    setIsReconciling(true);
    setReconcileResult(null);
    try {
      const res = await apiRequest("POST", "/api/admin/finance/reconcile-commissions");
      const data = await res.json();
      setReconcileResult(data.message || `Reconciled ${data.repairedCount} record(s).`);
      await refreshAll();
    } catch (err: any) {
      setReconcileResult("Reconciliation failed: " + (err?.message || "Unknown error"));
    } finally {
      setIsReconciling(false);
    }
  };

  // Phone layout (approved design, 6 Dec 2026)
  if (isMobile) {
    const methodOf = (x: Seller) => x.hasPayoutSetup === false ? "No payout account yet" : x.payoutType ? String(x.payoutType).replace(/_/g, " ") : "Payout account set";
    if (selectedSeller) {
      return (
        <MobileSellerShell title={selectedSeller.name} testId="m-admin-seller-payout">
          <PayoutStatRow items={[{ value: ghs(selectedSeller.pendingAmount), label: "Pending" }, { value: ghs(selectedSeller.totalPaid), label: "Paid" }, { value: selectedSeller.payoutCount, label: "Payouts" }]} />
          <Muted>{methodOf(selectedSeller)}{selectedSeller.lastPayoutAt ? ` · last paid ${shortDate(selectedSeller.lastPayoutAt)}` : ""}</Muted>
          {selectedSeller.hasActiveStore === false && <Muted>{selectedSeller.storeName ? `${selectedSeller.storeName} was removed. ` : "This seller has no active store. "}Unsettled balances and payout history are retained.</Muted>}
          <PaystackReconciliationPanel
            sellerId={selectedSeller.id}
            payoutReferences={sellerPayoutRows.flatMap((payout) => [
              payout.reference,
              payout.bankDetails?.transferReference,
              payout.bankDetails?.transferCode,
              payout.bankDetails?.recipientCode,
            ].filter((reference): reference is string => Boolean(reference)))}
            transactionReferences={payoutLedger.map((row) => row.paymentReference).filter((reference): reference is string => Boolean(reference))}
          />
          {payoutAutomation?.enabled && (
            <div style={{ padding: "12px 24px 0" }}>
              <SmallButton onClick={() => void triggerEligiblePayouts()} disabled={triggeringPayouts}>
                {triggeringPayouts ? "Queueing…" : "Trigger eligible payouts"}
              </SmallButton>
              <Muted>Split-settled payouts are not transferred again.</Muted>
              {triggerResult && <Muted>{triggerResult}</Muted>}
            </div>
          )}
          <Pills items={[{ value: "all", label: "All" }, { value: "pending", label: "Pending" }, { value: "processing", label: "Processing" }, { value: "completed", label: "Completed" }]} value={historyTab} onChange={(v) => setHistoryTab(v as HistoryTab)} />
          <div style={{ padding: "8px 24px 0" }}>
            <DataExportButtons
              title="Seller payout history"
              fileName={`seller-payout-history-${selectedSeller.id}`}
              reportType="seller_payout_history"
              columns={[
                { key: "payout_id", label: "Payout ID" }, { key: "amount", label: "Amount", alignRight: true },
                { key: "status", label: "Status" }, { key: "method", label: "Method" }, { key: "created_at", label: "Created" },
                { key: "processed_at", label: "Processed" }, { key: "reference", label: "Reference" },
                { key: "transfer_status", label: "Transfer status" }, { key: "transfer_fee", label: "Transfer fee", alignRight: true },
                { key: "notes", label: "Notes" },
              ]}
              rows={payoutHistoryExportRows}
            />
          </div>
          <div style={{ padding: "4px 24px 0" }}>
            {payoutsLoading && sellerPayoutRows.length === 0 ? <Spinner /> : sellerPayoutsError && sellerPayoutRows.length === 0 ? (
              <div style={{ padding: "12px 0" }}>
                <Muted>Could not load this seller’s payout history.</Muted>
                <SmallButton onClick={() => void refetchSellerPayouts()}>Retry</SmallButton>
              </div>
            ) : filteredPayouts.length === 0 ? <EmptyState icon={MI.wallet} title="No payouts here" /> : filteredPayouts.map((po, i) => {
              const st = getPayoutDisplayStatus(po);
              const transferAmounts = manualTransferAmounts(po);
              return (
                <div key={po.id}>
                  <ListRow last={!canRecordManualTransfer(po) && i === filteredPayouts.length - 1} title={ghs(po.amount)}
                    sub={<>{shortDate(po.createdAt)}{po.bankDetails?.transferReference || po.reference ? ` · ref ${String(po.bankDetails?.transferReference || po.reference).slice(0, 18)}` : ""}{po.bankDetails?.needsAudit ? " · needs audit" : ""}{po.notes ? ` · ${po.notes}` : ""}</>}
                    right={<StatusBadge tone={st === "completed" ? "ok" : st === "failed" ? "no" : st === "processing" ? "info" : "wait"}>{String(st).replace(/_/g, " ")}</StatusBadge>} />
                  {canRecordManualTransfer(po) && transferAmounts && (
                    <div className="space-y-2 border-b border-gray-100 px-3 py-3">
                      <Muted>
                        Send GHS {transferAmounts.amountSentGhs} to {po.bankDetails?.provider || "the seller's"} {po.bankDetails?.mobileNumber || "verified Mobile Money wallet"}, then record the reference. GHS {transferAmounts.feeGhs} is deducted from the seller payout; Paystack must confirm the exact amount before this is marked paid.
                      </Muted>
                      {manualTransferPayoutId === po.id ? (
                        <>
                          <Input
                            aria-label="Paystack manual transfer reference"
                            value={manualTransferReference}
                            onChange={(event) => setManualTransferReference(event.target.value)}
                            placeholder="Paystack transfer reference"
                          />
                          <SmallButton onClick={() => void recordManualTransfer(po)} disabled={recordingManualTransfer}>
                            {recordingManualTransfer ? "Recording..." : `I sent GHS ${transferAmounts.amountSentGhs} · Record`}
                          </SmallButton>
                          <SmallButton onClick={() => setManualTransferPayoutId(null)} disabled={recordingManualTransfer}>Cancel</SmallButton>
                        </>
                      ) : (
                        <SmallButton onClick={() => {
                          setManualTransferPayoutId(po.id);
                          setManualTransferReference("");
                          setTriggerResult(null);
                        }}>
                          Record manual transfer
                        </SmallButton>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <SectionLabel>Order payout ledger</SectionLabel>
          <div style={{ padding: "0 24px" }}>
            <div className="grid grid-cols-2 gap-2">
              <Input aria-label="Payout ledger start date" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
              <Input aria-label="Payout ledger end date" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
            </div>
            <div className="mt-2">
              <DataExportButtons
                title="Seller order payout ledger"
                fileName={`seller-payout-ledger-${selectedSeller.id}`}
                reportType="seller_payout_ledger"
                columns={[
                  { key: "order_number", label: "Order" }, { key: "order_date", label: "Order date" },
                  { key: "order_status", label: "Order status" }, { key: "payment_status", label: "Payment status" },
                  { key: "payment_reference", label: "Payment reference" },
                  { key: "merchandise_subtotal", label: "Subtotal", alignRight: true }, { key: "coupon_discount", label: "Discount", alignRight: true },
                  { key: "delivery_fee", label: "Delivery fee", alignRight: true }, { key: "checkout_paystack_fee", label: "Checkout Paystack fee", alignRight: true },
                  { key: "customer_order_total", label: "Customer total", alignRight: true }, { key: "commission_rate_percent", label: "Commission rate %", alignRight: true },
                  { key: "platform_commission", label: "Commission", alignRight: true }, { key: "seller_share", label: "Seller share", alignRight: true },
                  { key: "platform_share", label: "Platform share", alignRight: true }, { key: "payout_status", label: "Payout status" },
                  { key: "payout_id", label: "Payout ID" }, { key: "payout_reference", label: "Transfer reference" },
                  { key: "payout_transfer_fee", label: "Transfer fee", alignRight: true }, { key: "payout_reason", label: "Payout reason" },
                ]}
                rows={ledgerExportRows}
                disabled={ledgerLoading}
              />
            </div>
            {ledgerLoading ? <Muted>Loading order ledger…</Muted> : ledgerError ? <Muted>Couldn't load order-level payout records.</Muted> : filteredLedger.length === 0 ? <Muted>No orders match these dates.</Muted> : filteredLedger.map((row, index) => (
              <ListRow key={row.commissionId} last={index === filteredLedger.length - 1} title={`${row.orderNumber || row.orderId} · ${ghs(row.sellerAmount)}`}
                sub={`${shortDate(row.orderCreatedAt || "")} · ${row.payoutReason}`} right={<StatusBadge tone={row.payoutStatus === "completed" ? "ok" : row.payoutStatus === "failed" || row.payoutStatus === "audit_required" ? "no" : row.payoutStatus === "processing" ? "info" : "wait"}>{row.payoutStatus.replace(/_/g, " ")}</StatusBadge>} />
            ))}
          </div>
          <div style={{ padding: "16px 24px 0" }}><SmallButton onClick={() => setSelectedSeller(null)}>Back to all shops</SmallButton></div>
        </MobileSellerShell>
      );
    }
    return (
      <MobileSellerShell title="Seller Payouts" testId="m-admin-payouts">
        <PayoutStatRow items={[{ value: ghs(stats.totalPending).replace(/\.00$/, ""), label: "Pending" }, { value: ghs(stats.totalPaid).replace(/\.00$/, ""), label: "Paid" }, { value: stats.awaitingSetupCount, label: "Need setup" }]} />
        <PaystackReconciliationPanel />
        {(sellersError || pendingPayoutsError) && (
          <div style={{ padding: "12px 24px 0" }}>
            <Muted>{sellersError ? "Seller payout totals could not be refreshed." : "Pending payout records could not be refreshed."}</Muted>
            <SmallButton onClick={() => void refreshAll()}>Retry</SmallButton>
          </div>
        )}
        <PhoneSearch value={searchQuery} onChange={setSearchQuery} placeholder="Search shops" />
        <Pills items={[
          { value: "all", label: "All", count: tabCounts.all },
          { value: "pending", label: "Pending", count: tabCounts.pending },
          { value: "processing", label: "Processing", count: tabCounts.processing },
          { value: "completed", label: "Paid", count: tabCounts.completed },
          { value: "audit_required", label: "Needs audit", count: tabCounts.audit_required },
          { value: "missing_setup", label: "Awaiting setup", count: tabCounts.missing_setup },
        ]} value={queueTab} onChange={(v) => setQueueTab(v as FilterTab)} />
        <div style={{ padding: "8px 24px 0" }}>
          <DataExportButtons
            title="Seller payout overview"
            fileName="seller-payout-overview"
            reportType="seller_payout_overview"
            columns={[
              { key: "seller_id", label: "Seller ID" }, { key: "seller", label: "Seller" },
              { key: "email", label: "Email" }, { key: "phone", label: "Phone" },
              { key: "payout_type", label: "Payout type" }, { key: "setup_status", label: "Setup" },
              { key: "total_paid", label: "Paid", alignRight: true }, { key: "pending_amount", label: "Pending", alignRight: true },
              { key: "payout_count", label: "Payout count" }, { key: "last_payout_at", label: "Last payout" },
              { key: "blocked_reason", label: "Reason" },
            ]}
            rows={sellerSummaryExportRows}
            disabled={sellersLoading}
          />
        </div>
        {sellersLoading && sellerRows.length === 0 ? <Spinner /> : filteredSellers.length === 0 ? <EmptyState icon={MI.wallet} title="No shops here" text="Try another filter." /> : (
          <div style={{ padding: "4px 24px 0" }}>
            {filteredSellers.map((x, i) => (
              <ListRow key={x.id} last={i === filteredSellers.length - 1} onClick={() => setSelectedSeller(x)}
                lead={x.profileImage ? <Thumb src={x.profileImage} size={44} round /> : <Initial name={x.name} size={44} />}
                title={x.name}
                sub={<>{methodOf(x)}{x.lastPayoutAt ? ` · last paid ${shortDate(x.lastPayoutAt)}` : ""}{blockedReasonBySellerId.get(x.id) ? <><br /><span style={{ color: "#B25E00" }}>{blockedReasonBySellerId.get(x.id)}</span></> : null}</>}
                right={x.hasPayoutSetup === false ? <StatusBadge tone="act">Needs setup</StatusBadge> : <span style={{ fontSize: 15, fontWeight: 700 }}>{ghs(x.pendingAmount)}</span>} />
            ))}
          </div>
        )}
        <Muted>Paystack split settlements are verified automatically. Held payouts can be transferred manually and verified by reference. Tap a shop for payout history.</Muted>
        {<div style={{ padding: "12px 24px 0" }}><SmallButton onClick={reconcileCommissions} disabled={isReconciling}>{isReconciling ? "Checking…" : "Check commissions"}</SmallButton>{reconcileResult && <Muted>{reconcileResult}</Muted>}</div>}
      </MobileSellerShell>
    );
  }

  if (selectedSeller) {
    return (
      <DashboardLayout role={user?.role as any} showBackButton>
        <div className="space-y-6 p-4 md:p-6 pb-8">
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" onClick={() => setSelectedSeller(null)}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Sellers
            </Button>
            {payoutAutomation?.enabled && (
              <Button variant="outline" size="sm" onClick={() => void triggerEligiblePayouts()} disabled={triggeringPayouts}>
                <DollarSign className="mr-2 h-4 w-4" />
                {triggeringPayouts ? "Queueing..." : "Trigger Eligible Payouts"}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={refreshAll} disabled={isRefreshing}>
              <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
              {isRefreshing ? "Refreshing..." : "Refresh History"}
            </Button>
          </div>

        <Card className="border-border/70 bg-card text-foreground shadow-sm dark:border-emerald-500/30 dark:bg-[linear-gradient(102deg,rgba(6,78,59,0.42)_0%,rgba(2,6,23,0.96)_48%,rgba(8,47,73,0.56)_100%)] dark:text-white">
          <CardContent className="space-y-5 p-5 md:p-6">
              <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                <div className="flex items-center gap-4">
                  <UserAvatar
                    profileImage={selectedSeller.profileImage}
                    name={selectedSeller.name}
                    email={selectedSeller.email}
                    size="lg"
                    className="h-16 w-16"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-300/40 dark:bg-emerald-500/15 dark:text-emerald-50">
                        <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                        Seller Finance Profile
                      </Badge>
                      <Badge variant="outline" className={selectedSeller.isApproved ? "border-transparent bg-transparent text-emerald-700 dark:text-emerald-300" : "border-transparent bg-transparent text-slate-700 dark:text-slate-300"}>
                        {selectedSeller.isApproved ? "Approved Seller" : "Pending Approval"}
                      </Badge>
                    </div>
                    <h1 className="mt-3 text-2xl font-semibold md:text-3xl">{selectedSeller.name}</h1>
                    <div className="mt-2 space-y-1 text-sm text-muted-foreground dark:text-white/80">
                      <p className="flex items-center gap-2"><Mail className="h-4 w-4" />{selectedSeller.email}</p>
                      <p className="flex items-center gap-2"><Phone className="h-4 w-4" />{selectedSeller.phone || "No phone number"}</p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Badge className="border-sky-200 bg-sky-50 px-3 py-1.5 text-sky-700 dark:border-sky-300/40 dark:bg-sky-500/15 dark:text-sky-50">
                    <CreditCard className="mr-1.5 h-3.5 w-3.5" />
                    Split settlement or guarded transfer
                  </Badge>
                </div>
              </div>
              {selectedSeller.hasActiveStore === false && (
                <p className="text-sm text-muted-foreground">
                  {selectedSeller.storeName ? `${selectedSeller.storeName} was removed. ` : "This seller has no active store. "}
                  Unsettled balances and payout history are retained.
                </p>
              )}
              {payoutAutomation?.enabled && (
                <p className="text-xs text-muted-foreground dark:text-white/70">
                  Paystack split settlements are verified separately and never transferred twice.
                </p>
              )}
              {triggerResult && <p role="status" className="text-sm text-muted-foreground dark:text-white/80">{triggerResult}</p>}

                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <Card className="border-border/70 bg-background dark:border-white/20 dark:bg-white/5"><CardContent className="p-4"><p className="text-xs text-muted-foreground dark:text-white/70">Total Paid</p><p className="mt-3 text-2xl font-semibold">{formatCurrency(selectedSeller.totalPaid)}</p></CardContent></Card>
                  <Card className="border-border/70 bg-background dark:border-white/20 dark:bg-white/5"><CardContent className="p-4"><p className="text-xs text-muted-foreground dark:text-white/70">Pending Balance</p><p className="mt-3 text-2xl font-semibold">{formatCurrency(selectedSeller.pendingAmount)}</p></CardContent></Card>
                  <Card className="border-border/70 bg-background dark:border-white/20 dark:bg-white/5"><CardContent className="p-4"><p className="text-xs text-muted-foreground dark:text-white/70">Total Payouts</p><p className="mt-3 text-2xl font-semibold">{selectedSeller.payoutCount}</p></CardContent></Card>
                  <Card className="border-border/70 bg-background dark:border-white/20 dark:bg-white/5"><CardContent className="p-4"><p className="text-xs text-muted-foreground dark:text-white/70">Last Payout</p><p className="mt-3 text-lg font-semibold">{selectedSeller.hasPayoutSetup === false ? "Setup Required" : formatDate(selectedSeller.lastPayoutAt)}</p></CardContent></Card>
                </div>

                {selectedSeller.hasPayoutSetup === false && (
                  <div className="rounded-xl border border-amber-300/60 bg-amber-50/80 p-4 text-sm text-amber-900 dark:border-amber-300/20 dark:bg-amber-500/10 dark:text-amber-100">
                    <p className="font-medium">Awaiting Setup</p>
                    <p className="mt-1">{blockedReasonBySellerId.get(selectedSeller.id) || "Payout setup is incomplete."}</p>
                  </div>
                )}
            </CardContent>
          </Card>
          <PaystackReconciliationPanel
            sellerId={selectedSeller.id}
            payoutReferences={sellerPayoutRows.flatMap((payout) => [
              payout.reference,
              payout.bankDetails?.transferReference,
              payout.bankDetails?.transferCode,
              payout.bankDetails?.recipientCode,
            ].filter((reference): reference is string => Boolean(reference)))}
            transactionReferences={payoutLedger.map((row) => row.paymentReference).filter((reference): reference is string => Boolean(reference))}
          />

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                <CardTitle>Payout History</CardTitle>
                <Tabs value={historyTab} onValueChange={(value) => setHistoryTab(value as HistoryTab)}>
                  <TabsList>
                    <TabsTrigger value="all">All</TabsTrigger>
                    <TabsTrigger value="pending">Pending</TabsTrigger>
                    <TabsTrigger value="processing">Processing</TabsTrigger>
                    <TabsTrigger value="completed">Completed</TabsTrigger>
                  </TabsList>
                </Tabs>
                <DataExportButtons
                  title="Seller payout history"
                  fileName={`seller-payout-history-${selectedSeller.id}`}
                  reportType="seller_payout_history"
                  columns={[
                    { key: "payout_id", label: "Payout ID" }, { key: "amount", label: "Amount", alignRight: true },
                    { key: "status", label: "Status" }, { key: "method", label: "Method" }, { key: "created_at", label: "Created" },
                    { key: "processed_at", label: "Processed" }, { key: "reference", label: "Reference" },
                    { key: "transfer_status", label: "Transfer status" }, { key: "transfer_fee", label: "Transfer fee", alignRight: true },
                    { key: "notes", label: "Notes" },
                  ]}
                  rows={payoutHistoryExportRows}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setQuickDateRange("all")}>All dates</Button>
                <Button variant="outline" size="sm" onClick={() => setQuickDateRange("today")}>Today</Button>
                <Button variant="outline" size="sm" onClick={() => setQuickDateRange("this_month")}>This month</Button>
                <Input aria-label="Payout history start date" type="date" className="w-auto" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
                <Input aria-label="Payout history end date" type="date" className="w-auto" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
              </div>
            </CardHeader>
            <CardContent>
              {payoutsLoading && sellerPayoutRows.length === 0 ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : sellerPayoutsError && sellerPayoutRows.length === 0 ? (
                <div className="py-16 text-center text-muted-foreground">
                  <XCircle className="mx-auto mb-4 h-12 w-12 text-destructive" />
                  <p className="mb-4">Failed to load payout history for this seller.</p>
                  <Button variant="outline" onClick={refreshAll} disabled={isRefreshing}>
                    <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
                    {isRefreshing ? "Retrying..." : "Retry"}
                  </Button>
                </div>
              ) : filteredPayouts.length === 0 ? (
                <div className="py-16 text-center text-muted-foreground">
                  <CreditCard className="mx-auto mb-4 h-12 w-12 opacity-50" />
                  <p>No payout history found for the current filter.</p>
                </div>
              ) : (
                <div className="grid gap-4 xl:grid-cols-2">
                  {filteredPayouts.map((payout) => {
                    const transferAmounts = manualTransferAmounts(payout);
                    return (
                    <Card key={payout.id} className="border-border/60 bg-muted/20">
                      <CardContent className="space-y-4 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm text-muted-foreground">Payout ID</p>
                            <p className="font-medium">{payout.id}</p>
                          </div>
                          <Badge variant="outline" className={`border-transparent bg-transparent ${statusTone[getPayoutDisplayStatus(payout)]}`}>
                            {getPayoutDisplayStatus(payout) === "processing" ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : getPayoutDisplayStatus(payout) === "completed" ? <CheckCircle className="mr-1 h-3.5 w-3.5" /> : getPayoutDisplayStatus(payout) === "failed" || getPayoutDisplayStatus(payout) === "audit_required" ? <XCircle className="mr-1 h-3.5 w-3.5" /> : <Clock className="mr-1 h-3.5 w-3.5" />}
                            {getPayoutDisplayStatus(payout) === "audit_required" ? "Needs Audit" : payout.status}
                          </Badge>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="rounded-xl border p-3">
                            <p className="text-xs text-muted-foreground">Amount</p>
                            <p className="mt-2 text-lg font-semibold text-emerald-500">{formatCurrency(payout.amount)}</p>
                          </div>
                          <div className="rounded-xl border p-3">
                            <p className="text-xs text-muted-foreground">Method</p>
                            <p className="mt-2 text-sm font-medium capitalize">{(payout.method || payout.paymentMethod)?.replace(/_/g, " ") || "N/A"}</p>
                          </div>
                          <div className="rounded-xl border p-3">
                            <p className="text-xs text-muted-foreground">Processor Reference</p>
                            <p className="mt-2 text-sm font-medium break-all">
                              {payout.bankDetails?.transferReference || payout.reference || "N/A"}
                            </p>
                          </div>
                          <div className="rounded-xl border p-3">
                            <p className="text-xs text-muted-foreground">Transfer Code</p>
                            <p className="mt-2 text-sm font-medium break-all">
                              {payout.bankDetails?.transferCode || "N/A"}
                            </p>
                          </div>
                          <div className="rounded-xl border p-3">
                            <p className="text-xs text-muted-foreground">Processor Status</p>
                            <p className="mt-2 text-sm font-medium capitalize">
                              {payout.bankDetails?.settlementMode === "split"
                                ? payout.status === "completed"
                                  ? "split settled"
                                  : "split pending"
                                : (payout.bankDetails?.transferStatus || "awaiting confirmation").replace(/_/g, " ")}
                            </p>
                          </div>
                          <div className="rounded-xl border p-3">
                            <p className="text-xs text-muted-foreground">Created</p>
                            <p className="mt-2 text-sm font-medium">{formatDate(payout.createdAt)}</p>
                          </div>
                          <div className="rounded-xl border p-3">
                            <p className="text-xs text-muted-foreground">Processed</p>
                            <p className="mt-2 text-sm font-medium">{formatDate(payout.processedAt)}</p>
                          </div>
                          <div className="rounded-xl border p-3">
                            <p className="text-xs text-muted-foreground">Transfer Cost</p>
                            <p className="mt-2 text-sm font-medium">{formatCurrency(payout.bankDetails?.transferFee ?? payout.bankDetails?.transferFeeDeducted ?? 0)}</p>
                          </div>
                          <div className="rounded-xl border p-3">
                            <p className="text-xs text-muted-foreground">Settlement Path</p>
                            <p className="mt-2 text-sm font-medium capitalize">{payout.bankDetails?.settlementMode || "standard"}</p>
                          </div>
                        </div>

                        <div className="rounded-xl border p-3">
                          <p className="text-xs text-muted-foreground">Notes</p>
                          <p className="mt-2 text-sm">{payout.notes || "No notes attached to this payout."}</p>
                        </div>
                        {canRecordManualTransfer(payout) && transferAmounts && (
                          <div className="space-y-3 rounded-xl border border-amber-300/60 bg-amber-50/50 p-4 dark:bg-amber-950/10">
                            <p className="text-sm">
                              Send <strong>{formatCurrency(transferAmounts.amountSentGhs)}</strong> to {payout.bankDetails?.provider || "the seller's"} {payout.bankDetails?.mobileNumber || "verified Mobile Money wallet"}. The <strong>{formatCurrency(transferAmounts.feeGhs)}</strong> transfer fee is deducted from the seller payout, and Paystack must confirm the exact amount before this is marked paid.
                            </p>
                            {manualTransferPayoutId === payout.id ? (
                              <div className="flex flex-col gap-2 sm:flex-row">
                                <Input
                                  aria-label="Paystack manual transfer reference"
                                  value={manualTransferReference}
                                  onChange={(event) => setManualTransferReference(event.target.value)}
                                  placeholder="Paystack transfer reference"
                                />
                                <Button onClick={() => void recordManualTransfer(payout)} disabled={recordingManualTransfer}>
                                  {recordingManualTransfer ? "Recording..." : `I sent ${formatCurrency(transferAmounts.amountSentGhs)}`}
                                </Button>
                                <Button variant="outline" onClick={() => setManualTransferPayoutId(null)} disabled={recordingManualTransfer}>
                                  Cancel
                                </Button>
                              </div>
                            ) : (
                              <Button variant="outline" onClick={() => {
                                setManualTransferPayoutId(payout.id);
                                setManualTransferReference("");
                                setTriggerResult(null);
                              }}>
                                Record manual transfer
                              </Button>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    );
                  })}
                </div>
              )}
              <div className="mt-8 space-y-4 border-t pt-6">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h2 className="text-lg font-semibold">Order-level payout ledger</h2>
                    <p className="text-sm text-muted-foreground">Checkout totals, fees, commission split, payout status, and the reason it is pending or failed.</p>
                  </div>
                  <DataExportButtons
                    title="Seller order payout ledger"
                    fileName={`seller-payout-ledger-${selectedSeller.id}`}
                    reportType="seller_payout_ledger"
                    columns={[
                      { key: "order_number", label: "Order" }, { key: "order_date", label: "Order date" },
                      { key: "order_status", label: "Order status" }, { key: "payment_status", label: "Payment status" },
                      { key: "payment_reference", label: "Payment reference" },
                      { key: "merchandise_subtotal", label: "Subtotal", alignRight: true }, { key: "coupon_discount", label: "Discount", alignRight: true },
                      { key: "delivery_fee", label: "Delivery fee", alignRight: true }, { key: "checkout_paystack_fee", label: "Checkout Paystack fee", alignRight: true },
                      { key: "customer_order_total", label: "Customer total", alignRight: true }, { key: "commission_rate_percent", label: "Commission rate %", alignRight: true },
                      { key: "platform_commission", label: "Commission", alignRight: true }, { key: "seller_share", label: "Seller share", alignRight: true },
                      { key: "platform_share", label: "Platform share", alignRight: true }, { key: "payout_status", label: "Payout status" },
                      { key: "payout_id", label: "Payout ID" }, { key: "payout_reference", label: "Transfer reference" },
                      { key: "payout_transfer_fee", label: "Transfer fee", alignRight: true }, { key: "payout_reason", label: "Payout reason" },
                    ]}
                    rows={ledgerExportRows}
                    disabled={ledgerLoading}
                  />
                </div>
                {ledgerLoading ? (
                  <div className="flex items-center justify-center py-8"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>
                ) : ledgerError ? (
                  <div className="py-6 text-center text-sm text-destructive">Failed to load order-level payout records.</div>
                ) : filteredLedger.length === 0 ? (
                  <div className="py-6 text-center text-sm text-muted-foreground">No orders match the selected date range.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader><TableRow>
                        <TableHead>Order / date</TableHead><TableHead>Order / payment</TableHead><TableHead className="text-right">Checkout total</TableHead>
                        <TableHead className="text-right">Paystack fee</TableHead><TableHead className="text-right">Commission</TableHead>
                        <TableHead className="text-right">Seller share</TableHead><TableHead>Payout</TableHead><TableHead>Reason / reference</TableHead>
                      </TableRow></TableHeader>
                      <TableBody>{filteredLedger.map((row) => (
                        <TableRow key={row.commissionId}>
                          <TableCell className="whitespace-nowrap">{row.orderNumber || row.orderId}<div className="text-xs text-muted-foreground">{formatDate(row.orderCreatedAt)}</div></TableCell>
                          <TableCell>{row.orderStatus || "—"}<div className="text-xs text-muted-foreground">{row.paymentStatus || "unknown"} · {row.paymentReference || "no ref"}</div></TableCell>
                          <TableCell className="text-right">{formatCurrency(row.orderTotal || 0)}</TableCell>
                          <TableCell className="text-right">{formatCurrency(row.checkoutProcessingFee || 0)}</TableCell>
                          <TableCell className="text-right">{formatCurrency(row.commissionAmount)}</TableCell>
                          <TableCell className="text-right font-medium">{formatCurrency(row.sellerAmount)}</TableCell>
                          <TableCell className="whitespace-nowrap">{row.payoutStatus.replace(/_/g, " ")}<div className="text-xs text-muted-foreground">{row.payoutId || "No payout ID"}</div></TableCell>
                          <TableCell className="min-w-[220px]">{row.payoutReason}<div className="text-xs text-muted-foreground">{row.payoutReference || "No transfer reference"}</div></TableCell>
                        </TableRow>
                      ))}</TableBody>
                    </Table>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role={user?.role as any} showBackButton>
      <div className="space-y-6 p-4 md:p-6 pb-8">
        <Card className="border-border/70 bg-card text-foreground shadow-sm dark:border-emerald-500/30 dark:bg-[linear-gradient(102deg,rgba(6,78,59,0.46)_0%,rgba(2,6,23,0.97)_48%,rgba(8,47,73,0.56)_100%)] dark:text-white">
          <CardContent className="space-y-5 p-5 md:p-6">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-300/40 dark:bg-emerald-500/15 dark:text-emerald-50">
                    <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                    Seller Payout Operations
                  </Badge>
                  <Badge className="border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-300/40 dark:bg-sky-500/15 dark:text-sky-50">
                    <Sparkles className="mr-1 h-3.5 w-3.5" />
                    Live updates every 15s
                  </Badge>
                </div>
                <h1 className="mt-3 text-2xl font-semibold md:text-3xl">Seller Payouts</h1>
                <p className="mt-2 max-w-3xl text-sm text-muted-foreground dark:text-white/80">
                  Reconcile verified split settlements, queued transfers, pending balances, and payout records in one finance workspace.
                </p>
              </div>

              <div className="flex flex-col items-end gap-2">
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" className="border-border/70 text-foreground hover:bg-muted dark:border-white/30 dark:text-white dark:hover:bg-white/10" onClick={reconcileCommissions} disabled={isReconciling || isRefreshing}>
                    <Sparkles className={`mr-2 h-4 w-4 ${isReconciling ? "animate-spin" : ""}`} />
                    {isReconciling ? "Reconciling..." : "Reconcile Commissions"}
                  </Button>
                  <Button variant="outline" size="sm" className="border-border/70 text-foreground hover:bg-muted dark:border-white/30 dark:text-white dark:hover:bg-white/10" onClick={refreshAll} disabled={isRefreshing}>
                    <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
                    {isRefreshing ? "Refreshing..." : "Refresh"}
                  </Button>
                </div>
                {reconcileResult && (
                  <p className="text-xs text-muted-foreground dark:text-white/70">{reconcileResult}</p>
                )}
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              <Card className="border-border/70 bg-background dark:border-white/20 dark:bg-white/5"><CardContent className="p-4"><div className="flex items-center justify-between"><p className="text-xs text-muted-foreground dark:text-white/70">Total Paid Out</p><DollarSign className="h-4 w-4 text-emerald-600 dark:text-emerald-200" /></div><p className="mt-3 text-2xl font-semibold">{formatCurrency(stats.totalPaid)}</p></CardContent></Card>
              <Card className="border-border/70 bg-background dark:border-white/20 dark:bg-white/5"><CardContent className="p-4"><div className="flex items-center justify-between"><p className="text-xs text-muted-foreground dark:text-white/70">Pending Balance</p><Wallet className="h-4 w-4 text-amber-600 dark:text-amber-200" /></div><p className="mt-3 text-2xl font-semibold">{formatCurrency(stats.totalPending)}</p></CardContent></Card>
              <Card className="border-border/70 bg-background dark:border-white/20 dark:bg-white/5"><CardContent className="p-4"><div className="flex items-center justify-between"><p className="text-xs text-muted-foreground dark:text-white/70">Active Sellers</p><Users className="h-4 w-4 text-sky-600 dark:text-sky-200" /></div><p className="mt-3 text-2xl font-semibold">{stats.activeSellers}</p></CardContent></Card>
              <Card className="border-border/70 bg-background dark:border-white/20 dark:bg-white/5"><CardContent className="p-4"><div className="flex items-center justify-between"><p className="text-xs text-muted-foreground dark:text-white/70">Average Payout</p><TrendingUp className="h-4 w-4 text-fuchsia-600 dark:text-fuchsia-200" /></div><p className="mt-3 text-2xl font-semibold">{formatCurrency(stats.avgPayout)}</p></CardContent></Card>
              <Card className="border-border/70 bg-background dark:border-white/20 dark:bg-white/5"><CardContent className="p-4"><div className="flex items-center justify-between"><p className="text-xs text-muted-foreground dark:text-white/70">Highest Pending Seller</p><Banknote className="h-4 w-4 text-violet-600 dark:text-violet-200" /></div><p className="mt-3 text-base font-semibold">{stats.mostExposedSellerName}</p><p className="mt-1 text-xs text-muted-foreground dark:text-white/70">{formatCurrency(stats.mostExposedSellerAmount)}</p></CardContent></Card>
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <Card className="border-emerald-200/60 bg-emerald-50/70 dark:border-emerald-300/20 dark:bg-emerald-500/10">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted-foreground dark:text-white/70">Verified Paid</p>
                    <CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-200" />
                  </div>
                  <p className="mt-3 text-2xl font-semibold">{formatCurrency(stats.totalPaid)}</p>
                  <p className="mt-1 text-xs text-muted-foreground dark:text-white/70">{stats.verifiedPaidCount} verified payout{stats.verifiedPaidCount === 1 ? "" : "s"}</p>
                </CardContent>
              </Card>
              <Card className="border-sky-200/60 bg-sky-50/70 dark:border-sky-300/20 dark:bg-sky-500/10">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted-foreground dark:text-white/70">Processing Transfer</p>
                    <Loader2 className="h-4 w-4 text-sky-600 dark:text-sky-200" />
                  </div>
                  <p className="mt-3 text-2xl font-semibold">{formatCurrency(stats.processingTransferAmount)}</p>
                  <p className="mt-1 text-xs text-muted-foreground dark:text-white/70">{stats.processingTransferCount} transfer{stats.processingTransferCount === 1 ? "" : "s"} awaiting confirmation</p>
                </CardContent>
              </Card>
              <Card className="border-amber-200/60 bg-amber-50/70 dark:border-amber-300/20 dark:bg-amber-500/10">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted-foreground dark:text-white/70">Awaiting Setup</p>
                    <CreditCard className="h-4 w-4 text-amber-600 dark:text-amber-200" />
                  </div>
                  <p className="mt-3 text-2xl font-semibold">{formatCurrency(stats.awaitingSetupAmount)}</p>
                  <p className="mt-1 text-xs text-muted-foreground dark:text-white/70">{stats.awaitingSetupCount} seller{stats.awaitingSetupCount === 1 ? "" : "s"} blocked by payout setup</p>
                  <p className="mt-2 text-xs text-muted-foreground dark:text-white/70">
                    {stats.awaitingSetupSellerNames.length > 0
                      ? stats.awaitingSetupSellerNames.join(", ")
                      : "No blocked sellers"}
                  </p>
                </CardContent>
              </Card>
              <Card className="border-rose-200/60 bg-rose-50/70 dark:border-rose-300/20 dark:bg-rose-500/10">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted-foreground dark:text-white/70">Audit Required</p>
                    <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-200" />
                  </div>
                  <p className="mt-3 text-2xl font-semibold">{formatCurrency(stats.auditRequiredAmount)}</p>
                  <p className="mt-1 text-xs text-muted-foreground dark:text-white/70">{stats.auditRequiredCount} payout row{stats.auditRequiredCount === 1 ? "" : "s"} need verification</p>
                </CardContent>
              </Card>
            </div>
          </CardContent>
        </Card>

        <PaystackReconciliationPanel />

        <Card>
          <CardHeader>
            <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_auto] 2xl:items-end">
              <div className="min-w-0">
                <CardTitle>Seller Settlement Queue</CardTitle>
              </div>
              <div className="flex w-full min-w-0 flex-col gap-3 2xl:w-auto 2xl:items-end">
                <div className="relative w-full 2xl:max-w-[320px]">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Search sellers by name, email, or phone"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10"
                  />
                </div>
                <Tabs value={queueTab} onValueChange={(value) => setQueueTab(value as FilterTab)} className="w-full">
                  <TabsList className="h-auto w-full flex-wrap justify-start gap-1 2xl:justify-end">
                    <TabsTrigger value="all">All ({tabCounts.all})</TabsTrigger>
                    <TabsTrigger value="pending">Pending ({tabCounts.pending})</TabsTrigger>
                    <TabsTrigger value="processing">Processing ({tabCounts.processing})</TabsTrigger>
                    <TabsTrigger value="completed">Completed ({tabCounts.completed})</TabsTrigger>
                    <TabsTrigger value="verified_paid">Verified Paid ({tabCounts.verified_paid})</TabsTrigger>
                    <TabsTrigger value="audit_required">Audit Required ({tabCounts.audit_required})</TabsTrigger>
                    <TabsTrigger value="missing_setup">Missing Setup ({tabCounts.missing_setup})</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
              <DataExportButtons
                title="Seller payout overview"
                fileName="seller-payout-overview"
                reportType="seller_payout_overview"
                columns={[
                  { key: "seller_id", label: "Seller ID" }, { key: "seller", label: "Seller" },
                  { key: "email", label: "Email" }, { key: "phone", label: "Phone" },
                  { key: "payout_type", label: "Payout type" }, { key: "setup_status", label: "Setup" },
                  { key: "total_paid", label: "Paid", alignRight: true }, { key: "pending_amount", label: "Pending", alignRight: true },
                  { key: "payout_count", label: "Payout count" }, { key: "last_payout_at", label: "Last payout" },
                  { key: "blocked_reason", label: "Reason" },
                ]}
                rows={sellerSummaryExportRows}
                disabled={sellersLoading}
              />
            </div>
          </CardHeader>
          <CardContent>
            {sellersLoading && sellerRows.length === 0 ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : (sellerRows.length === 0 && pendingPayoutRows.length === 0 && (sellersError || pendingPayoutsError)) ? (
              <div className="py-16 text-center text-muted-foreground">
                <XCircle className="mx-auto mb-4 h-12 w-12 text-destructive" />
                <p className="mb-4">Failed to load seller payout data.</p>
                <Button variant="outline" onClick={refreshAll} disabled={isRefreshing}>
                  <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
                  {isRefreshing ? "Retrying..." : "Retry"}
                </Button>
              </div>
            ) : filteredSellers.length === 0 ? (
              <div className="py-16 text-center text-muted-foreground">
                <Users className="mx-auto mb-4 h-12 w-12 opacity-50" />
                <p>No sellers match the current filters.</p>
              </div>
            ) : (
              <>
                <div className="grid gap-4 lg:hidden">
                  {filteredSellers.map((seller) => (
                    <Card key={`mobile-${seller.id}`} className="border-border/70 shadow-sm">
                      <CardContent className="space-y-4 p-4">
                        <div className="flex items-start gap-3">
                          <UserAvatar
                            profileImage={seller.profileImage}
                            name={seller.name}
                            email={seller.email}
                            size="md"
                            className="h-10 w-10 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-medium">{seller.name}</p>
                            <p className="truncate text-sm text-muted-foreground">{seller.email}</p>
                            <p className="text-sm text-muted-foreground">{seller.phone || "No phone number"}</p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Badge variant="outline" className={
                            seller.isApproved
                              ? seller.hasPayoutSetup === false
                                ? "border-transparent bg-transparent text-amber-700 dark:text-amber-300"
                                : "border-transparent bg-transparent text-emerald-700 dark:text-emerald-300"
                              : "border-transparent bg-transparent text-slate-600 dark:text-slate-300"
                          }>
                            {seller.isApproved ? (seller.hasPayoutSetup === false ? "Awaiting Setup" : "Approved") : "Pending"}
                          </Badge>
                          <Badge variant="secondary">{seller.payoutCount} payouts</Badge>
                        </div>

                        {seller.hasPayoutSetup === false && blockedReasonBySellerId.get(seller.id) && (
                          <p className="text-xs text-amber-700 dark:text-amber-200">{blockedReasonBySellerId.get(seller.id)}</p>
                        )}

                        <div className="grid grid-cols-2 gap-3 text-sm">
                          <div className="rounded-xl border border-border/70 bg-background/70 p-3">
                            <p className="text-xs text-muted-foreground">Total Paid</p>
                            <p className="mt-1 font-semibold text-emerald-500">{formatCurrency(seller.totalPaid)}</p>
                          </div>
                          <div className="rounded-xl border border-border/70 bg-background/70 p-3">
                            <p className="text-xs text-muted-foreground">Pending</p>
                            <p className="mt-1 font-semibold text-amber-500">
                              {toNumber(seller.pendingAmount) > 0 ? formatCurrency(seller.pendingAmount) : "—"}
                            </p>
                          </div>
                          <div className="rounded-xl border border-border/70 bg-background/70 p-3">
                            <p className="text-xs text-muted-foreground">Last Payout</p>
                            <p className="mt-1 font-medium">
                              {seller.hasPayoutSetup === false ? "Awaiting Setup" : formatDate(seller.lastPayoutAt)}
                            </p>
                          </div>
                          <div className="rounded-xl border border-border/70 bg-background/70 p-3">
                            <p className="text-xs text-muted-foreground">Payout Type</p>
                            <p className="mt-1 font-medium capitalize">{seller.payoutType?.replace(/_/g, " ") || "Not set"}</p>
                          </div>
                        </div>

                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full"
                          onClick={() => {
                            setSelectedSeller(seller);
                            setHistoryTab("all");
                          }}
                        >
                          <Eye className="mr-1 h-4 w-4" />
                          View Settlement
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>

              <div className="hidden overflow-x-auto lg:block">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40">
                      <TableHead>Seller</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Total Paid</TableHead>
                      <TableHead className="text-right">Pending</TableHead>
                      <TableHead className="text-center">Payouts</TableHead>
                      <TableHead>Last Payout</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredSellers.map((seller) => (
                      <TableRow key={seller.id} className="hover:bg-muted/20">
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <UserAvatar
                              profileImage={seller.profileImage}
                              name={seller.name}
                              email={seller.email}
                              size="md"
                              className="h-10 w-10"
                            />
                            <div>
                              <p className="font-medium">{seller.name}</p>
                              <p className="text-sm text-muted-foreground">{seller.email}</p>
                              <p className="text-sm text-muted-foreground">{seller.phone || "No phone number"}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={
                            seller.isApproved
                              ? seller.hasPayoutSetup === false
                                ? "border-transparent bg-transparent text-amber-700 dark:text-amber-300"
                                : "border-transparent bg-transparent text-emerald-700 dark:text-emerald-300"
                              : "border-transparent bg-transparent text-slate-600 dark:text-slate-300"
                          }>
                            {seller.isApproved ? (seller.hasPayoutSetup === false ? "Awaiting Setup" : "Approved") : "Pending"}
                          </Badge>
                          {seller.hasPayoutSetup === false && blockedReasonBySellerId.get(seller.id) && (
                            <p className="mt-2 max-w-xs text-xs text-amber-700 dark:text-amber-200">
                              {blockedReasonBySellerId.get(seller.id)}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-emerald-500">{formatCurrency(seller.totalPaid)}</TableCell>
                        <TableCell className="text-right">
                          {toNumber(seller.pendingAmount) > 0 ? (
                            <span className="font-semibold text-amber-500">{formatCurrency(seller.pendingAmount)}</span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant="secondary">{seller.payoutCount}</Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {seller.hasPayoutSetup === false ? "Awaiting Setup" : formatDate(seller.lastPayoutAt)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedSeller(seller);
                                setHistoryTab("all");
                              }}
                            >
                              <Eye className="mr-1 h-4 w-4" />
                              View Settlement
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
