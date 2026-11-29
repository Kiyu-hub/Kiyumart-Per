/**
 * Reliable "Back" for every page.
 *
 * `history.length > 1` can't tell whether the previous entry is a KiyuMart page
 * (a shared link, a new tab or a reload all count other sites/entries), so
 * Back could leave the app or do nothing. We stamp each in-app history entry
 * with its depth; Back goes to the previous KiyuMart page when there is one,
 * and otherwise to a sensible page for where the shopper is (never off-site).
 */
const IDX = "__kiyuIdx";
const TRAIL_KEY = "__kiyuTrail";
let current = 0;
let installed = false;
/** URL of each in-app history entry by depth (path + query), kept for this tab. */
let trail: string[] = [];
/** Set while jumping back to an earlier page, to confirm we landed there. */
let pendingJump: { target: string; state: any; title: string; url?: string | URL | null } | null = null;

function readIdx(state: unknown): number {
  const n = Number((state as any)?.[IDX]);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function withIdx(state: unknown, idx: number) {
  if (state && typeof state === "object") return { ...(state as object), [IDX]: idx };
  return { [IDX]: idx };
}

function keyFor(url?: string | URL | null): string {
  try {
    const u = new URL(String(url ?? window.location.href), window.location.href);
    return u.pathname.replace(/\/+$/, "") + u.search || "/";
  } catch {
    return String(url ?? "");
  }
}

function loadTrail() {
  try {
    const raw = window.sessionStorage.getItem(TRAIL_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    trail = Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    trail = [];
  }
}

function saveTrail() {
  try { window.sessionStorage.setItem(TRAIL_KEY, JSON.stringify(trail.slice(0, current + 1))); } catch { /* storage blocked */ }
}

/**
 * When a link leads to a page that is already earlier in this tab's trail,
 * where should we jump back to? Returns how many steps (negative), or 0.
 * Exported for tests.
 */
export function stepsBackTo(target: string, list: string[], at: number): number {
  for (let k = at - 1; k >= 0; k--) {
    if (list[k] === target) return k - at;
  }
  return 0;
}

export function installNavigationTracker(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  current = readIdx(window.history.state);
  loadTrail();
  const push = window.history.pushState.bind(window.history);
  const replace = window.history.replaceState.bind(window.history);
  window.history.pushState = (state: any, title: string, url?: string | URL | null) => {
    const target = keyFor(url);
    // Same page again: don't stack a duplicate entry.
    if (trail[current] === target) {
      return replace(withIdx(state, current), title, url);
    }
    // A page already earlier in the trail (e.g. a "Back to orders" link from
    // deep inside): go back to it instead of stacking a new copy, so Back keeps
    // walking A ← B ← C instead of bouncing between pages.
    const delta = stepsBackTo(target, trail, current);
    if (delta < 0) {
      pendingJump = { target, state, title, url };
      window.history.go(delta);
      return;
    }
    current += 1;
    trail[current] = target;
    trail.length = current + 1;
    saveTrail();
    return push(withIdx(state, current), title, url);
  };
  window.history.replaceState = (state: any, title: string, url?: string | URL | null) => {
    trail[current] = keyFor(url ?? window.location.href);
    saveTrail();
    return replace(withIdx(state, current), title, url);
  };
  // Stamp the entry we landed on (keeps its depth across reloads).
  replace(withIdx(window.history.state, current), "", window.location.href);
  trail[current] = keyFor(window.location.href);
  saveTrail();
  window.addEventListener("popstate", (e) => {
    current = readIdx(e.state);
    trail[current] = keyFor(window.location.href);
    const jump = pendingJump;
    pendingJump = null;
    // If the jump didn't land on the intended page (out-of-date trail), open it normally.
    if (jump && keyFor(window.location.href) !== jump.target) {
      current += 1;
      trail[current] = jump.target;
      trail.length = current + 1;
      push(withIdx(jump.state, current), jump.title, jump.url);
      window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
    }
    saveTrail();
  });
}

export function canGoBackInApp(): boolean {
  return current > 0;
}

/** Where Back goes when the page was opened directly (link, new tab, reload). */
export function fallbackFor(pathname: string): string {
  const p = pathname.toLowerCase();
  if (p.startsWith("/admin")) return "/admin";
  if (p.startsWith("/seller/")) return "/seller";
  if (p.startsWith("/rider/")) return "/rider";
  if (p.startsWith("/agent/")) return "/agent";
  if (p.startsWith("/orders/") || p.startsWith("/track")) return "/orders";
  if (p.startsWith("/product/") || p.startsWith("/products/")) return "/products";
  return "/";
}

function navigateTo(path: string) {
  window.history.replaceState(null, "", path);
  // wouter listens to popstate as well as push/replace.
  window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
}

export function goBack(fallback?: string): void {
  if (typeof window === "undefined") return;
  if (canGoBackInApp()) {
    window.history.back();
    return;
  }
  navigateTo(fallback || fallbackFor(window.location.pathname));
}
