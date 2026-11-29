import { ShieldCheck } from "lucide-react";

/*
 * Buyer protection promise (owner decision, 28 Nov 2026). Shown on product and
 * checkout pages so buyers keep payments on KiyuMart. Backed by the Buyer
 * Protection section of the Terms & Conditions.
 */
export const BUYER_PROTECTION_TEXT =
  "Protected by KiyuMart: pay only through the app and, if your order doesn't arrive, you get a refund. Never pay a seller directly.";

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
