/** Field checks for sign-up (owner, 6 Dec 2026): each field must hold the right kind of value. */
export const isValidEmail = (v: string) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i.test(String(v || "").trim());
export const isValidPersonName = (v: string) => {
  const t = String(v || "").trim().replace(/\s+/g, " ");
  return /^[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ .'-]*$/.test(t) && t.replace(/[^A-Za-zÀ-ɏ]/g, "").length >= 2;
};
export const nameProblem = (v: string) => {
  const t = String(v || "").trim();
  if (!t) return "";
  if (t.includes("@")) return "This looks like an email. Enter your name here.";
  if (/\d/.test(t)) return "Names can't contain numbers.";
  if (!isValidPersonName(t)) return "Use letters only.";
  return "";
};
export const emailProblem = (v: string) => {
  const t = String(v || "").trim();
  if (!t || isValidEmail(t)) return "";
  if (!t.includes("@")) return "An email needs an @, like name@example.com.";
  return "Check the email, like name@example.com.";
};
