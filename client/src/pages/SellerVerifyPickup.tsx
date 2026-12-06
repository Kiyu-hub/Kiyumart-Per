/**
 * Verify pickup (sellers): scan the buyer's QR code or type their 6-digit
 * pickup code. The code finds the order among this seller's packed "Pick up at
 * the shop" orders and completes it straight away — no need to open the order.
 * Below: pickup orders that are packed and waiting for the buyer.
 */
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import type { Html5Qrcode } from "html5-qrcode";
import { afterLayout, cameraErrorMessage, createQrScanner, startQrCamera, stopQrCamera } from "@/lib/qrCamera";
import { Camera, CameraOff, CheckCircle2, PackageCheck, QrCode, XCircle } from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { useAuth } from "@/lib/auth";
import { fetchApiJson, queryClient } from "@/lib/queryClient";
import { displayOrderNumber } from "@/lib/orderNumber";
import { StatRow } from "@/components/mobile/AdminPhone";
import { MobileSellerShell, SectionLabel, StatusBadge, Spinner, Ico, MTEAL, MF, sellerPalette, shortWhen } from "@/components/mobile/MobileSellerShell";

type WaitingOrder = { id: string; orderNumber: string; createdAt?: string; status: string; paymentStatus?: string; deliveryMethod?: string; deliveryZoneId?: string | null; total?: string; buyerName?: string | null; storeName?: string | null };
type Verified = { id: string; orderNumber: string; createdAt?: string; total?: string; items: { productName: string; quantity: number }[] };

const SCANNER_ID = "seller-verify-pickup-reader";
const money = (v?: string) => `GH₵${(Number(v) || 0).toFixed(2)}`;

