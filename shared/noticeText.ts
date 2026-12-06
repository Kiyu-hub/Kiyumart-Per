/**
 * Makes notification text read like a person wrote it (owner, 6 Dec 2026):
 * no long dashes, no emoji, sentence-case titles. Used when a notification is
 * saved and again when it's shown, so older notifications look right too.
 */
const EMOJI = new RegExp("[\\u{1F000}-\\u{1FAFF}\\u{2600}-\\u{27BF}\\u{FE0F}\\u{200D}]", "gu");

export function cleanNoticeText(input: unknown): string {
  let s = String(input ?? "");
  s = s.replace(EMOJI, "");
  // "Packed — book the bus" → "Packed. Book the bus" / "great start — when" → "great start, when"
  s = s.replace(/\s*[—–]\s*(?=\S)/g, (_m, offset: number, whole: string) => {
    const before = whole.slice(0, offset).trimEnd();
    const next = whole.slice(offset + _m.length, offset + _m.length + 1);
    if (!before) return "";
    if (/[.!?:]$/.test(before)) return " ";
    return /[A-Z]/.test(next) ? ". " : ", ";
  });
  s = s.replace(/\s*[—–]\s*$/g, "");
  s = s.replace(/[ \t]{2,}/g, " ").replace(/ +([.,!?])/g, "$1").replace(/!{2,}/g, "!").trim();
  return s;
}

const KEEP = /^(?:[A-Z]|[A-Z0-9]{2,}|ORD-.*|#.*|[A-Z][a-z]+[A-Z].*)$/; // Plan C, GHS, OTP, ORD-…, KiyuMart
const SMALL = /^(a|an|and|for|of|on|to|the|in|is|at|your|you|from|with)$/;

function sentenceCase(part: string): string {
  const words = part.split(" ").filter(Boolean);
  const titleCase = words.length > 1 && words.length <= 7 && !part.includes(",") &&
    words.every((w) => /^[A-Z0-9#]/.test(w) || SMALL.test(w));
  if (!titleCase) return part;
  return words.map((w, i) => (i === 0 || KEEP.test(w) ? w : w.toLowerCase())).join(" ");
}

export function cleanNoticeTitle(input: unknown): string {
  const s = cleanNoticeText(input).replace(/[.!]+$/, "");
  // Each sentence on its own: "Plan C Activated. Unlimited Forever" → "Plan C activated. Unlimited forever"
  return s.split(/(?<=[.!?]) /).map(sentenceCase).join(" ");
}
