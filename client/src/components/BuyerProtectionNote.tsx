import { ShieldCheck } from "lucide-react";

/*
 * Shown on product and checkout pages so buyers keep payments on KiyuMart.
 * Owner decision, 29 Nov 2026: sellers are paid straight away through the
 * Paystack split and handle refunds themselves, so KiyuMart no longer promises
 * refunds. Keep this in line with the Terms & Conditions.
 */
export const BUYER_PROTECTION_TEXT =
  "Shop safely: every seller is verified by KiyuMart. Pay only through the app, never to a seller directly, and contact Support if there's a problem with your order.";

export default function BuyerProtectionNote({ isDark = false, compact = false, className }: { isDark?: boolean; compact?: boolean; className?: string }) {
  return (
    <div
      data-testid="buyer-protection-note"
      className={className}
      style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: compact ? 12 : 13, lineHeight: 1.45, color: isDark ? "rgba(235,235,245,0.7)" : "#4A4A4A" }}
    >
      <ShieldCheck size={compact ? 16 : 18} color="#00796B" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
      <span>{BUYER_PROTECTION_TEXT}</span>
    </div>
  );
}