async function postVerify(endpoint: string, payload: { qrCode?: string; otp?: string }): Promise<Verified> {
  const res = await fetch(endpoint, {
    method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || "We couldn't verify this pickup.");
  return data.order as Verified;
}

export default function SellerVerifyPickup() {
  return <VerifyPickupView staff={false} />;
}

/**
 * Shared page: sellers (their own shop pickups), staff on phones (every ready
 * pickup) and pickup agents (ready pickups at their own station).
 */
export function VerifyPickupView({ staff = false, agent = false }: { staff?: boolean; agent?: boolean }) {
  const { isMobile } = useMobileDevice();
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const p = sellerPalette();
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scanningRef = useRef(false);
  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [code, setCode] = useState("");
  const [done, setDone] = useState<Verified | null>(null);
  const [error, setError] = useState("");
  const [cameraError, setCameraError] = useState("");

  const { data: orders = [], isLoading } = useQuery<WaitingOrder[]>({
    queryKey: agent ? ["/api/pickup-agent/orders"] : ["/api/orders", staff ? "staff-verify-pickup" : "seller-verify-pickup", user?.id],
    queryFn: () => fetchApiJson<WaitingOrder[]>(agent ? "/api/pickup-agent/orders" : `/api/orders?context=${staff ? "admin" : "seller"}&includeItems=false`),
    enabled: !!user?.id,
    refetchInterval: 15_000,
  });
  const waiting = (Array.isArray(orders) ? orders : []).filter((o) => agent ? String(o.status || "").toLowerCase() === "ready" :
    o.deliveryMethod === "pickup" && (staff || !String(o.deliveryZoneId || "").trim()) &&
    ["paid", "completed"].includes(String(o.paymentStatus || "").toLowerCase()) &&
    (staff ? ["ready"] : ["packaged", "ready"]).includes(String(o.status || "").toLowerCase()));

  const verify = useMutation({
    mutationFn: (payload: { qrCode?: string; otp?: string }) => postVerify(agent ? "/api/pickup-agent/pickup/verify" : staff ? "/api/staff/pickup/verify" : "/api/seller/pickup/verify", payload),
    onSuccess: (order) => {
      setDone(order); setError(""); setCode("");
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/pickup-agent/orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/pickup-agent/stats"] });
    },
    onError: (e: any) => { setError(String(e?.message || "We couldn't verify this pickup.")); },
  });

  const stopScanner = async () => {
    scanningRef.current = false; setScanning(false);
    await stopQrCamera(scannerRef.current);
  };
  const startScanner = async () => {
    setStarting(true); setError(""); setDone(null); setCameraError("");
    // Show the camera box first: the scanner can't start inside a hidden box.
    setScanning(true); scanningRef.current = true;
    try {
      await afterLayout();
      if (!scannerRef.current) scannerRef.current = createQrScanner(SCANNER_ID);
      await startQrCamera(scannerRef.current, async (text) => {
        if (!scanningRef.current) return;
        await stopScanner();
        verify.mutate({ qrCode: text });
      });
    } catch (err) {
      scanningRef.current = false; setScanning(false);
      setCameraError(cameraErrorMessage(err));
    } finally { setStarting(false); }
  };
  useEffect(() => () => { scanningRef.current = false; void stopQrCamera(scannerRef.current); }, []);

  // Typing all 6 digits verifies automatically.
  const onCode = (v: string) => {
    const digits = v.replace(/\D/g, "").slice(0, 6);
    setCode(digits); setError("");
    if (digits.length === 6 && !verify.isPending) verify.mutate({ otp: digits });
  };

  const body = (
    <div style={{ fontFamily: MF, color: p.ink, maxWidth: 560, margin: isMobile ? 0 : "0 auto" }}>
      <div style={{ padding: "4px 24px 0", fontSize: 14, color: p.soft, lineHeight: 1.45 }}>
        Scan the QR code on the buyer's Track order page, or type their 6-digit pickup code. The order is found and completed automatically.
      </div>

      {agent && (() => {
        const all = Array.isArray(orders) ? orders : [];
        const done = all.filter((o) => String(o.status || "").toLowerCase() === "completed");
        const today = new Date().toDateString();
        return <div style={{ paddingTop: 10 }}><StatRow items={[
          { value: waiting.length, label: "Waiting" },
          { value: done.filter((o) => o.createdAt && new Date(o.createdAt).toDateString() === today).length, label: "Done today" },
          { value: done.length, label: "All done" },
        ]} /></div>;
      })()}
      <div style={{ margin: "16px 20px 0", border: `1px solid ${p.line}`, borderRadius: 16, padding: 16 }}>
        <div id={SCANNER_ID} style={{ display: scanning ? "block" : "none", width: "100%", aspectRatio: "1 / 1", borderRadius: 14, overflow: "hidden", background: "#000", marginBottom: 12 }} />

        {done ? (
          <div data-testid="verify-pickup-success" style={{ textAlign: "center", padding: "8px 0" }}>
            <Ico d={CheckCircle2} size={44} color="#1E7D34" />
            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 8 }}>Handed over · order completed</div>
            <div style={{ fontSize: 14, fontWeight: 600, marginTop: 6, wordBreak: "break-all" }}>{displayOrderNumber(done as any)}</div>
            <div style={{ fontSize: 14, color: p.soft, marginTop: 4 }}>
              {done.items.map((it) => `${it.quantity}× ${it.productName}`).join(", ") || "Items"} · {money(done.total)}
            </div>
            <button type="button" onClick={() => setDone(null)} data-testid="verify-pickup-next"
              style={{ marginTop: 16, height: 46, padding: "0 22px", borderRadius: 23, border: `1px solid ${MTEAL}`, background: "transparent", color: MTEAL, font: `700 15px ${MF}`, cursor: "pointer" }}>
              Verify another pickup
            </button>
          </div>
        ) : (
          <>
            {!scanning ? (
              <button type="button" onClick={startScanner} disabled={starting || verify.isPending} data-testid="verify-pickup-scan"
                style={{ width: "100%", height: 52, borderRadius: 26, border: "none", background: MTEAL, color: "#fff", font: `700 16px ${MF}`, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer", opacity: starting ? 0.7 : 1 }}>
                <Ico d={Camera} size={20} color="#fff" /> {starting ? "Opening camera…" : "Scan buyer's QR code"}
              </button>
            ) : (
              <button type="button" onClick={stopScanner}
                style={{ width: "100%", height: 52, borderRadius: 26, border: `1px solid ${p.line}`, background: "transparent", color: p.ink, font: `600 15px ${MF}`, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer" }}>
                <Ico d={CameraOff} size={20} /> {starting ? "Opening camera…" : "Stop camera"}
              </button>
            )}
            {cameraError && <div style={{ fontSize: 13, color: "#B25E00", marginTop: 8 }}>{cameraError}</div>}
            {!scanning && (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "16px 0 10px", fontSize: 12, color: p.faint }}>
                  <span style={{ flex: 1, height: 1, background: p.line }} /> or type the code <span style={{ flex: 1, height: 1, background: p.line }} />
                </div>
                <input value={code} onChange={(e) => onCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                  placeholder="6-digit pickup code" aria-label="Buyer's 6-digit pickup code" data-testid="verify-pickup-code" disabled={verify.isPending}
                  style={{ width: "100%", boxSizing: "border-box", height: 54, borderRadius: 14, border: `1px solid ${error ? "#B3261E" : p.line}`, background: p.bg, color: p.ink, textAlign: "center", fontSize: code ? 22 : 16, letterSpacing: code ? "0.4em" : 0, fontFamily: MF, outline: "none" }} />
              </>
            )}
            {verify.isPending && <div style={{ textAlign: "center", fontSize: 14, color: p.soft, marginTop: 12 }}>Finding the order…</div>}
            {error && (
              <div data-testid="verify-pickup-error" style={{ display: "flex", gap: 8, alignItems: "flex-start", marginTop: 12, fontSize: 14, color: "#B3261E", lineHeight: 1.4 }}>
                <Ico d={XCircle} size={18} color="#B3261E" /> <span>{error}</span>
              </div>
            )}
          </>
        )}
      </div>

      <SectionLabel>Waiting for pickup{waiting.length ? ` · ${waiting.length}` : ""}</SectionLabel>
      {isLoading ? <Spinner /> : waiting.length === 0 ? (
        <div style={{ padding: "6px 24px 24px", fontSize: 14, color: p.soft, display: "flex", gap: 10, alignItems: "center" }}>
          <Ico d={PackageCheck} size={20} color={p.faint} /> {agent ? "No orders ready for pickup at your station." : "No packed pickup orders right now."}
        </div>
      ) : (
        <div style={{ padding: "0 24px 24px" }}>
          {waiting.map((o, i) => (
            <button key={o.id} type="button" disabled={agent} onClick={() => { if (!agent) navigate(staff ? `/admin/orders/${o.id}/action` : `/seller/orders/${o.id}`); }}
              style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 0", border: "none", borderBottom: i === waiting.length - 1 ? "none" : `1px solid ${p.line}`, background: "transparent", color: p.ink, textAlign: "left", fontFamily: MF, cursor: agent ? "default" : "pointer" }}>
              <Ico d={QrCode} size={20} color={p.soft} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 700, wordBreak: "break-all" }}>{displayOrderNumber(o as any)}</span>
                <span style={{ display: "block", fontSize: 13, color: p.soft, marginTop: 2 }}>{agent ? `${o.buyerName || "Buyer"}${o.storeName ? ` · ${o.storeName}` : ""}` : `${o.createdAt ? shortWhen(o.createdAt) : ""} · ${money(o.total)}`}</span>
              </span>
              <StatusBadge tone="ok">Ready to collect</StatusBadge>
            </button>
          ))}
        </div>
      )}
    </div>
  );

  if (isMobile || staff || agent) return <MobileSellerShell title="Verify pickup" testId="m-verify-pickup">{body}</MobileSellerShell>;
  return (
    <DashboardLayout role="seller">
      <div className="p-4 md:p-6 lg:p-8">
        {body}
      </div>
    </DashboardLayout>
  );
}
