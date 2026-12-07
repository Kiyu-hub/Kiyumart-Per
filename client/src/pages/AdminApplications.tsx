import { goBack } from "@/lib/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { MobileSellerShell, Pills, StatusBadge, EmptyState, Spinner, PrimaryButton, SectionLabel, MI, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { PhoneSearch, ListRow, Thumb, Initial, SmallButton, Sheet, TextArea, shortDate } from "@/components/mobile/AdminPhone";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Loader2, Store, Bike, Check, X, ArrowLeft, Eye, MapPin, CreditCard, User,
  Car, AlertTriangle, CalendarClock, Trash2, ZoomIn, ZoomOut, RotateCw, Users, Video, Phone,
} from "lucide-react";
import { queryClient } from "@/lib/queryClient";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { PageLoadingState } from "@/components/ui/loading-state";
import { useJitsiCall } from "@/hooks/useJitsiCall";
import { isFoodStoreType, STORE_KIND_LABELS, type StoreKind } from "@shared/storeTypes";
import { formatBusinessDays, type SellerApplicationExtras } from "@shared/sellerApplication";

interface Application {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  requestedRole?: string | null;
  isApproved: boolean;
  applicationStatus?: "pending" | "interview_scheduled" | "approved" | "rejected";
  rejectionReason?: string | null;
  interviewScheduledAt?: string | null;
  createdAt: string;
  profileImage?: string;
  ghanaCardFront?: string;
  ghanaCardBack?: string;
  nationalIdCard?: string;
  businessAddress?: string;
  riderCity?: string | null;
  riderRegion?: string | null;
  deliveryZoneId?: string | null;
  storeType?: string | null;
  storeTypeMetadata?: Record<string, any> | null;
  storeName?: string;
  storeDescription?: string;
  storeBanner?: string | null;
  // Phone application extras — private, admin-only (WhatsApp, backup, shop setup).
  sellerApplication?: SellerApplicationExtras | null;
  vehicleInfo?: {
    type: string;
    plateNumber?: string;
    license?: string;
    color?: string;
  };
}

