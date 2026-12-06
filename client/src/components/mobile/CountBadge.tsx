import type { CSSProperties } from "react";

/**
 * The unread counter used everywhere on phones — the same red pill the
 * desktop bell uses (bg-destructive, white text, ring in the page colour).
 */
export function countBadgeStyle(extra: CSSProperties = {}): CSSProperties {
  return {
    minWidth: 20, height: 20, padding: "0 6px", borderRadius: 10, boxSizing: "border-box",
    background: "hsl(var(--destructive))", color: "hsl(var(--destructive-foreground))",
    border: "2px solid hsl(var(--background))",
    fontSize: 10, fontWeight: 600, lineHeight: 1,
    display: "inline-flex", alignItems: "center", justifyContent: "center",
    fontFamily: "inherit", fontVariantNumeric: "tabular-nums",
    ...extra,
  };
}

export function countText(n: number, max = 9): string {
  return n > max ? `${max}+` : String(n);
}

export function CountBadge({ n, max = 9, style, testId }: { n: number; max?: number; style?: CSSProperties; testId?: string }) {
  if (!n || n <= 0) return null;
  return <span data-testid={testId} style={countBadgeStyle(style)}>{countText(n, max)}</span>;
}
