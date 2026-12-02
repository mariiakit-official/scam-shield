// Personal-data detection used by Privacy Preview (client) and as a server-side
// safety net. Heuristic, best-effort — documented as such to users.

const PATTERNS: Record<string, RegExp> = {
  emails: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  cards: /\b(?:\d[ -]?){13,19}\b/g,
  ibans: /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){2,7}(?:\s?[A-Z0-9]{1,4})?\b/g,
  phones: /(?:\+|\b)\d[\d\s().-]{7,}\d\b/g,
  accounts: /\b(?:account|acct|card|cvv|pin|iban|sort ?code|password|passcode|рахунок|картка|cuenta|tarjeta|konto|karta|compte|carte)\s?(?:no\.?|number|#|:)?\s?[A-Z0-9-]{4,}/gi,
  otps: /\b(?:code|otp|код|código|kod|code de vérification)\s?[:#]?\s?\d{4,8}\b/gi,
};
const URL_RE = /\b(?:https?|hxxps?):\/\/[^\s<>"')]+|\bwww\.[^\s<>"')]+/gi;

export type RedactionField = keyof typeof PATTERNS | "urls";
export interface Detection {
  field: RedactionField;
  value: string;
}

function luhn(num: string) {
  const d = num.replace(/\D/g, "");
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let n = Number(d[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function detectPersonalData(text: string): Detection[] {
  const out: Detection[] = [];
  const seen = new Set<string>();
  const urls = new Set<string>();
  for (const m of text.matchAll(URL_RE)) urls.add(m[0]);
  const insideUrl = (v: string) => [...urls].some((u) => u.includes(v));
  const push = (field: RedactionField, value: string) => {
    const v = value.trim();
    const key = `${field}:${v}`;
    if (!v || seen.has(key)) return;
    // Don't double-report a value already captured by a more specific field.
    if ([...seen].some((k) => k.endsWith(":" + v))) return;
    seen.add(key);
    out.push({ field, value: v });
  };
  for (const field of ["emails", "ibans", "cards", "otps", "accounts", "phones"] as const) {
    for (const m of text.matchAll(PATTERNS[field])) {
      if (field === "cards" && !luhn(m[0])) continue;
      if (field !== "emails" && insideUrl(m[0].trim())) continue;
      push(field, m[0]);
    }
  }
  for (const u of urls) push("urls", u);
  return out;
}

export interface RedactionChoice extends Detection {
  redact: boolean;
}

/** URLs are kept by default because they are security-relevant evidence; everything else is redacted by default. */
export function defaultChoices(dets: Detection[]): RedactionChoice[] {
  return dets.map((d) => ({ ...d, redact: d.field !== "urls" }));
}

export function applyRedactions(text: string, choices: { value: string; redact: boolean }[]): string {
  let out = text;
  // longest first so substrings do not break longer matches
  const sorted = [...choices].filter((c) => c.redact && c.value).sort((a, b) => b.value.length - a.value.length);
  for (const c of sorted) out = out.split(c.value).join("[REDACTED]");
  return out;
}