export default function AdminApplications() {
  const [location, navigate] = useLocation();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const jitsiCall = useJitsiCall(user?.id || "");
  const [selectedApplication, setSelectedApplication] = useState<Application | null>(null);
  const [viewDetailsOpen, setViewDetailsOpen] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [interviewDateTime, setInterviewDateTime] = useState("");
  const [applicationTab, setApplicationTab] = useState<"pending_sellers" | "pending_riders" | "interview" | "rejected">("pending_sellers");
  const [sellerKind, setSellerKind] = useState<"general" | "food">("general");
  const deepLinkHandledRef = useRef(false);
  const [rotatedImageUrls, setRotatedImageUrls] = useState<Record<string, boolean>>({});
  const [zoomedImage, setZoomedImage] = useState<{ label: string; url: string; rotation: number } | null>(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [zoomRotation, setZoomRotation] = useState(0);
  const { isMobile } = useMobileDevice();
  const [phoneQuery, setPhoneQuery] = useState("");
  const [phoneZoom, setPhoneZoom] = useState<{ label: string; url: string } | null>(null);
  const isTestingPurgeEnabled = (import.meta.env.MODE || "development") !== "production";
  const { isExternalRiderSystemEnabled, hasResolvedSettings } = usePlatformSettings();
  const showInternalRiderFeatures = hasResolvedSettings ? !isExternalRiderSystemEnabled : false;

  const queryParams = useMemo(() => {
    const query = location.includes("?") ? location.split("?")[1] : "";
    const params = new URLSearchParams(query);
    return {
      userId: params.get("userId") || "",
      role: String(params.get("role") || "").toLowerCase(),
    };
  }, [location]);

  const getEffectiveRole = (application: Application): "seller" | "rider" => {
    const requested = String(application.requestedRole || "").toLowerCase();
    if (requested === "seller" || requested === "rider") return requested;
    const current = String(application.role || "").toLowerCase();
    return current === "rider" ? "rider" : "seller";
  };

  const renderImageTile = (label: string, url?: string | null, testId?: string, compact = false) => {
    if (!url) {
      return (
        <div className="rounded-lg border border-dashed p-3 h-[250px] flex flex-col">
          <p className="text-sm font-medium text-muted-foreground mb-1">{label}</p>
          <div className="flex-1 rounded-md border border-dashed border-border/70 bg-background/50 flex items-center justify-center">
            <p className="text-sm text-muted-foreground">N/A</p>
          </div>
        </div>
      );
    }

    const rotateForLandscape = Boolean(rotatedImageUrls[url]);
    const initialRotation = rotateForLandscape ? 90 : 0;
    return (
      <div className="rounded-lg border p-3 bg-muted/30 h-[250px] flex flex-col" data-testid={testId}>
        <p className="text-sm font-medium text-muted-foreground mb-2">{label}</p>
        <div className="rounded-md overflow-hidden border bg-background flex-1 min-h-0 flex items-center justify-center">
          <img
            src={url}
            alt={label}
            className={`object-contain transition-transform duration-150 ${
              compact ? "max-h-[85%] max-w-[85%]" : "max-h-full max-w-full"
            } ${rotateForLandscape ? "rotate-90" : ""}`}
            style={{ imageOrientation: "from-image" as any }}
            onLoad={(event) => {
              const image = event.currentTarget;
              const shouldRotate = /ghana card/i.test(label) && image.naturalHeight > image.naturalWidth;
              setRotatedImageUrls((prev) => {
                if (Boolean(prev[url]) === shouldRotate) return prev;
                return { ...prev, [url]: shouldRotate };
              });
            }}
          />
        </div>
        <div className="mt-2 flex items-center gap-2">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="block min-w-0 flex-1 text-xs text-primary break-all hover:underline truncate"
            title={url}
          >
            {url}
          </a>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 px-3"
            onClick={() => {
              setZoomedImage({ label, url, rotation: initialRotation });
              setZoomScale(1);
              setZoomRotation(initialRotation);
            }}
          >
            <ZoomIn className="h-3.5 w-3.5 mr-1" />
            Zoom Card
          </Button>
        </div>
      </div>
    );
  };

  const formatFieldValue = (value: unknown) => {
    if (value === null || value === undefined) return "N/A";
    if (typeof value === "string" && value.trim().length === 0) return "N/A";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    return String(value);
  };

  const DetailField = ({
    label,
    value,
    fullWidth = false,
    testId,
  }: {
    label: string;
    value: unknown;
    fullWidth?: boolean;
    testId?: string;
  }) => (
    <div className={fullWidth ? "md:col-span-2" : ""} data-testid={testId}>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm leading-6 break-words">{formatFieldValue(value)}</p>
    </div>
  );

  const getApplicationChecklist = (application: Application, role: "seller" | "rider") => {
    const checks = [
      { label: "Full name", ok: Boolean(application.name) },
      { label: "Email", ok: Boolean(application.email) },
      { label: "Phone", ok: Boolean(application.phone) },
      { label: "Business/Contact address", ok: Boolean(application.businessAddress) },
      { label: "Ghana Card number", ok: Boolean(application.nationalIdCard) },
      { label: "Profile photo", ok: Boolean(application.profileImage) },
      { label: "Ghana Card front", ok: Boolean(application.ghanaCardFront) },
      { label: "Ghana Card back", ok: Boolean(application.ghanaCardBack) },
    ];

    if (role === "seller") {
      checks.push(
        { label: "Store name", ok: Boolean(application.storeName) },
        { label: "Store type", ok: Boolean(application.storeType) },
        { label: "Store description", ok: Boolean(application.storeDescription) },
        { label: "Store banner", ok: Boolean(application.storeBanner) },
      );
    } else {
      checks.push(
        { label: "Rider city", ok: Boolean(application.riderCity) },
        { label: "Rider region", ok: Boolean(application.riderRegion) },
        { label: "Vehicle type", ok: Boolean(application.vehicleInfo?.type) },
        { label: "Vehicle plate", ok: Boolean(application.vehicleInfo?.plateNumber) },
        { label: "Driver license", ok: Boolean(application.vehicleInfo?.license) },
      );
    }

    return checks;
  };

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || (user?.role !== "admin" && user?.role !== "super_admin"))) {
      navigate("/auth");
    }
  }, [isAuthenticated, authLoading, user, navigate]);

  const canManageApplications = isAuthenticated && (user?.role === "admin" || user?.role === "super_admin");

  const buildCandidateApiUrls = (path: string): string[] => {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const configuredBase = ((import.meta.env as any).VITE_API_URL || "").trim().replace(/\/$/, "");
    const candidates: string[] = [];

    if (configuredBase) candidates.push(`${configuredBase}${normalizedPath}`);
    candidates.push(normalizedPath);

    if (typeof window !== "undefined") {
      const host = window.location.hostname;
      const isLocal = host === "localhost" || host === "127.0.0.1";
      if (isLocal) {
        candidates.push(`http://localhost:5000${normalizedPath}`);
        candidates.push(`http://127.0.0.1:5000${normalizedPath}`);
        candidates.push(`http://localhost:5001${normalizedPath}`);
        candidates.push(`http://127.0.0.1:5001${normalizedPath}`);
      }
    }

    return Array.from(new Set(candidates));
  };

  const parseErrorPayload = (text: string, statusText: string): string => {
    if (!text?.trim()) return statusText || "Request failed";
    try {
      const parsed = JSON.parse(text);
      return parsed?.error || parsed?.message || text;
    } catch {
      return text;
    }
  };

  const requestJsonWithFallback = async <T,>(
    method: string,
    path: string,
    data?: unknown,
    contextLabel?: string,
  ): Promise<T> => {
    const urls = buildCandidateApiUrls(path);
    let lastNetworkError: Error | null = null;

    for (const url of urls) {
      try {
        const res = await fetch(url, {
          method,
          credentials: "include",
          headers: data ? { "Content-Type": "application/json" } : undefined,
          body: data ? JSON.stringify(data) : undefined,
        });

        const text = await res.text();
        const isHtml = /^\s*<!doctype html/i.test(text) || /^\s*<html/i.test(text);
        if (isHtml) {
          continue;
        }

        if (!res.ok) {
          const backendError = new Error(parseErrorPayload(text, res.statusText));
          (backendError as any).__backendError = true;
          throw backendError;
        }

        if (!text.trim()) {
          return {} as T;
        }

        try {
          return JSON.parse(text) as T;
        } catch {
          throw new Error(`${contextLabel || path}: invalid JSON response from backend.`);
        }
      } catch (error: any) {
        if (error?.__backendError) {
          throw error;
        }
        lastNetworkError = error instanceof Error ? error : new Error(String(error || "Network request failed"));
      }
    }

    if (lastNetworkError) {
      throw new Error(
        `${contextLabel || path}: backend unreachable (${lastNetworkError.message}). Restart backend on port 5000.`,
      );
    }

    throw new Error(
      `${contextLabel || path}: backend returned HTML or was unreachable. Restart backend on port 5000.`,
    );
  };

  const fetchApplications = async (url: string) => {
    const payload = await requestJsonWithFallback<Application[]>("GET", url, undefined, "Applications list");
    return Array.isArray(payload) ? payload : [];
  };

  const { data: pendingSellerApplications = [], isLoading: pendingSellersLoading } = useQuery<Application[]>({
    queryKey: ["/api/users", "seller", "pending"],
    queryFn: async () => fetchApplications("/api/users?role=seller&applicationStatus=pending"),
    enabled: canManageApplications,
  });

  const { data: pendingRiderApplications = [], isLoading: pendingRidersLoading } = useQuery<Application[]>({
    queryKey: ["/api/users", "rider", "pending"],
    queryFn: async () => fetchApplications("/api/users?role=rider&applicationStatus=pending"),
    enabled: canManageApplications && showInternalRiderFeatures,
  });

  const { data: interviewSellerApplications = [], isLoading: interviewSellersLoading } = useQuery<Application[]>({
    queryKey: ["/api/users", "seller", "interview_scheduled"],
    queryFn: async () => fetchApplications("/api/users?role=seller&applicationStatus=interview_scheduled"),
    enabled: canManageApplications,
  });

  const { data: interviewRiderApplications = [], isLoading: interviewRidersLoading } = useQuery<Application[]>({
    queryKey: ["/api/users", "rider", "interview_scheduled"],
    queryFn: async () => fetchApplications("/api/users?role=rider&applicationStatus=interview_scheduled"),
    enabled: canManageApplications && showInternalRiderFeatures,
  });

  const { data: rejectedSellerApplications = [], isLoading: rejectedSellersLoading } = useQuery<Application[]>({
    queryKey: ["/api/users", "seller", "rejected"],
    queryFn: async () => fetchApplications("/api/users?role=seller&applicationStatus=rejected"),
    enabled: canManageApplications,
  });

  const { data: rejectedRiderApplications = [], isLoading: rejectedRidersLoading } = useQuery<Application[]>({
    queryKey: ["/api/users", "rider", "rejected"],
    queryFn: async () => fetchApplications("/api/users?role=rider&applicationStatus=rejected"),
    enabled: canManageApplications && showInternalRiderFeatures,
  });

  const approveApplicationMutation = useMutation({
    mutationFn: async ({ userId }: { userId: string }) => {
      return requestJsonWithFallback("PATCH", `/api/users/${userId}/approve`, {}, "Approve application");
    },
    onSuccess: async () => {
      toast({ title: "Success", description: "Application approved successfully" });
      await queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      await queryClient.invalidateQueries({ queryKey: ["/api/stores"] });
      await queryClient.invalidateQueries({ queryKey: ["/api/stores/my-store"] });
      setViewDetailsOpen(false);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to approve application", variant: "destructive" });
    },
  });

  const rejectApplicationMutation = useMutation({
    mutationFn: async ({ userId, reason }: { userId: string; reason?: string }) => {
      return requestJsonWithFallback("PATCH", `/api/users/${userId}/reject`, { reason }, "Reject application");
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Application rejected" });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      setViewDetailsOpen(false);
      setRejectDialogOpen(false);
      setRejectionReason("");
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to reject application", variant: "destructive" });
    },
  });

  const scheduleInterviewMutation = useMutation({
    mutationFn: async ({ userId, scheduledAt }: { userId: string; scheduledAt: string }) => {
      return requestJsonWithFallback("PATCH", `/api/users/${userId}/interview`, { scheduledAt }, "Schedule interview");
    },
    onSuccess: async () => {
      toast({ title: "Interview Scheduled", description: "The applicant has been moved to the Pending Interview queue." });
      await queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      setScheduleDialogOpen(false);
      setInterviewDateTime("");
      setViewDetailsOpen(false);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to schedule interview", variant: "destructive" });
    },
  });

  const deleteApplicantMutation = useMutation({
    mutationFn: async ({ userId }: { userId: string }) => {
      return requestJsonWithFallback("DELETE", `/api/admin/applications/${userId}`, undefined, "Remove rejected application");
    },
    onSuccess: async () => {
      toast({ title: "Removed", description: "Rejected application removed. User account was not deleted." });
      await queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      setViewDetailsOpen(false);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to delete applicant", variant: "destructive" });
    },
  });

  const purgePendingMutation = useMutation({
    mutationFn: async () => {
      if (!isTestingPurgeEnabled) {
        throw new Error("Clear Pending Queue is disabled in production.");
      }
      try {
        return await requestJsonWithFallback<{ totalFound?: number; clearedApproved?: number; deletedUnapproved?: number; fallback?: boolean }>(
          "POST",
          "/api/admin/applications/purge-pending",
          {},
          "Clear Pending Queue",
        );
      } catch {
        if (!isTestingPurgeEnabled) {
          throw new Error("Clear Pending Queue is disabled in production.");
        }
        const buckets = await Promise.all([
          fetchApplications("/api/users?role=seller&applicationStatus=pending"),
          ...(showInternalRiderFeatures ? [fetchApplications("/api/users?role=rider&applicationStatus=pending")] : []),
          fetchApplications("/api/users?role=seller&applicationStatus=interview_scheduled"),
          ...(showInternalRiderFeatures ? [fetchApplications("/api/users?role=rider&applicationStatus=interview_scheduled")] : []),
        ]);

        const byId = new Map<string, Application>();
        for (const appList of buckets) {
          for (const app of appList) {
            if (app?.id) byId.set(app.id, app);
          }
        }

        let clearedApproved = 0;
        let deletedUnapproved = 0;

        const uniqueApps = Array.from(byId.values());
        for (const app of uniqueApps) {
          if (app.isApproved) {
            await requestJsonWithFallback("PATCH", `/api/users/${app.id}`, {
              requestedRole: null, applicationStatus: "approved",
              rejectionReason: null, interviewScheduledAt: null, interviewScheduledBy: null,
            }, `Clear pending state for ${app.id}`);
            clearedApproved += 1;
          } else {
            await requestJsonWithFallback("DELETE", `/api/users/${app.id}`, undefined, `Delete pending applicant ${app.id}`);
            deletedUnapproved += 1;
          }
        }

        return { totalFound: byId.size, clearedApproved, deletedUnapproved, fallback: true };
      }
    },
    onSuccess: async (data: any) => {
      toast({
        title: "Pending Queue Cleared",
        description: `${data?.fallback ? "[Legacy fallback] " : ""}Found ${data?.totalFound ?? 0}. Cleared ${data?.clearedApproved ?? 0}, deleted ${data?.deletedUnapproved ?? 0}.`,
      });
      await queryClient.invalidateQueries({ queryKey: ["/api/users"] });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to clear pending queue", variant: "destructive" });
    },
  });

  const toDateTimeLocalValue = (value?: string | null) => {
    if (!value) return "";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "";
    const timezoneOffset = parsed.getTimezoneOffset() * 60 * 1000;
    return new Date(parsed.getTime() - timezoneOffset).toISOString().slice(0, 16);
  };

  const openDetails = async (application: Application) => {
    if (!showInternalRiderFeatures && getEffectiveRole(application) === "rider") return;
    setSelectedApplication(application);
    setViewDetailsOpen(true);
    setDetailsLoading(true);
    try {
      const full = await requestJsonWithFallback<Application>("GET", `/api/users/${application.id}`, undefined, "Application details");
      // Keep what the list already had if the details come back incomplete.
      setSelectedApplication(full && (full as any).id === application.id ? { ...application, ...full } : application);
    } catch {
      // Keep list payload as fallback.
    } finally {
      setDetailsLoading(false);
    }
  };

  useEffect(() => {
    if (!showInternalRiderFeatures && applicationTab === "pending_riders") {
      setApplicationTab("pending_sellers");
    }
  }, [applicationTab, showInternalRiderFeatures]);

  useEffect(() => {
    if (queryParams.role === "seller") setApplicationTab("pending_sellers");
    if (showInternalRiderFeatures && queryParams.role === "rider") setApplicationTab("pending_riders");
  }, [queryParams.role, showInternalRiderFeatures]);

  useEffect(() => {
    deepLinkHandledRef.current = false;
  }, [queryParams.userId]);

  useEffect(() => {
    if (!queryParams.userId || deepLinkHandledRef.current) return;

    const allBuckets: Array<{ tab: "pending_sellers" | "pending_riders" | "interview" | "rejected"; items: Application[] }> = [
      { tab: "pending_sellers", items: pendingSellerApplications },
      ...(showInternalRiderFeatures ? [{ tab: "pending_riders" as const, items: pendingRiderApplications }] : []),
      { tab: "interview", items: [...interviewSellerApplications, ...(showInternalRiderFeatures ? interviewRiderApplications : [])] },
      { tab: "rejected", items: [...rejectedSellerApplications, ...(showInternalRiderFeatures ? rejectedRiderApplications : [])] },
    ];

    for (const bucket of allBuckets) {
      const found = bucket.items.find((app) => app.id === queryParams.userId);
      if (found) {
        deepLinkHandledRef.current = true;
        setApplicationTab(bucket.tab);
        openDetails(found);
        return;
      }
    }
  }, [
    queryParams.userId,
    pendingSellerApplications,
    pendingRiderApplications,
    interviewSellerApplications,
    interviewRiderApplications,
    rejectedSellerApplications,
    rejectedRiderApplications,
    showInternalRiderFeatures,
  ]);

  const openRejectDialog = (application: Application) => {
    setSelectedApplication(application);
    setRejectDialogOpen(true);
  };

  const openScheduleDialog = (application: Application) => {
    setSelectedApplication(application);
    const initialDate = toDateTimeLocalValue(application.interviewScheduledAt);
    setInterviewDateTime(initialDate);
    setScheduleDialogOpen(true);
  };

  const handleReject = () => {
    if (selectedApplication) {
      rejectApplicationMutation.mutate({ userId: selectedApplication.id, reason: rejectionReason.trim() || undefined });
    }
  };

  const handleScheduleInterview = () => {
    if (!selectedApplication) return;
    if (!interviewDateTime) {
      toast({ title: "Interview date required", description: "Please select a date and time before scheduling.", variant: "destructive" });
      return;
    }
    scheduleInterviewMutation.mutate({ userId: selectedApplication.id, scheduledAt: interviewDateTime });
  };

  const handleDeleteApplicant = (application: Application) => {
    if (user?.role !== "super_admin") return;
    const confirmed = window.confirm(
      `Remove ${application.name}'s rejected application record from this queue? Their user account will remain active.`,
    );
    if (!confirmed) return;
    deleteApplicantMutation.mutate({ userId: application.id });
  };

  const handlePurgePendingQueue = () => {
    if (user?.role !== "super_admin") return;
    if (!isTestingPurgeEnabled) {
      toast({ title: "Disabled in Production", description: "Clear Pending Queue is available for testing environments only.", variant: "destructive" });
      return;
    }
    const confirmed = window.confirm(`Clear all pending ${showInternalRiderFeatures ? "seller/rider" : "seller"} applications now? This deletes unapproved applicant accounts.`);
    if (!confirmed) return;
    purgePendingMutation.mutate();
  };

  if (authLoading || !isAuthenticated || (user?.role !== "admin" && user?.role !== "super_admin")) {
    return <PageLoadingState title="Loading applications" description="Preparing applicant queues and review actions." />;
  }

  const pendingTotal = pendingSellerApplications.length + (showInternalRiderFeatures ? pendingRiderApplications.length : 0);
  const interviewTotal = interviewSellerApplications.length + (showInternalRiderFeatures ? interviewRiderApplications.length : 0);
  const rejectedTotal = rejectedSellerApplications.length + (showInternalRiderFeatures ? rejectedRiderApplications.length : 0);

  // Split seller applications by business kind so food applicants are never
  // mixed with general-store applicants in the review queue.
  const matchKind = (storeType: string | null | undefined, kind: StoreKind) =>
    kind === "food" ? isFoodStoreType(storeType) : !isFoodStoreType(storeType);
  const filterByKind = (list: Application[]) => list.filter((a) => matchKind(a.storeType, sellerKind));

  const pendingGeneralCount = pendingSellerApplications.filter((a) => !isFoodStoreType(a.storeType)).length;
  const pendingFoodCount = pendingSellerApplications.filter((a) => isFoodStoreType(a.storeType)).length;
  const interviewGeneralCount = interviewSellerApplications.filter((a) => !isFoodStoreType(a.storeType)).length;
  const interviewFoodCount = interviewSellerApplications.filter((a) => isFoodStoreType(a.storeType)).length;
  const rejectedGeneralCount = rejectedSellerApplications.filter((a) => !isFoodStoreType(a.storeType)).length;
  const rejectedFoodCount = rejectedSellerApplications.filter((a) => isFoodStoreType(a.storeType)).length;

  // Phone (approved design, 6 Dec 2026): list with tabs, then one application full screen.
  if (isMobile) {
    const P = sellerPalette();
    const lists: Record<string, Application[]> = {
      pending_sellers: pendingSellerApplications,
      pending_riders: showInternalRiderFeatures ? pendingRiderApplications : [],
      interview: [...interviewSellerApplications, ...(showInternalRiderFeatures ? interviewRiderApplications : [])],
      rejected: [...rejectedSellerApplications, ...(showInternalRiderFeatures ? rejectedRiderApplications : [])],
    };
    const q = phoneQuery.trim().toLowerCase();
    const shown = (lists[applicationTab] || []).filter((a) => !q || `${a.name} ${a.storeName || ""} ${a.phone || ""} ${a.email}`.toLowerCase().includes(q));
    const loading = pendingSellersLoading || interviewSellersLoading || rejectedSellersLoading;
    const ago = (d?: string | null) => (d ? shortDate(d) : "");
    const kv = (k: string, v: ReactNode, last = false) => (v === null || v === undefined || v === "" ? null : (
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "12px 0", borderBottom: last ? "none" : `1px solid ${P.line}`, fontSize: 15 }}>
        <span style={{ color: P.soft, flexShrink: 0 }}>{k}</span><span style={{ textAlign: "right", wordBreak: "break-word" }}>{v}</span>
      </div>
    ));
    const tile = (lbl: string, url?: string | null) => (
      <button type="button" key={lbl} disabled={!url} onClick={() => url && setPhoneZoom({ label: lbl, url })}
        style={{ flex: 1, minWidth: 0, height: 96, borderRadius: 12, border: `1px solid ${P.line}`, background: P.chip, color: P.soft, fontSize: 12.5, fontFamily: "inherit", cursor: url ? "pointer" : "default" }}>
        {url ? `${lbl} · tap to view` : `${lbl} · not sent`}
      </button>
    );

    const a = viewDetailsOpen ? selectedApplication : null;
    if (a) {
      const role = getEffectiveRole(a);
      const checks = getApplicationChecklist(a, role);
      const missing = checks.filter((c) => !c.ok);
      const status = a.applicationStatus === "rejected" ? <StatusBadge tone="no">Not approved</StatusBadge>
        : a.applicationStatus === "interview_scheduled" ? <StatusBadge tone="info">Interview booked</StatusBadge>
        : missing.length ? <StatusBadge tone="wait">Details missing</StatusBadge> : <StatusBadge tone="act">New</StatusBadge>;
      const sa = a.sellerApplication || null;
      return (
        <MobileSellerShell title="Application" testId="m-admin-application" back={() => { setViewDetailsOpen(false); setSelectedApplication(null); }}>
          <div style={{ padding: "4px 24px 0", display: "flex", gap: 14, alignItems: "center" }}>
            {a.profileImage ? <Thumb src={a.profileImage} size={52} round /> : <Initial name={a.storeName || a.name} />}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 18, fontWeight: 700 }}>{role === "seller" ? a.storeName || a.name : a.name}</div>
              <div style={{ fontSize: 13, color: P.soft, marginTop: 2 }}>{role === "seller" ? "Seller" : "Rider"} · applied {ago(a.createdAt)} · {status}</div>
            </div>
          </div>
          {detailsLoading && <Spinner />}
          {a.applicationStatus === "interview_scheduled" && a.interviewScheduledAt && (
            <div style={{ margin: "14px 24px 0", padding: 14, border: `1px solid ${P.line}`, borderRadius: 14, fontSize: 14 }}>
              Interview {new Date(a.interviewScheduledAt).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })}
              <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
                <SmallButton tone="teal" disabled={jitsiCall.isStarting || jitsiCall.inCall} onClick={() => jitsiCall.startCall(a.id, "voice")}>Call</SmallButton>
                <SmallButton tone="teal" disabled={jitsiCall.isStarting || jitsiCall.inCall} onClick={() => jitsiCall.startCall(a.id, "video")}>Video call</SmallButton>
                <SmallButton onClick={() => openScheduleDialog(a)}>Change time</SmallButton>
              </div>
            </div>
          )}
          {a.applicationStatus === "rejected" && a.rejectionReason && (
            <div style={{ margin: "14px 24px 0", fontSize: 14, color: "#B3261E" }}>Reason: {a.rejectionReason}</div>
          )}
          {role === "seller" ? (<>
            <SectionLabel>Shop</SectionLabel>
            {a.storeBanner && <div style={{ margin: "0 24px 6px", height: 110, borderRadius: 16, overflow: "hidden" }}><img src={a.storeBanner} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: sa?.coverPosition || "center" }} /></div>}
            <div style={{ padding: "0 24px" }}>
              {kv("Shop name", a.storeName)}{kv("Shop type", a.storeType ? String(a.storeType).replace(/_/g, " ") : "")}
              {kv("Tagline", sa?.tagline)}{kv("About", a.storeDescription)}{kv("Business days", sa ? formatBusinessDays(sa.businessDays) : "")}
              {kv("Address", a.businessAddress, true)}
            </div>
          </>) : (<>
            <SectionLabel>Rider</SectionLabel>
            <div style={{ padding: "0 24px" }}>
              {kv("City", a.riderCity)}{kv("Region", a.riderRegion)}{kv("Vehicle", a.vehicleInfo?.type)}{kv("Plate", a.vehicleInfo?.plateNumber)}{kv("Licence", a.vehicleInfo?.license, true)}
            </div>
          </>)}
          <SectionLabel>Owner</SectionLabel>
          <div style={{ padding: "0 24px" }}>
            {kv("Full name", a.name)}{kv("Email", a.email)}
            {kv("Phone", a.phone ? <a href={`tel:${a.phone}`} style={{ color: "#00796B" }}>{a.phone}</a> : "")}
            {kv("WhatsApp", sa?.whatsappNumber)}{kv("Backup number", sa?.backupPhone)}{kv("Best way to reach", sa?.preferredContact)}
            {kv("Ghana Card number", a.nationalIdCard ? `${String(a.nationalIdCard).slice(0, 4)}•••••${String(a.nationalIdCard).slice(-2)}` : "", true)}
          </div>
          <SectionLabel>Ghana Card and photo</SectionLabel>
          <div style={{ display: "flex", gap: 10, padding: "0 24px" }}>{tile("Front", a.ghanaCardFront)}{tile("Back", a.ghanaCardBack)}{tile("Photo", a.profileImage)}</div>
          {missing.length > 0 && <div style={{ padding: "12px 24px 0", fontSize: 13, color: P.soft }}>Missing: {missing.map((m) => m.label).join(", ")}</div>}
          {a.applicationStatus !== "rejected" ? (
            <div style={{ padding: "22px 24px 0", display: "flex", flexDirection: "column", gap: 10 }}>
              <PrimaryButton testId="m-app-approve" disabled={approveApplicationMutation.isPending} onClick={() => approveApplicationMutation.mutate({ userId: a.id })}>
                {approveApplicationMutation.isPending ? "Approving…" : "Approve"}
              </PrimaryButton>
              <div style={{ display: "flex", gap: 10 }}>
                {a.applicationStatus !== "interview_scheduled" && <div style={{ flex: 1 }}><PrimaryButton outline onClick={() => openScheduleDialog(a)}>Book interview</PrimaryButton></div>}
                <div style={{ flex: 1 }}><SmallButton tone="danger" onClick={() => openRejectDialog(a)}>Say no</SmallButton></div>
              </div>
            </div>
          ) : user?.role === "super_admin" && (
            <div style={{ padding: "22px 24px 0" }}><SmallButton tone="danger" disabled={deleteApplicantMutation.isPending} onClick={() => handleDeleteApplicant(a)}>Remove from this list</SmallButton></div>
          )}
          <Sheet open={rejectDialogOpen} onClose={() => setRejectDialogOpen(false)} title="Say no to this application">
            <div style={{ fontSize: 14, color: P.soft, marginBottom: 8 }}>The applicant sees this reason and can apply again.</div>
            <TextArea value={rejectionReason} onChange={setRejectionReason} placeholder="e.g. The Ghana Card photo is not clear" />
            <div style={{ marginTop: 12 }}><PrimaryButton disabled={rejectApplicationMutation.isPending} onClick={handleReject}>{rejectApplicationMutation.isPending ? "Saving…" : "Send"}</PrimaryButton></div>
          </Sheet>
          <Sheet open={scheduleDialogOpen} onClose={() => setScheduleDialogOpen(false)} title="Book an interview">
            <div style={{ fontSize: 14, color: P.soft, marginBottom: 8 }}>We'll tell the applicant the time. You call them from this page.</div>
            <input type="datetime-local" value={interviewDateTime} onChange={(e) => setInterviewDateTime(e.target.value)}
              style={{ width: "100%", boxSizing: "border-box", height: 48, borderRadius: 12, border: `1px solid ${P.line}`, padding: "0 12px", fontSize: 16, background: "transparent", color: P.ink, fontFamily: "inherit" }} />
            <div style={{ marginTop: 12 }}><PrimaryButton disabled={scheduleInterviewMutation.isPending} onClick={handleScheduleInterview}>{scheduleInterviewMutation.isPending ? "Saving…" : "Book interview"}</PrimaryButton></div>
          </Sheet>
          {phoneZoom && (
            <div role="dialog" data-fullscreen="" aria-label={phoneZoom.label} onClick={() => setPhoneZoom(null)}
              style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(0,0,0,.92)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 16 }}>
              <img src={phoneZoom.url} alt={phoneZoom.label} style={{ maxWidth: "100%", maxHeight: "80vh", objectFit: "contain" }} />
              <div style={{ color: "#fff", marginTop: 12, fontSize: 14 }}>{phoneZoom.label} · tap to close</div>
            </div>
          )}
        </MobileSellerShell>
      );
    }
    const tabs = [
      { value: "pending_sellers", label: "To review", count: pendingSellerApplications.length },
      ...(showInternalRiderFeatures ? [{ value: "pending_riders", label: "Riders", count: pendingRiderApplications.length }] : []),
      { value: "interview", label: "Interviews", count: interviewTotal },
      { value: "rejected", label: "Not approved", count: rejectedTotal },
    ];
    return (
      <MobileSellerShell title="Applications" testId="m-admin-applications">
        <Pills items={tabs} value={applicationTab} onChange={(v) => setApplicationTab(v as typeof applicationTab)} />
        <PhoneSearch value={phoneQuery} onChange={setPhoneQuery} placeholder="Search by name or phone" />
        {loading ? <Spinner /> : shown.length === 0 ? (
          <EmptyState icon={MI.store} title="Nothing here" text={applicationTab === "interview" ? "No interviews booked." : applicationTab === "rejected" ? "No applications turned down." : "No new applications."} />
        ) : (
          <div style={{ padding: "4px 24px 0" }}>
            {shown.map((app, i) => {
              const role = getEffectiveRole(app);
              const missing = getApplicationChecklist(app, role).some((c) => !c.ok);
              const right = app.applicationStatus === "rejected" ? <StatusBadge tone="no">Not approved</StatusBadge>
                : app.applicationStatus === "interview_scheduled" ? <StatusBadge tone="info">{app.interviewScheduledAt ? shortDate(app.interviewScheduledAt) : "Interview"}</StatusBadge>
                : missing ? <StatusBadge tone="wait">Details missing</StatusBadge> : <StatusBadge tone="act">New</StatusBadge>;
              return (
                <ListRow key={app.id} last={i === shown.length - 1} onClick={() => openDetails(app)} testId={`m-app-${app.id}`}
                  lead={app.profileImage ? <Thumb src={app.profileImage} size={42} round /> : <Initial name={app.storeName || app.name} />}
                  title={role === "seller" ? app.storeName || app.name : app.name}
                  sub={`${role === "seller" ? "Seller" : "Rider"}${app.riderCity || app.businessAddress ? ` · ${(app.riderCity || app.businessAddress || "").split(",").slice(-1)[0].trim()}` : ""} · applied ${ago(app.createdAt)}`}
                  right={right} />
              );
            })}
          </div>
        )}
        {user?.role === "super_admin" && isTestingPurgeEnabled && pendingTotal > 0 && (
          <div style={{ padding: "18px 24px 0" }}><SmallButton tone="danger" onClick={handlePurgePendingQueue}>Clear test queue</SmallButton></div>
        )}
      </MobileSellerShell>
    );
  }

  const SellerKindTabs = () => (
    <div data-fashion-only="hidden" className="!hidden mb-4 flex flex-wrap gap-2" data-testid="seller-kind-tabs">
      <Button
        size="sm"
        variant={sellerKind === "general" ? "default" : "outline"}
        onClick={() => setSellerKind("general")}
        data-testid="seller-kind-general"
      >
        {STORE_KIND_LABELS.general}
      </Button>
      <Button
        size="sm"
        variant={sellerKind === "food" ? "default" : "outline"}
        onClick={() => setSellerKind("food")}
        data-testid="seller-kind-food"
      >
        {STORE_KIND_LABELS.food}
      </Button>
    </div>
  );

  const ApplicationCard = ({
    application,
    type,
    status,
  }: {
    application: Application;
    type: "seller" | "rider";
    status: "pending" | "interview_scheduled" | "rejected";
  }) => {
    const isActionable = status === "pending" || status === "interview_scheduled";
    const effectiveRole = getEffectiveRole(application);
    if (!showInternalRiderFeatures && effectiveRole === "rider") return null;
    const completionChecks = getApplicationChecklist(application, effectiveRole);
    const completedChecks = completionChecks.filter((check) => check.ok).length;
    const roleTone = effectiveRole === "seller"
      ? "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-200"
      : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200";
    const statusTone =
      status === "pending"
        ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200"
        : status === "interview_scheduled"
          ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-200"
          : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-200";
    return (
      <Card className="overflow-hidden border-border/70 bg-card/95 shadow-sm transition-all hover:border-primary/30 hover:shadow-md" data-testid={`card-${type}-${application.id}`}>
        <div className={`h-1 w-full ${effectiveRole === "seller" ? "bg-gradient-to-r from-sky-500/80 to-cyan-400/70" : "bg-gradient-to-r from-amber-500/80 to-orange-400/70"}`} />
        <CardContent className="p-4">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
            <div className="flex min-w-0 flex-1 gap-3">
              <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border ${type === "seller" ? "border-sky-200 bg-sky-50 dark:border-sky-500/20 dark:bg-sky-500/10" : "border-amber-200 bg-amber-50 dark:border-amber-500/20 dark:bg-amber-500/10"}`}>
                {type === "seller" ? (
                  <Store className="h-5 w-5 text-sky-600 dark:text-sky-300" />
                ) : (
                  <Bike className="h-5 w-5 text-amber-600 dark:text-amber-300" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start gap-2">
                  <h3 className="text-base font-semibold" data-testid={`text-name-${application.id}`}>
                    {application.name}
                  </h3>
                  <Badge variant="outline" className={roleTone}>
                    {effectiveRole === "seller" ? "Seller Application" : "Rider Application"}
                  </Badge>
                  <Badge variant="outline" className={statusTone}>
                    {status === "interview_scheduled" ? "Interview Scheduled" : status === "rejected" ? "Rejected" : "Pending Review"}
                  </Badge>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>Applied {new Date(application.createdAt).toLocaleDateString()}</span>
                  <span>Checklist {completedChecks}/{completionChecks.length}</span>
                  {effectiveRole === "seller" && application.storeName ? <span>Store: {application.storeName}</span> : null}
                </div>

                {application.profileImage ? (
                  <div className="mt-3">
                    <img
                      src={application.profileImage}
                      alt="Profile"
                      className="h-14 w-14 rounded-2xl border border-border/70 object-cover"
                    />
                  </div>
                ) : null}

                <div className="mt-2 space-y-1">
                  <p className="flex items-center gap-2 text-sm text-muted-foreground" data-testid={`text-email-${application.id}`}>
                    <span className="font-medium">Email:</span> {application.email}
                  </p>
                  {application.phone ? (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground" data-testid={`text-phone-${application.id}`}>
                      <span className="font-medium">Phone:</span> {application.phone}
                    </p>
                  ) : null}
                  {application.businessAddress ? (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground" data-testid={`text-location-${application.id}`}>
                      <MapPin className="h-3 w-3" />
                      <span className="font-medium">Location:</span> {application.businessAddress}
                    </p>
                  ) : null}
                  {type === "seller" && application.storeName ? (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground" data-testid={`text-store-${application.id}`}>
                      <Store className="h-3 w-3" />
                      <span className="font-medium">Store:</span> {application.storeName}
                    </p>
                  ) : null}
                  {showInternalRiderFeatures && type === "rider" && application.vehicleInfo ? (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground" data-testid={`text-vehicle-${application.id}`}>
                      <Car className="h-3 w-3" />
                      <span className="font-medium">Vehicle:</span> {application.vehicleInfo.type}
                    </p>
                  ) : null}
                  {showInternalRiderFeatures && effectiveRole === "rider" && (application.riderCity || application.riderRegion) ? (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground" data-testid={`text-rider-zone-${application.id}`}>
                      <MapPin className="h-3 w-3" />
                      <span className="font-medium">City/Region:</span> {[application.riderCity, application.riderRegion].filter(Boolean).join(" / ")}
                    </p>
                  ) : null}
                  {status === "interview_scheduled" && application.interviewScheduledAt ? (
                    <p className="flex items-center gap-2 text-sm text-primary" data-testid={`text-interview-${application.id}`}>
                      <CalendarClock className="h-3 w-3" />
                      <span className="font-medium">Interview:</span>{" "}
                      {new Date(application.interviewScheduledAt).toLocaleString()}
                    </p>
                  ) : null}
                  {status === "rejected" && application.rejectionReason ? (
                    <div className="mt-2 rounded border border-destructive/20 bg-destructive/10 p-2">
                      <p className="flex items-center gap-2 text-sm font-medium text-destructive">
                        <AlertTriangle className="h-3 w-3" />
                        Rejection Reason:
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">{application.rejectionReason}</p>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="grid gap-3 xl:min-w-[200px]">
              <div className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-widest text-muted-foreground">Readiness</p>
                  <span className="text-xs font-semibold text-foreground">{completedChecks}/{completionChecks.length}</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-border overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${completedChecks === completionChecks.length ? "bg-emerald-500" : completedChecks >= completionChecks.length * 0.7 ? "bg-amber-500" : "bg-rose-500"}`}
                    style={{ width: `${(completedChecks / completionChecks.length) * 100}%` }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">Required fields filled</p>
              </div>
              <div className="flex flex-col gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => { void openDetails(application); }}
                  data-testid={`button-view-${application.id}`}
                  className="gap-2"
                >
                  <Eye className="h-4 w-4" />
                  View Details
                </Button>
                {isActionable ? (
                  <>
                    {status === "interview_scheduled" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => jitsiCall.startCall(application.id, "voice")}
                        disabled={jitsiCall.isStarting || jitsiCall.inCall}
                        data-testid={`button-interview-voice-${application.id}`}
                        className="gap-2"
                      >
                        <Phone className="h-4 w-4" />
                        Voice call
                      </Button>
                    )}
                    {status === "interview_scheduled" && (
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => jitsiCall.startCall(application.id, "video")}
                        disabled={jitsiCall.isStarting || jitsiCall.inCall}
                        data-testid={`button-interview-call-${application.id}`}
                        className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        {jitsiCall.isStarting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Video className="h-4 w-4" />}
                        Start Interview Call
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openScheduleDialog(application)}
                      disabled={scheduleInterviewMutation.isPending}
                      data-testid={`button-schedule-${application.id}`}
                      className="gap-2"
                    >
                      <CalendarClock className="h-4 w-4" />
                      {status === "interview_scheduled" ? "Reschedule" : "Schedule Interview"}
                    </Button>
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => approveApplicationMutation.mutate({ userId: application.id })}
                      disabled={approveApplicationMutation.isPending}
                      data-testid={`button-approve-${application.id}`}
                      className="gap-2"
                    >
                      <Check className="h-4 w-4" />
                      Approve
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => openRejectDialog(application)}
                      disabled={rejectApplicationMutation.isPending}
                      data-testid={`button-reject-${application.id}`}
                      className="gap-2"
                    >
                      <X className="h-4 w-4" />
                      Reject
                    </Button>
                  </>
                ) : null}
                {status === "rejected" && user?.role === "super_admin" ? (
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleDeleteApplicant(application)}
                    disabled={deleteApplicantMutation.isPending}
                    data-testid={`button-delete-rejected-${application.id}`}
                    className="gap-2"
                  >
                    <Trash2 className="h-4 w-4" />
                    Remove Rejected Application
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <DashboardLayout role={user?.role as any}>
      <div className="space-y-6 p-4 md:p-6 pb-10">

        {/* ── Hero Header ───────────────────────────────────── */}
        <div className="rounded-2xl border border-border/60 bg-card dark:bg-gradient-to-br dark:from-slate-950 dark:via-slate-900 dark:to-primary/40 p-6 shadow-sm dark:shadow-lg dark:text-white">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => goBack()}
                data-testid="button-back"
                className="shrink-0 text-muted-foreground hover:text-foreground hover:bg-muted/60 dark:text-white/70 dark:hover:text-white dark:hover:bg-white/10"
              >
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <Badge className="border-border/60 bg-muted/60 text-foreground text-xs dark:border-white/20 dark:bg-white/10 dark:text-white">
                    <Users className="mr-1.5 h-3.5 w-3.5" />
                    Applications Center
                  </Badge>
                  {pendingTotal > 0 && (
                    <Badge className="border-amber-400/40 bg-amber-100 text-amber-700 animate-pulse text-xs dark:bg-amber-500/20 dark:text-amber-200">
                      {pendingTotal} awaiting review
                    </Badge>
                  )}
                </div>
                <h1 className="text-2xl font-bold md:text-3xl text-foreground dark:text-white" data-testid="heading-applications">
                  Onboarding Queue
                </h1>
                <p className="mt-1 text-sm text-muted-foreground dark:text-white/70">
                  Seller and rider onboarding — ID verification, interview scheduling, and approvals.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isTestingPurgeEnabled && user?.role === "super_admin" && (
                <Button
                  variant="outline"
                  size="sm"
                  className="border-border/60 text-foreground hover:bg-muted/60 dark:border-white/20 dark:text-white dark:hover:bg-white/10"
                  onClick={handlePurgePendingQueue}
                  disabled={purgePendingMutation.isPending}
                >
                  {purgePendingMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Clear Test Queue
                </Button>
              )}
            </div>
          </div>

          {/* Stats row */}
          <div className={`mt-5 grid gap-3 ${showInternalRiderFeatures ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-3"}`}>
            <button
              onClick={() => setApplicationTab("pending_sellers")}
              className={`rounded-xl border p-3 text-left transition-all border-border/60 bg-muted/20 hover:bg-muted/40 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10 ${applicationTab === "pending_sellers" ? "ring-2 ring-primary/30 bg-primary/5 dark:ring-white/30 dark:bg-white/10" : ""}`}
            >
              <div className="flex items-center gap-1.5 text-sky-600 dark:text-sky-300 mb-1.5">
                <Store className="h-4 w-4" /><span className="text-xs font-medium">Pending Sellers</span>
              </div>
              <p className="text-2xl font-bold text-foreground dark:text-white">{pendingSellerApplications.length}</p>
            </button>
            {showInternalRiderFeatures && (
              <button
                onClick={() => setApplicationTab("pending_riders")}
                className={`rounded-xl border p-3 text-left transition-all border-border/60 bg-muted/20 hover:bg-muted/40 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10 ${applicationTab === "pending_riders" ? "ring-2 ring-primary/30 bg-primary/5 dark:ring-white/30 dark:bg-white/10" : ""}`}
              >
                <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-300 mb-1.5">
                  <Bike className="h-4 w-4" /><span className="text-xs font-medium">Pending Riders</span>
                </div>
                <p className="text-2xl font-bold text-foreground dark:text-white">{pendingRiderApplications.length}</p>
              </button>
            )}
            <button
              onClick={() => setApplicationTab("interview")}
              className={`rounded-xl border p-3 text-left transition-all border-border/60 bg-muted/20 hover:bg-muted/40 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10 ${applicationTab === "interview" ? "ring-2 ring-primary/30 bg-primary/5 dark:ring-white/30 dark:bg-white/10" : ""}`}
            >
              <div className="flex items-center gap-1.5 text-blue-600 dark:text-blue-300 mb-1.5">
                <CalendarClock className="h-4 w-4" /><span className="text-xs font-medium">Interviews</span>
              </div>
              <p className="text-2xl font-bold text-foreground dark:text-white">{interviewTotal}</p>
            </button>
            <button
              onClick={() => setApplicationTab("rejected")}
              className={`rounded-xl border p-3 text-left transition-all border-border/60 bg-muted/20 hover:bg-muted/40 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10 ${applicationTab === "rejected" ? "ring-2 ring-primary/30 bg-primary/5 dark:ring-white/30 dark:bg-white/10" : ""}`}
            >
              <div className="flex items-center gap-1.5 text-rose-600 dark:text-rose-300 mb-1.5">
                <X className="h-4 w-4" /><span className="text-xs font-medium">Rejected</span>
              </div>
              <p className="text-2xl font-bold text-foreground dark:text-white">{rejectedTotal}</p>
            </button>
          </div>
        </div>

        {/* ── Application Queue ─────────────────────────────── */}
        <Card className="border-border/70 bg-card/95 shadow-sm">
          <CardContent className="p-4 md:p-5">
            <Tabs
              value={applicationTab}
              onValueChange={(value) => setApplicationTab(value as "pending_sellers" | "pending_riders" | "interview" | "rejected")}
              className="w-full"
            >
              <TabsList
                className={`grid h-auto w-full gap-2 bg-transparent p-0 ${
                  showInternalRiderFeatures ? "grid-cols-1 md:grid-cols-4" : "grid-cols-1 md:grid-cols-3"
                }`}
              >
                <TabsTrigger value="pending_sellers" data-testid="tab-sellers" className="rounded-xl border border-border/70 bg-muted/20 px-4 py-3 data-[state=active]:border-primary/30 data-[state=active]:bg-primary/10">
                  Pending Sellers ({pendingSellerApplications.length})
                </TabsTrigger>
                {showInternalRiderFeatures ? (
                  <TabsTrigger value="pending_riders" data-testid="tab-riders" className="rounded-xl border border-border/70 bg-muted/20 px-4 py-3 data-[state=active]:border-primary/30 data-[state=active]:bg-primary/10">
                    Pending Riders ({pendingRiderApplications.length})
                  </TabsTrigger>
                ) : null}
                <TabsTrigger value="interview" data-testid="tab-interview" className="rounded-xl border border-border/70 bg-muted/20 px-4 py-3 data-[state=active]:border-primary/30 data-[state=active]:bg-primary/10">
                  Interviews ({interviewTotal})
                </TabsTrigger>
                <TabsTrigger value="rejected" data-testid="tab-rejected" className="rounded-xl border border-border/70 bg-muted/20 px-4 py-3 data-[state=active]:border-primary/30 data-[state=active]:bg-primary/10">
                  Rejected ({rejectedTotal})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="pending_sellers" className="mt-6">
                {pendingSellersLoading ? (
                  <div className="flex justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  </div>
                ) : (
                  <>
                    <div className="mb-3 flex items-center gap-3">
                      <SellerKindTabs />
                      <span className="text-xs text-muted-foreground">
                        {sellerKind === "food"
                          ? `${pendingFoodCount} food applicants`
                          : `${pendingGeneralCount} general store applicants`}
                      </span>
                    </div>
                    <div className="grid gap-4 xl:grid-cols-2">
                      {filterByKind(pendingSellerApplications).map((application) => (
                        <ApplicationCard key={application.id} application={application} type="seller" status="pending" />
                      ))}
                      {filterByKind(pendingSellerApplications).length === 0 ? (
                        <div className="col-span-full text-center py-12">
                          <Store className="h-10 w-10 mx-auto text-muted-foreground/20 mb-3" />
                          <p className="text-muted-foreground" data-testid="text-no-sellers">
                            {sellerKind === "food"
                              ? "No pending restaurant or local vendor applications"
                              : "No pending general store applications"}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </>
                )}
              </TabsContent>

              {showInternalRiderFeatures ? (
                <TabsContent value="pending_riders" className="mt-6">
                  {pendingRidersLoading ? (
                    <div className="flex justify-center py-12">
                      <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                  ) : (
                    <div className="grid gap-4 xl:grid-cols-2">
                      {pendingRiderApplications.map((application) => (
                        <ApplicationCard key={application.id} application={application} type="rider" status="pending" />
                      ))}
                      {pendingRiderApplications.length === 0 ? (
                        <div className="col-span-full text-center py-12">
                          <Bike className="h-10 w-10 mx-auto text-muted-foreground/20 mb-3" />
                          <p className="text-muted-foreground" data-testid="text-no-riders">No pending rider applications</p>
                        </div>
                      ) : null}
                    </div>
                  )}
                </TabsContent>
              ) : null}

              <TabsContent value="interview" className="mt-6">
                {interviewSellersLoading || (showInternalRiderFeatures && interviewRidersLoading) ? (
                  <div className="flex justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  </div>
                ) : (
                  <div className="space-y-6">
                    {interviewSellerApplications.length > 0 ? (
                      <div>
                        <h3 className="mb-4 text-lg font-semibold">Seller Interviews</h3>
                        <div className="mb-3 flex items-center gap-3">
                          <SellerKindTabs />
                          <span className="text-xs text-muted-foreground">
                            {sellerKind === "food"
                              ? `${interviewFoodCount} food applicants`
                              : `${interviewGeneralCount} general store applicants`}
                          </span>
                        </div>
                        <div className="grid gap-4 xl:grid-cols-2">
                          {filterByKind(interviewSellerApplications).map((application) => (
                            <ApplicationCard key={application.id} application={application} type="seller" status="interview_scheduled" />
                          ))}
                          {filterByKind(interviewSellerApplications).length === 0 ? (
                            <div className="col-span-full text-center py-8 text-sm text-muted-foreground">
                              No {sellerKind === "food" ? "food" : "general store"} interviews scheduled.
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ) : null}

                    {showInternalRiderFeatures && interviewRiderApplications.length > 0 ? (
                      <div>
                        <h3 className="mb-4 text-lg font-semibold">Rider Interviews</h3>
                        <div className="grid gap-4 xl:grid-cols-2">
                          {interviewRiderApplications.map((application) => (
                            <ApplicationCard key={application.id} application={application} type="rider" status="interview_scheduled" />
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {interviewSellerApplications.length === 0 && (!showInternalRiderFeatures || interviewRiderApplications.length === 0) ? (
                      <div className="text-center py-12">
                        <CalendarClock className="h-10 w-10 mx-auto text-muted-foreground/20 mb-3" />
                        <p className="text-muted-foreground" data-testid="text-no-interviews">No pending interviews</p>
                      </div>
                    ) : null}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="rejected" className="mt-6">
                {rejectedSellersLoading || (showInternalRiderFeatures && rejectedRidersLoading) ? (
                  <div className="flex justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  </div>
                ) : (
                  <div className="space-y-6">
                    {rejectedSellerApplications.length > 0 ? (
                      <div>
                        <h3 className="mb-4 text-lg font-semibold">Rejected Sellers</h3>
                        <div className="mb-3 flex items-center gap-3">
                          <SellerKindTabs />
                          <span className="text-xs text-muted-foreground">
                            {sellerKind === "food"
                              ? `${rejectedFoodCount} food rejections`
                              : `${rejectedGeneralCount} general store rejections`}
                          </span>
                        </div>
                        <div className="grid gap-4 xl:grid-cols-2">
                          {filterByKind(rejectedSellerApplications).map((application) => (
                            <ApplicationCard key={application.id} application={application} type="seller" status="rejected" />
                          ))}
                          {filterByKind(rejectedSellerApplications).length === 0 ? (
                            <div className="col-span-full text-center py-8 text-sm text-muted-foreground">
                              No {sellerKind === "food" ? "food" : "general store"} rejections in this view.
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ) : null}

                    {showInternalRiderFeatures && rejectedRiderApplications.length > 0 ? (
                      <div>
                        <h3 className="mb-4 text-lg font-semibold">Rejected Riders</h3>
                        <div className="grid gap-4 xl:grid-cols-2">
                          {rejectedRiderApplications.map((application) => (
                            <ApplicationCard key={application.id} application={application} type="rider" status="rejected" />
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {rejectedSellerApplications.length === 0 && (!showInternalRiderFeatures || rejectedRiderApplications.length === 0) ? (
                      <div className="text-center py-12">
                        <X className="h-10 w-10 mx-auto text-muted-foreground/20 mb-3" />
                        <p className="text-muted-foreground" data-testid="text-no-rejected">No rejected applications</p>
                      </div>
                    ) : null}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* ── Reject Dialog ──────────────────────────────────── */}
        <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reject Application</DialogTitle>
              <DialogDescription>
                Are you sure you want to reject {selectedApplication?.name}'s application? You can optionally provide a reason.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="reason">Rejection Reason (Optional)</Label>
                <Textarea
                  id="reason"
                  placeholder="e.g., Incomplete documentation, invalid Ghana Card, etc."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="mt-2"
                  rows={4}
                  data-testid="input-rejection-reason"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => { setRejectDialogOpen(false); setRejectionReason(""); }}
                data-testid="button-cancel-reject"
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleReject}
                disabled={rejectApplicationMutation.isPending}
                data-testid="button-confirm-reject"
                className="gap-2"
              >
                {rejectApplicationMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
                Reject Application
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── Schedule Interview Dialog ──────────────────────── */}
        <Dialog open={scheduleDialogOpen} onOpenChange={setScheduleDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Schedule Interview</DialogTitle>
              <DialogDescription>
                Select interview date and time for {selectedApplication?.name}.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="interview-date-time">Interview Date and Time</Label>
                <Input
                  id="interview-date-time"
                  type="datetime-local"
                  value={interviewDateTime}
                  onChange={(e) => setInterviewDateTime(e.target.value)}
                  className="mt-2"
                  data-testid="input-interview-date-time"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => { setScheduleDialogOpen(false); setInterviewDateTime(""); }}
                data-testid="button-cancel-schedule"
              >
                Cancel
              </Button>
              <Button
                onClick={handleScheduleInterview}
                disabled={scheduleInterviewMutation.isPending}
                data-testid="button-confirm-schedule"
                className="gap-2"
              >
                {scheduleInterviewMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarClock className="h-4 w-4" />}
                Schedule Interview
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── Application Details Dialog ─────────────────────── */}
        <Dialog open={viewDetailsOpen} onOpenChange={setViewDetailsOpen}>
          <DialogContent className="w-[98vw] sm:w-[96vw] max-w-6xl h-[88vh] max-h-[88vh] overflow-hidden p-0">
            {selectedApplication && (
              <>
                <div className="relative flex h-full min-h-0 flex-col">
                  <DialogHeader className="shrink-0 border-b bg-muted/20 px-6 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <DialogTitle className="text-2xl flex items-center gap-3">
                          {selectedApplication.profileImage ? (
                            <img
                              src={selectedApplication.profileImage}
                              alt={`${selectedApplication.name || "Applicant"} profile`}
                              className="h-12 w-12 rounded-full object-cover border border-border shrink-0"
                            />
                          ) : (
                            <span className="h-12 w-12 rounded-full border border-border bg-muted/40 flex items-center justify-center shrink-0">
                              <User className="h-6 w-6 text-muted-foreground" />
                            </span>
                          )}
                          <span className={`rounded-full p-2 ${getEffectiveRole(selectedApplication) === "seller" ? "bg-blue-500/10" : "bg-orange-500/10"}`}>
                            {getEffectiveRole(selectedApplication) === "seller" ? (
                              <Store className="h-6 w-6 text-blue-500" />
                            ) : (
                              <Bike className="h-6 w-6 text-orange-500" />
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate">{selectedApplication.name || "Unnamed Applicant"}</span>
                            <span className="block text-sm font-normal text-muted-foreground truncate">
                              {selectedApplication.email || "No email"}
                            </span>
                          </span>
                        </DialogTitle>
                        <DialogDescription className="mt-2">
                          {getEffectiveRole(selectedApplication) === "seller" ? "Seller" : "Delivery"} application profile and verification details
                        </DialogDescription>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <span
                          className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${
                            selectedApplication.applicationStatus === "rejected"
                              ? "border-rose-200 bg-rose-100 text-rose-700"
                              : selectedApplication.applicationStatus === "interview_scheduled"
                                ? "border-blue-200 bg-blue-100 text-blue-700"
                                : selectedApplication.applicationStatus === "approved"
                                  ? "border-emerald-200 bg-emerald-100 text-emerald-700"
                                  : "border-amber-200 bg-amber-100 text-amber-700"
                          }`}
                        >
                          {(selectedApplication.applicationStatus || "pending").replace(/_/g, " ")}
                        </span>
                        <span className="rounded-full border bg-background px-3 py-1 text-xs font-semibold capitalize">
                          {getEffectiveRole(selectedApplication)} application
                        </span>
                      </div>
                    </div>
                  </DialogHeader>

                  <div className="mt-0 flex-1 min-h-0 overflow-y-auto px-6 py-5">
                    <div className="space-y-5">
                      {selectedApplication.applicationStatus === "rejected" && selectedApplication.rejectionReason && (
                        <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4">
                          <div className="flex items-center gap-2 mb-2">
                            <AlertTriangle className="h-5 w-5 text-destructive" />
                            <h3 className="text-lg font-semibold text-destructive">Rejection Reason</h3>
                          </div>
                          <p className="text-sm text-muted-foreground">{selectedApplication.rejectionReason}</p>
                        </div>
                      )}

                      {selectedApplication.applicationStatus === "interview_scheduled" && selectedApplication.interviewScheduledAt && (
                        <div className="bg-primary/10 border border-primary/20 rounded-lg p-4">
                          <div className="flex items-center gap-2 mb-2">
                            <CalendarClock className="h-5 w-5 text-primary" />
                            <h3 className="text-lg font-semibold text-primary">Interview Scheduled</h3>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {new Date(selectedApplication.interviewScheduledAt).toLocaleString()}
                          </p>
                        </div>
                      )}

                      <Card className="p-3">
                        <h3 className="text-base font-semibold mb-2 flex items-center gap-2">
                          <CreditCard className="h-5 w-5" />
                          ID Card Verifications
                        </h3>
                        <p className="text-xs text-muted-foreground mb-3">
                          Use the <span className="font-semibold">Zoom Card</span> button under each image to inspect details clearly.
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {renderImageTile("Ghana Card Front", selectedApplication.ghanaCardFront, "media-card-front", true)}
                          {renderImageTile("Ghana Card Back", selectedApplication.ghanaCardBack, "media-card-back", true)}
                        </div>
                      </Card>

                      <Card className="p-4">
                        <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                          <User className="h-5 w-5" />
                          Personal Information
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <DetailField label="Application ID" value={selectedApplication.id} />
                          <DetailField
                            label="Applied On"
                            value={selectedApplication.createdAt ? new Date(selectedApplication.createdAt).toLocaleString() : "N/A"}
                          />
                          <DetailField label="Full Name" value={selectedApplication.name} />
                          <DetailField label="Email" value={selectedApplication.email} />
                          <DetailField label="Phone" value={selectedApplication.phone} />
                          <DetailField label="Current Account Role" value={selectedApplication.role} />
                          <DetailField label="Requested Role" value={getEffectiveRole(selectedApplication)} />
                          <DetailField label="Ghana Card Number" value={selectedApplication.nationalIdCard} />
                          <DetailField label="Application Status" value={selectedApplication.applicationStatus} />
                          <DetailField label="Delivery Zone ID" value={selectedApplication.deliveryZoneId} />
                          <DetailField label="Address / Location" value={selectedApplication.businessAddress} fullWidth />
                          {showInternalRiderFeatures && getEffectiveRole(selectedApplication) === "rider" && (
                            <>
                              <div>
                                <p className="text-sm font-medium text-muted-foreground">Rider City</p>
                                <p className="text-base">{selectedApplication.riderCity || "N/A"}</p>
                              </div>
                              <div>
                                <p className="text-sm font-medium text-muted-foreground">Rider Region</p>
                                <p className="text-base">{selectedApplication.riderRegion || "N/A"}</p>
                              </div>
                            </>
                          )}
                          {getEffectiveRole(selectedApplication) === "seller" && (
                            <>
                              <div>
                                <p className="text-sm font-medium text-muted-foreground">Store Name</p>
                                <p className="text-base">{selectedApplication.storeName || "N/A"}</p>
                              </div>
                              <div>
                                <p className="text-sm font-medium text-muted-foreground">Store Type</p>
                                <p className="text-base">{selectedApplication.storeType || "N/A"}</p>
                              </div>
                              <div className="md:col-span-2">
                                <p className="text-sm font-medium text-muted-foreground">Store Description</p>
                                <p className="text-base">{selectedApplication.storeDescription || "N/A"}</p>
                              </div>
                              <div className="md:col-span-2">
                                <p className="text-sm font-medium text-muted-foreground">Store Metadata</p>
                                {selectedApplication.storeTypeMetadata && Object.keys(selectedApplication.storeTypeMetadata).length > 0 ? (
                                  <div className="space-y-3">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                      {Object.entries(selectedApplication.storeTypeMetadata).map(([key, value]) => (
                                        <div key={key} className="rounded border p-2 bg-muted/20">
                                          <p className="text-xs uppercase tracking-wide text-muted-foreground">
                                            {key.replace(/([A-Z])/g, " $1").trim()}
                                          </p>
                                          <p className="text-sm break-words">
                                            {Array.isArray(value)
                                              ? value.join(", ")
                                              : typeof value === "object"
                                                ? JSON.stringify(value)
                                                : String(value)}
                                          </p>
                                        </div>
                                      ))}
                                    </div>
                                    <details className="rounded border p-2 bg-muted/10">
                                      <summary className="cursor-pointer text-xs text-muted-foreground">Raw metadata JSON</summary>
                                      <pre className="text-xs mt-2 overflow-x-auto whitespace-pre-wrap">
                                        {JSON.stringify(selectedApplication.storeTypeMetadata, null, 2)}
                                      </pre>
                                    </details>
                                  </div>
                                ) : (
                                  <p className="text-sm text-muted-foreground">N/A</p>
                                )}
                              </div>
                              {selectedApplication.sellerApplication && (
                                <>
                                  <DetailField label="WhatsApp" value={selectedApplication.sellerApplication.whatsappNumber} />
                                  <DetailField label="Backup number" value={selectedApplication.sellerApplication.backupPhone} />
                                  <DetailField label="Best way to reach" value={selectedApplication.sellerApplication.preferredContact} />
                                  <DetailField label="Business days" value={formatBusinessDays(selectedApplication.sellerApplication.businessDays)} />
                                  <DetailField label="Tagline" value={selectedApplication.sellerApplication.tagline} fullWidth />
                                </>
                              )}
                              {(selectedApplication.storeBanner || selectedApplication.sellerApplication?.shopLogo) && (
                                <div className="md:col-span-2" data-testid="application-shop-photos">
                                  <p className="text-sm font-medium text-muted-foreground mb-2">Shop photos</p>
                                  <div className="flex items-end gap-4">
                                    {selectedApplication.storeBanner && (
                                      <a href={selectedApplication.storeBanner} target="_blank" rel="noreferrer" className="block">
                                        <img src={selectedApplication.storeBanner} alt="Shop cover" className="w-28 aspect-[3/4] rounded-xl object-cover border"
                                          style={{ objectPosition: selectedApplication.sellerApplication?.coverPosition || "center" }} />
                                        <span className="text-xs text-muted-foreground">Cover</span>
                                      </a>
                                    )}
                                    {selectedApplication.sellerApplication?.shopLogo && (
                                      <a href={selectedApplication.sellerApplication.shopLogo} target="_blank" rel="noreferrer" className="block">
                                        <img src={selectedApplication.sellerApplication.shopLogo} alt="Shop logo" className="w-20 h-20 rounded-full object-cover border" />
                                        <span className="text-xs text-muted-foreground">Logo</span>
                                      </a>
                                    )}
                                  </div>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </Card>

                      {showInternalRiderFeatures && getEffectiveRole(selectedApplication) === "rider" && (
                        <Card className="p-4">
                          <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                            <Car className="h-5 w-5" />
                            Vehicle Information
                          </h3>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <p className="text-sm font-medium text-muted-foreground">Vehicle Type</p>
                              <p className="text-base capitalize">{selectedApplication.vehicleInfo?.type || "N/A"}</p>
                            </div>
                            <div>
                              <p className="text-sm font-medium text-muted-foreground">Plate Number</p>
                              <p className="text-base">{selectedApplication.vehicleInfo?.plateNumber || "N/A"}</p>
                            </div>
                            <div>
                              <p className="text-sm font-medium text-muted-foreground">License Number</p>
                              <p className="text-base">{selectedApplication.vehicleInfo?.license || "N/A"}</p>
                            </div>
                            <div>
                              <p className="text-sm font-medium text-muted-foreground">Vehicle Color</p>
                              <p className="text-base">{selectedApplication.vehicleInfo?.color || "N/A"}</p>
                            </div>
                          </div>
                        </Card>
                      )}

                      <Card className="p-4">
                        <h3 className="text-lg font-semibold mb-3">Application Completeness</h3>
                        <p className="text-sm text-muted-foreground mb-3">
                          {(() => {
                            const checks = getApplicationChecklist(selectedApplication, getEffectiveRole(selectedApplication));
                            const completed = checks.filter((item) => item.ok).length;
                            return `${completed}/${checks.length} required fields provided`;
                          })()}
                        </p>
                        <div className="space-y-2">
                          {getApplicationChecklist(selectedApplication, getEffectiveRole(selectedApplication)).map((item) => (
                            <div
                              key={item.label}
                              className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                                item.ok
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/80 dark:bg-emerald-900/45 dark:text-emerald-50"
                                  : "border-yellow-200 bg-yellow-50 text-yellow-700 dark:border-yellow-400/80 dark:bg-yellow-900/45 dark:text-yellow-50"
                              }`}
                            >
                              {item.ok ? (
                                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-200" />
                              ) : (
                                <X className="h-4 w-4 text-yellow-600 dark:text-yellow-200" />
                              )}
                              <span>{item.label}</span>
                            </div>
                          ))}
                        </div>
                      </Card>
                    </div>
                  </div>

                  <div className="shrink-0 border-t bg-background px-6 py-4">
                    <div className="flex flex-wrap justify-end gap-3">
                      <Button variant="outline" onClick={() => setViewDetailsOpen(false)} data-testid="button-close-details">
                        Close
                      </Button>
                      {(selectedApplication.applicationStatus === "pending" || selectedApplication.applicationStatus === "interview_scheduled") && (
                        <>
                          <Button
                            variant="destructive"
                            onClick={() => { setViewDetailsOpen(false); openRejectDialog(selectedApplication); }}
                            data-testid="button-reject-details"
                            className="gap-2"
                          >
                            <X className="h-4 w-4" />
                            Reject Application
                          </Button>
                          <Button
                            variant="secondary"
                            onClick={() => { setViewDetailsOpen(false); openScheduleDialog(selectedApplication); }}
                            disabled={scheduleInterviewMutation.isPending}
                            data-testid="button-schedule-details"
                            className="gap-2"
                          >
                            <CalendarClock className="h-4 w-4" />
                            {selectedApplication.applicationStatus === "interview_scheduled" ? "Reschedule Interview" : "Schedule Interview"}
                          </Button>
                          <Button
                            variant="default"
                            onClick={() => approveApplicationMutation.mutate({ userId: selectedApplication.id })}
                            disabled={approveApplicationMutation.isPending}
                            data-testid="button-approve-details"
                            className="gap-2"
                          >
                            {approveApplicationMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                            Approve Application
                          </Button>
                        </>
                      )}
                      {selectedApplication.applicationStatus === "rejected" && user?.role === "super_admin" && (
                        <Button
                          variant="destructive"
                          onClick={() => handleDeleteApplicant(selectedApplication)}
                          disabled={deleteApplicantMutation.isPending}
                          data-testid="button-delete-details"
                          className="gap-2"
                        >
                          <Trash2 className="h-4 w-4" />
                          Remove Rejected Application
                        </Button>
                      )}
                    </div>
                  </div>
                  {detailsLoading && (
                    <div className="absolute inset-0 bg-background/60 backdrop-blur-[1px] flex items-center justify-center">
                      <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    </div>
                  )}
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>

        {/* ── Zoom Image Dialog ──────────────────────────────── */}
        <Dialog
          open={Boolean(zoomedImage)}
          onOpenChange={(open) => {
            if (!open) { setZoomedImage(null); setZoomScale(1); setZoomRotation(0); }
          }}
        >
          <DialogContent className="w-[96vw] max-w-5xl h-[90vh] p-0 overflow-hidden">
            <DialogHeader className="border-b px-6 py-4">
              <DialogTitle>{zoomedImage?.label || "Image Preview"}</DialogTitle>
              <DialogDescription>Use zoom and rotate controls to inspect verification details clearly.</DialogDescription>
            </DialogHeader>
            <div className="flex items-center justify-between gap-2 border-b px-6 py-3">
              <div className="text-sm text-muted-foreground truncate">{zoomedImage?.url || ""}</div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setZoomScale((prev) => Math.max(0.5, Number((prev - 0.25).toFixed(2))))}>
                  <ZoomOut className="h-4 w-4" />
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setZoomScale(1)}>100%</Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setZoomScale((prev) => Math.min(4, Number((prev + 0.25).toFixed(2))))}>
                  <ZoomIn className="h-4 w-4" />
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setZoomRotation((prev) => (prev + 90) % 360)}>
                  <RotateCw className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="h-full overflow-auto bg-black/80 p-4">
              {zoomedImage && (
                <div className="flex min-h-full items-center justify-center">
                  <img
                    src={zoomedImage.url}
                    alt={zoomedImage.label}
                    className="max-w-none"
                    style={{
                      transform: `scale(${zoomScale}) rotate(${zoomRotation}deg)`,
                      transformOrigin: "center center",
                      imageOrientation: "from-image" as any,
                    }}
                  />
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>

      </div>
    </DashboardLayout>
  );
}
