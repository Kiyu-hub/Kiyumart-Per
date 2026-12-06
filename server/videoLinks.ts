/**
 * Social video links for products (TikTok, YouTube, Instagram, Facebook, Vimeo).
 * Only these sites are ever fetched by the server, over https, and every redirect
 * hop is checked too, so the server can't be pointed at internal addresses.
 */
const ALLOWED: Array<{ provider: string; hosts: string[] }> = [
  { provider: "tiktok", hosts: ["tiktok.com"] },
  { provider: "youtube", hosts: ["youtube.com", "youtu.be", "youtube-nocookie.com"] },
  { provider: "instagram", hosts: ["instagram.com", "instagr.am"] },
  { provider: "facebook", hosts: ["facebook.com", "fb.watch", "fb.com"] },
  { provider: "vimeo", hosts: ["vimeo.com"] },
];

export function videoProviderForHost(hostname: string): string | null {
  const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
  for (const { provider, hosts } of ALLOWED) {
    if (hosts.some((h) => host === h || host.endsWith("." + h))) return provider;
  }
  return null;
}

export function parseVideoLink(raw: string): { url: URL; provider: string } | null {
  let text = String(raw || "").trim();
  // People often paste "Check this out https://vm.tiktok.com/xyz/" – take the link.
  const found = text.match(/https?:\/\/[^\s<>"']+/i);
  if (found) text = found[0];
  else if (/^(www\.|m\.|vm\.|vt\.)?[a-z0-9-]+\.(com|be|watch)\//i.test(text)) text = "https://" + text;
  let url: URL;
  try { url = new URL(text); } catch { return null; }
  if (url.protocol === "http:") url.protocol = "https:";
  if (url.protocol !== "https:") return null;
  if (url.username || url.password || (url.port && url.port !== "443")) return null;
  const provider = videoProviderForHost(url.hostname);
  return provider ? { url, provider } : null;
}

const SHORT_LINK = /^(vm\.tiktok\.com|vt\.tiktok\.com|(www\.)?tiktok\.com\/t\/|fb\.watch|(www\.)?facebook\.com\/share\/|instagr\.am)/i;
export const isShortVideoLink = (url: URL) => SHORT_LINK.test(url.hostname + url.pathname);

/** Follows redirects by hand (max 5), refusing any hop that leaves the allowed sites. */
export async function expandVideoLink(start: URL, fetchImpl: typeof fetch = fetch): Promise<URL> {
  let current = start;
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetchImpl(current.toString(), {
      method: "GET",
      redirect: "manual",
      headers: { "user-agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0 Mobile Safari/537.36", accept: "text/html" },
      signal: AbortSignal.timeout(8000),
    });
    const loc = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!loc) return current;
    const next = parseVideoLink(new URL(loc, current).toString());
    if (!next) return current; // redirect to somewhere we don't allow: stop here
    current = next.url;
  }
  return current;
}

/** A clean link to store: tracking bits removed, the video id kept. */
export function cleanVideoUrl(url: URL): string {
  const u = new URL(url.toString());
  const provider = videoProviderForHost(u.hostname);
  const keep = provider === "youtube" ? ["v", "t"] : provider === "facebook" ? ["v", "story_fbid", "id"] : [];
  for (const k of Array.from(u.searchParams.keys())) if (!keep.includes(k)) u.searchParams.delete(k);
  u.hash = "";
  return u.toString();
}
