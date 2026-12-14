/** Email + domain helpers — the meeting ⇄ contact match is built on these. */

const FREE_MAIL = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "msn.com", "yahoo.com", "ymail.com",
  "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com", "gmx.com", "gmx.de", "zoho.com",
  "yandex.com", "mail.com", "hey.com", "fastmail.com", "qq.com", "163.com", "rediffmail.com",
]);

export function normEmail(email: string | null | undefined): string | null {
  const e = email?.trim().toLowerCase();
  return e && e.includes("@") ? e : null;
}

export function emailDomain(email: string | null | undefined): string | null {
  const e = normEmail(email);
  return e ? e.split("@")[1] ?? null : null;
}

/** Company domain from a website/URL/domain string: "https://www.Acme.io/x" → "acme.io". */
export function normDomain(input: string | null | undefined): string | null {
  if (!input) return null;
  let s = input.trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^[a-z]+:\/\//, "").replace(/^www\./, "");
  s = s.split(/[/?#]/)[0] ?? "";
  return s.includes(".") ? s : null;
}

export function isFreeMail(domain: string | null | undefined): boolean {
  return !!domain && FREE_MAIL.has(domain);
}

/** "jane.doe@acme.io" → { firstName: "Jane", lastName: "Doe" } when no display name is known. */
export function splitName(displayName: string | null | undefined, email?: string | null): { firstName: string; lastName: string } {
  const name = displayName?.trim();
  if (name && !name.includes("@")) {
    const parts = name.split(/\s+/);
    return { firstName: parts[0] ?? "", lastName: parts.slice(1).join(" ") };
  }
  const local = normEmail(email)?.split("@")[0] ?? "";
  const bits = local.split(/[._-]+/).filter(Boolean).map((b) => b[0]!.toUpperCase() + b.slice(1));
  return { firstName: bits[0] ?? "", lastName: bits.slice(1).join(" ") };
}

export function fullName(c: { firstName: string; lastName: string; email?: string | null }): string {
  const n = `${c.firstName} ${c.lastName}`.trim();
  return n || c.email || "Unnamed contact";
}
