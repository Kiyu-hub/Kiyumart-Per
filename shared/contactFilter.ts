/**
 * Keeps public text on KiyuMart free of off-platform contact details
 * (owner decision, 28 Nov 2026): phone numbers, emails, links and chat or
 * social handles. Used for reviews, review replies, product and shop text.
 */

const PATTERNS: Array<{ kind: string; re: RegExp }> = [
  // Phone numbers: Ghana formats (024…, +233 24…, 233…) and international +country numbers.
  // Size lists like "36 38 40 42" don't match because they don't start with 0, 233 or +.
  { kind: "phone number", re: /(?:\+?233|\b0)[\s.-]?[235]\d(?:[\s.-]?\d){7}\b/g },
  { kind: "phone number", re: /\+\d{1,3}[\s.-]?\d(?:[\s.-]?\d){7,12}\b/g },
  { kind: "email address", re: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi },
  { kind: "link", re: /\b(?:https?:\/\/|www\.)\S+/gi },
  { kind: "link", re: /\b[a-z0-9-]+\.(?:com|net|org|gh|me|io|co|shop|store|link|ly)(?:\/\S*)?\b/gi },
  { kind: "chat or social handle", re: /\b(?:whats\s?app|watsapp|wa\.me|telegram|t\.me|snap\s?chat|instagram|insta|ig\s*:|facebook|fb\s*:|tik\s?tok)\b/gi },
  { kind: "chat or social handle", re: /(?:^|\s)@[a-z0-9_.]{3,}/gi },
];

export function findContactInfo(text: string | null | undefined): string[] {
  const value = String(text ?? "");
  if (!value.trim()) return [];
  const kinds = new Set<string>();
  for (const { kind, re } of PATTERNS) {
    re.lastIndex = 0;
    if (re.test(value)) kinds.add(kind);
  }
  return Array.from(kinds);
}

export function hasContactInfo(text: string | null | undefined): boolean {
  return findContactInfo(text).length > 0;
}

/** Replaces contact details with "[removed]". */
export function maskContactInfo(text: string | null | undefined): string {
  let value = String(text ?? "");
  for (const { re } of PATTERNS) {
    re.lastIndex = 0;
    value = value.replace(re, (match) => (match.startsWith(" ") || match.startsWith("\n") ? `${match[0]}[removed]` : "[removed]"));
  }
  return value;
}

/** A friendly reason to show when text is rejected. */
export function contactInfoMessage(kinds: string[], field = "This text") {
  const list = kinds.join(", ");
  return `${field} can't include a ${list}. Buyers and sellers deal only through KiyuMart, so contact details aren't allowed.`;
}
