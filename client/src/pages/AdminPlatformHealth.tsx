import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { MobileSellerShell, EmptyState, Spinner, SectionLabel, MI, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { ghs } from "@/components/mobile/AdminPhone";
import { useEffect, useRef, useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Activity, Database, Wifi, Users, CreditCard, AlertTriangle, CheckCircle2, Clock, Server, Cpu, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

interface HealthData {
  timestamp: string;
  email?: { providers: string[]; lastSuccessAt: string | null; lastProvider: string | null; lastError: string | null; lastErrorAt: string | null };
  uptime: { seconds: number; days: number; hours: number; minutes: number; label: string };
  database: { status: string; latencyMs: number };
  sockets: { activeConnections: number };
  sessions: { activeAccounts: number };
  payments: { last24hTotal: number; successful: number; failed: number; totalRevenue24h: number };
  errors: { criticalLast24h: number; monitoringAvailable: boolean };
  nodeVersion: string;
  memoryMb: number;
  server?: {
    environment: string;
    platform: string;
    instanceId: string | null;
    region: string | null;
    gitBranch: string | null;
    gitCommit: string | null;
    heapUsedMb: number;
    heapTotalMb: number;
    systemMemoryMb: number;
    systemFreeMemoryMb: number;
  };
  render?: {
    publicEndpoint: {
      configured: boolean;
      status: string;
      latencyMs: number | null;
      httpStatus?: number;
      error?: string;
      database?: string | null;
      databaseLatency?: string | null;
    };
    management: {
      configured: boolean;
      status: string;
      serviceId: string | null;
      service: { name: string | null; type: string | null; status: string; region: string | null; url: string | null } | null;
      latestDeploy: { id: string | null; status: string | null; createdAt: string | null; finishedAt: string | null; commit: string | null; message: string | null } | null;
      error?: string | null;
    };
  };
}

function StatusDot({ ok }: { ok: boolean }) {
  return <span className={`inline-block h-2 w-2 rounded-full ${ok ? "bg-emerald-500" : "bg-destructive"}`} />;
}

function MetricCard({
  icon: Icon,
  label,
  value,
  sub,
  status,
  className,
}: {
  icon: React.ElementType;
  label: string;
  value: string | number;
  sub?: string;
  status?: "ok" | "warn" | "error";
  className?: string;
}) {
  return (
    <Card className={cn("border-border/70", className)}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1">{label}</p>
            <p className="text-2xl font-bold truncate">{value}</p>
            {sub && <p className="text-xs text-muted-foreground mt-0.5 truncate">{sub}</p>}
          </div>
          <div className={cn(
            "flex h-10 w-10 items-center justify-center rounded-xl shrink-0",
            status === "error" ? "bg-destructive/10 text-destructive" :
            status === "warn" ? "bg-amber-500/10 text-amber-600" :
            "bg-primary/10 text-primary"
          )}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
        {status && (
          <div className="mt-3 flex items-center gap-1.5">
            <StatusDot ok={status === "ok"} />
            <span className={`text-xs font-medium ${status === "ok" ? "text-emerald-600" : status === "warn" ? "text-amber-600" : "text-destructive"}`}>
              {status === "ok" ? "Healthy" : status === "warn" ? "Warning" : "Critical"}
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function emailText(email: any, txt: (t: string, c: string) => ReactNode) {
  if (!email) return "Not checked";
  const names: Record<string, string> = { brevo: "Brevo", resend: "Resend", smtp: "SMTP" };
  const list = (email.providers || []).map((p: string) => names[p] || p).join(", ");
  if (!list) return txt("Not set up", "#B3261E");
  const failedLast = email.lastErrorAt && (!email.lastSuccessAt || email.lastErrorAt > email.lastSuccessAt);
  if (failedLast) return txt(`Failing (${list})`, "#B3261E");
  if (email.lastSuccessAt) return txt(`Working · via ${names[email.lastProvider] || email.lastProvider}`, "#1E7E34");
  return `Set up: ${list}`;
}

export default function AdminPlatformHealth() {
  const { user } = useAuth();
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const { isMobile } = useMobileDevice();

  const { data, isLoading, isFetching, refetch } = useQuery<HealthData>({
    queryKey: ["/api/admin/platform-health"],
    queryFn: async () => {
      const r = await fetch("/api/admin/platform-health", { credentials: "include" });
      if (!r.ok) throw new Error("Failed to fetch health data");
      return r.json();
    },
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    staleTime: 25_000,
  });

  useEffect(() => {
    if (data) setLastUpdated(new Date());
  }, [data]);

  const dbOk = data?.database?.status === "healthy";
  const dbLatency = data?.database?.latencyMs ?? 0;
  const latencyStatus = dbLatency < 100 ? "ok" : dbLatency < 500 ? "warn" : "error";
  const paymentSuccessRate = data
    ? (data?.payments?.last24hTotal ?? 0) > 0
      ? Math.round(((data?.payments?.successful ?? 0) / (data?.payments?.last24hTotal || 1)) * 100)
      : 100
    : 0;
  const criticalErrors = data?.errors?.criticalLast24h ?? 0;
  const renderStatus = [
    data?.render?.publicEndpoint?.status,
    data?.render?.management?.status,
  ];
  const renderProblem = renderStatus.some((status) => status && ["error", "degraded", "suspended"].includes(status));
  const renderSummary = data?.render?.management?.configured
    ? data.render.management.service?.status || data.render.management.status
    : data?.render?.publicEndpoint?.configured
      ? data.render.publicEndpoint.status
      : "not configured";

  // Email sending: shown on phone and desktop with a test button.
  const [testState, setTestState] = useState<string | null>(null);
  const sendTestEmail = async () => {
    setTestState("Sending…");
    try {
      const r = await fetch("/api/admin/platform-health/test-email", { method: "POST", credentials: "include" });
      const j = await r.json().catch(() => ({}));
      setTestState(r.ok ? `Sent to ${j.to} via ${j.provider}. Check your inbox.` : `Failed: ${j.error || r.status}`);
      void refetch();
    } catch (e: any) { setTestState(`Failed: ${e?.message || "network"}`); }
  };
  const testEmailButton = (
    <div>
      <button type="button" onClick={sendTestEmail} className="h-9 rounded-full border border-border px-4 text-sm font-semibold" data-testid="button-test-email">Send me a test email</button>
      {testState && <p className="mt-2 text-sm text-muted-foreground" data-testid="text-test-email">{testState}</p>}
    </div>
  );

  // Phone (approved design, 6 Dec 2026): one status line, systems, today's payments.
  if (isMobile) {
    const P = sellerPalette();
    const allOk = !!data && dbOk && criticalErrors === 0 && !renderProblem;
    const row = (k: string, v: ReactNode, last = false) => (
      <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "12px 0", borderBottom: last ? "none" : `1px solid ${P.line}`, fontSize: 15 }}>
        <span style={{ color: P.soft, flexShrink: 0 }}>{k}</span><span style={{ minWidth: 0, textAlign: "right", overflowWrap: "anywhere" }}>{v}</span>
      </div>
    );
    const txt = (t: string, c: string) => <span style={{ fontWeight: 700, color: c }}>{t}</span>;
    return (
      <MobileSellerShell title="Platform health" testId="m-admin-health"
        right={<button type="button" onClick={() => refetch()} disabled={isFetching} style={{ border: "none", background: "transparent", color: "#00796B", fontSize: 14, fontWeight: 600, padding: "0 8px", cursor: "pointer", fontFamily: "inherit" }}>{isFetching ? "…" : "Refresh"}</button>}>
        {isLoading ? <Spinner /> : !data ? <EmptyState icon={MI.settings} title="Couldn't check the platform" text="Try Refresh in a moment." /> : (<>
          <div style={{ margin: "8px 24px 0", padding: 16, border: `1px solid ${P.line}`, borderRadius: 16 }}>
            {allOk ? txt("Everything is working", "#1E7E34") : txt("Something needs attention", "#B3261E")}
            <div style={{ fontSize: 13, color: P.soft, marginTop: 4 }}>Checked {lastUpdated ? lastUpdated.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true }) : "now"} · updates every 30 seconds</div>
          </div>
          <SectionLabel>Systems</SectionLabel>
          <div style={{ padding: "0 24px" }}>
            {row("Database", dbOk ? txt(`Working · ${dbLatency} ms`, latencyStatus === "error" ? "#B3261E" : latencyStatus === "warn" ? "#B25E00" : "#1E7E34") : txt("Not working", "#B3261E"))}
            {row("Live updates", `${data.sockets?.activeConnections ?? 0} connected`)}
            {row("Active accounts", (data.sessions?.activeAccounts ?? 0).toLocaleString())}
            {row("Server running for", data.uptime?.label || "")}
            {row("App memory (RSS)", `${data.memoryMb ?? 0} MB`)}
            {row("Node heap", `${data.server?.heapUsedMb ?? 0} / ${data.server?.heapTotalMb ?? 0} MB`)}
            {row("Host memory", data.server?.systemMemoryMb ? `${data.server.systemFreeMemoryMb} MB free of ${data.server.systemMemoryMb} MB` : "Not reported")}
            {row("Runtime", `Node ${data.nodeVersion} · ${data.server?.environment || "unknown"}`)}
            {row("Server platform", data.server?.platform || "Not reported")}
            {row("Render public endpoint", data.render?.publicEndpoint?.configured
              ? txt(`${data.render.publicEndpoint.status}${data.render.publicEndpoint.latencyMs === null ? "" : ` · ${data.render.publicEndpoint.latencyMs} ms`}`, data.render.publicEndpoint.status === "healthy" ? "#1E7E34" : "#B3261E")
              : "Not configured")}
            {row("Render endpoint database", [data.render?.publicEndpoint?.database, data.render?.publicEndpoint?.databaseLatency].filter(Boolean).join(" · ") || "Not reported")}
            {row("Render service", txt(renderSummary, renderProblem ? "#B3261E" : "#1E7E34"))}
            {row("Render service name", data.render?.management?.service?.name || "Not reported")}
            {row("Render service ID", data.render?.management?.serviceId || "Not configured")}
            {row("Render service URL", data.render?.management?.service?.url || "Not reported")}
            {row("Latest deploy", [data.render?.management?.latestDeploy?.status, data.render?.management?.latestDeploy?.createdAt ? new Date(data.render.management.latestDeploy.createdAt).toLocaleString() : null, data.render?.management?.latestDeploy?.id].filter(Boolean).join(" · ") || "Not available")}
            {row("Deploy commit", data.render?.management?.latestDeploy?.commit?.slice(0, 8) || "Not reported")}
            {data.render?.management?.latestDeploy?.message && row("Deploy message", data.render.management.latestDeploy.message)}
            {row("Region / instance", [data.server?.region, data.server?.instanceId].filter(Boolean).join(" · ") || "Not reported")}
            {row("Build", [data.server?.gitBranch, data.server?.gitCommit?.slice(0, 8)].filter(Boolean).join(" · ") || "Not reported")}
            {data.render?.management?.error && row("Render API detail", data.render.management.error)}
            {data.render?.publicEndpoint?.error && row("Public endpoint detail", data.render.publicEndpoint.error)}
            {row("Serious errors today", criticalErrors > 0 ? txt(String(criticalErrors), "#B3261E") : "0")}
            {row("Emails (sign-up codes)", emailText(data.email, txt))}
            <div style={{ padding: "4px 0 6px" }}>{testEmailButton}</div>
          </div>
          <SectionLabel>Payments, last 24 hours</SectionLabel>
          <div style={{ padding: "0 24px" }}>
            {row("Tried", String(data.payments?.last24hTotal ?? 0))}
            {row("Went through", `${data.payments?.successful ?? 0} (${paymentSuccessRate}%)`)}
            {row("Failed", (data.payments?.failed ?? 0) > 0 ? txt(String(data.payments.failed), "#B3261E") : "0")}
            {row("Money in", ghs(data.payments?.totalRevenue24h ?? 0), true)}
          </div>
        </>)}
      </MobileSellerShell>
    );
  }

  return (
    <DashboardLayout role={user?.role === "super_admin" ? "super_admin" : "admin"}>
      <div className="p-4 md:p-6 lg:p-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Activity className="h-6 w-6 text-primary" />
              Platform Health
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Live infrastructure and system metrics — refreshes every 30s
            </p>
          </div>
          <div className="flex items-center gap-3">
            {lastUpdated && (
              <span className="text-xs text-muted-foreground">
                Updated {lastUpdated.toLocaleTimeString()}
              </span>
            )}
            <button
              onClick={() => refetch()}
              disabled={isFetching}
              className="flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm hover:bg-muted transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <>
            {/* Overall status banner */}
            <Card className={cn(
              "border-2",
              !dbOk || criticalErrors > 0 || renderProblem
                ? "border-destructive/40 bg-destructive/5"
                : "border-emerald-500/40 bg-emerald-500/5"
            )}>
              <CardContent className="p-4 flex items-center gap-3">
                {(!dbOk || criticalErrors > 0 || renderProblem) ? (
                  <AlertTriangle className="h-5 w-5 text-destructive shrink-0" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
                )}
                <div>
                  <p className="font-semibold text-sm">
                    {(!dbOk || criticalErrors > 0 || renderProblem) ? "Platform Issues Detected" : "All Systems Operational"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {data?.uptime?.label ? `Uptime: ${data.uptime.label}` : ""}
                    {data?.timestamp ? ` · Last checked: ${new Date(data.timestamp).toLocaleTimeString()}` : ""}
                    {` · Render: ${renderSummary}`}
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Core metrics grid */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                icon={Database}
                label="Database"
                value={dbOk ? "Connected" : "Error"}
                sub={`${dbLatency}ms response time`}
                status={dbOk ? latencyStatus : "error"}
              />
              <MetricCard
                icon={Wifi}
                label="Active Socket Connections"
                value={data?.sockets?.activeConnections ?? 0}
                sub="Real-time WebSocket clients"
                status="ok"
              />
              <MetricCard
                icon={Users}
                label="Active Accounts"
                value={data?.sessions?.activeAccounts ?? 0}
                sub="Enabled user accounts"
                status={data ? "ok" : "ok"}
              />
              <MetricCard
                icon={Clock}
                label="Server Uptime"
                value={data?.uptime?.label ?? "—"}
                sub={`Node.js ${data?.nodeVersion ?? ""}`}
                status="ok"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                icon={CreditCard}
                label="Payments (Last 24h)"
                value={data?.payments?.last24hTotal ?? 0}
                sub={`${data?.payments?.successful ?? 0} succeeded · ${data?.payments?.failed ?? 0} failed`}
                status={
                  data?.payments?.failed && data.payments.failed > 0 && paymentSuccessRate < 90 ? "warn" :
                  data?.payments?.failed && data.payments.failed > 5 ? "error" : "ok"
                }
              />
              <MetricCard
                icon={CreditCard}
                label="Revenue (Last 24h)"
                value={`GHS ${(data?.payments?.totalRevenue24h ?? 0).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                sub={`${paymentSuccessRate}% payment success rate`}
                status="ok"
              />
              <MetricCard
                icon={AlertTriangle}
                label="Critical Errors (24h)"
                value={criticalErrors}
                sub={data?.errors?.monitoringAvailable ? "From system activity log" : "Activity log unavailable"}
                status={criticalErrors === 0 ? "ok" : criticalErrors < 5 ? "warn" : "error"}
              />
              <MetricCard
                icon={Cpu}
                label="Memory Usage"
                value={`${data?.memoryMb ?? 0} MB`}
                sub="RSS (resident set size)"
                status={
                  (data?.memoryMb ?? 0) < 256 ? "ok" :
                  (data?.memoryMb ?? 0) < 512 ? "warn" : "error"
                }
              />
            </div>

            <Card className="border-border/70">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2"><Server className="h-4 w-4" /> Render & Server Runtime</CardTitle>
                <CardDescription>Live Render public health check and server build/runtime details</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {[
                    { label: "Render public endpoint", value: data?.render?.publicEndpoint?.configured
                      ? `${data.render.publicEndpoint.status}${data.render.publicEndpoint.latencyMs === null ? "" : ` · ${data.render.publicEndpoint.latencyMs} ms`}`
                      : "Not configured", ok: !data?.render?.publicEndpoint?.configured || data.render.publicEndpoint.status === "healthy" },
                    { label: "Render endpoint database", value: [data?.render?.publicEndpoint?.database, data?.render?.publicEndpoint?.databaseLatency].filter(Boolean).join(" · ") || "Not reported", ok: data?.render?.publicEndpoint?.database !== "disconnected" },
                    { label: "Render service", value: renderSummary, ok: !data?.render?.management?.configured || !renderProblem },
                    { label: "Render service name / type", value: [data?.render?.management?.service?.name, data?.render?.management?.service?.type].filter(Boolean).join(" · ") || "Not reported", ok: true },
                    { label: "Render service ID", value: data?.render?.management?.serviceId || "Not configured", ok: true },
                    { label: "Render service URL", value: data?.render?.management?.service?.url || "Not reported", ok: true },
                    { label: "Latest Render deploy", value: [data?.render?.management?.latestDeploy?.status, data?.render?.management?.latestDeploy?.createdAt ? new Date(data.render.management.latestDeploy.createdAt).toLocaleString() : null, data?.render?.management?.latestDeploy?.id].filter(Boolean).join(" · ") || "Not reported", ok: !data?.render?.management?.configured || Boolean(data.render.management.latestDeploy) },
                    { label: "Render deploy commit / message", value: [data?.render?.management?.latestDeploy?.commit?.slice(0, 8), data?.render?.management?.latestDeploy?.message].filter(Boolean).join(" · ") || "Not reported", ok: true },
                    { label: "Server region / instance", value: [data?.server?.region, data?.server?.instanceId].filter(Boolean).join(" · ") || "Not reported", ok: true },
                    { label: "Runtime / platform / branch", value: [`Node ${data?.nodeVersion || "—"}`, data?.server?.platform, data?.server?.gitBranch].filter(Boolean).join(" · "), ok: true },
                    { label: "Heap / host memory", value: `${data?.server?.heapUsedMb ?? 0} / ${data?.server?.heapTotalMb ?? 0} MB heap · ${data?.server?.systemFreeMemoryMb ?? 0} MB free host`, ok: (data?.server?.systemFreeMemoryMb ?? 0) > 128 },
                  ].map(({ label, value, ok }) => (
                    <div key={label} className="rounded-lg border border-border/60 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <StatusDot ok={ok} />
                        <span className="text-xs text-muted-foreground">{label}</span>
                      </div>
                      <p className="mt-2 break-words text-sm font-medium">{value}</p>
                    </div>
                  ))}
                </div>
                {(data?.render?.management?.error || data?.render?.publicEndpoint?.error) && (
                  <p className="mt-3 break-words text-xs text-muted-foreground">
                    {data.render.management.error || data.render.publicEndpoint.error}
                  </p>
                )}
                {!data?.render?.management?.configured && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Render service/deploy details require RENDER_API_KEY and RENDER_SERVICE_ID on the backend. The public health check remains available when RENDER_EXTERNAL_URL is set.
                  </p>
                )}
              </CardContent>
            </Card>

            <div className="rounded-xl border border-border p-4" data-testid="card-email-health">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Emails (sign-up codes, password resets)</p>
                  <p className="mt-1 text-sm">{emailText(data?.email, (t, c) => <span style={{ color: c, fontWeight: 700 }}>{t}</span>)}</p>
                  {data?.email?.lastError && data.email.lastErrorAt && (!data.email.lastSuccessAt || data.email.lastErrorAt > data.email.lastSuccessAt) && (
                    <p className="mt-1 max-w-3xl break-words text-xs text-muted-foreground">Last problem: {data.email.lastError}</p>
                  )}
                </div>
                {testEmailButton}
              </div>
            </div>

            {/* Payment breakdown */}
            <Card className="border-border/70">
              <CardHeader>
                <CardTitle className="text-base">Payment Activity — Last 24 Hours</CardTitle>
                <CardDescription>All payment events processed by the platform</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border bg-muted/30 p-4 text-center">
                    <p className="text-3xl font-bold text-emerald-600">{data?.payments?.successful ?? 0}</p>
                    <p className="text-sm text-muted-foreground mt-1">Successful</p>
                  </div>
                  <div className="rounded-xl border bg-muted/30 p-4 text-center">
                    <p className="text-3xl font-bold text-destructive">{data?.payments?.failed ?? 0}</p>
                    <p className="text-sm text-muted-foreground mt-1">Failed</p>
                  </div>
                  <div className="rounded-xl border bg-muted/30 p-4 text-center">
                    <p className="text-3xl font-bold">{data?.payments?.last24hTotal ?? 0}</p>
                    <p className="text-sm text-muted-foreground mt-1">Total Attempts</p>
                  </div>
                </div>
                <div className="mt-4 h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all"
                    style={{ width: `${paymentSuccessRate}%` }}
                  />
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">{paymentSuccessRate}% payment success rate</p>
              </CardContent>
            </Card>

            {/* DB health detail */}
            <Card className="border-border/70">
              <CardHeader>
                <CardTitle className="text-base">Infrastructure Detail</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    { label: "Database Status", value: data?.database?.status ?? "—", ok: dbOk },
                    { label: "DB Response Time", value: `${data?.database?.latencyMs ?? 0}ms`, ok: dbLatency < 300 },
                    { label: "Socket.IO Connections", value: String(data?.sockets?.activeConnections ?? 0), ok: true },
                    { label: "Node.js Version", value: data?.nodeVersion ?? "—", ok: true },
                    { label: "Process Memory (RSS)", value: `${data?.memoryMb ?? 0} MB`, ok: (data?.memoryMb ?? 0) < 512 },
                    { label: "Server Uptime", value: data?.uptime?.label ?? "—", ok: true },
                  ].map(({ label, value, ok }) => (
                    <div key={label} className="flex items-center justify-between rounded-lg border border-border/60 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <StatusDot ok={ok} />
                        <span className="text-sm text-muted-foreground">{label}</span>
                      </div>
                      <span className="text-sm font-medium">{value}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
