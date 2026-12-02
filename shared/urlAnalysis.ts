// Structural URL analysis. PURE STRING ANALYSIS — this module never resolves DNS,
// never fetches, never follows redirects. Live reputation is a separate, optional,
// allow-listed provider (reputation.ts).

export interface UrlFinding {
  id: string;
  evidence: string; // the URL (as written in the message) that triggered the finding
  weight: number;
}
export interface UrlInfo {
  raw: string;
  normalized: string; // refanged URL used for analysis (never visited)
  host: string;
  registrable: string;
  defanged: boolean;
  findings: UrlFinding[];
}

const SHORTENERS = new Set([
  "bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly", "cutt.ly", "rebrand.ly", "shorturl.at", "rb.gy", "t.ly", "s.id", "tiny.cc",
]);
const SUSPICIOUS_TLDS = new Set([
  "zip", "mov", "xyz", "top", "click", "tk", "ml", "ga", "cf", "gq", "icu", "cyou", "rest", "buzz", "monster", "sbs", "cfd", "lol", "work", "support", "live",
]);
const MULTI_PART_SUFFIXES = new Set([
  "co.uk", "org.uk", "gov.uk", "ac.uk", "com.au", "com.ua", "org.ua", "gov.ua", "com.pl", "net.pl", "org.pl", "gov.pl", "com.es", "gob.es", "com.mx", "gob.mx", "co.jp", "com.br", "gouv.fr",
]);

export const BRANDS: Record<string, string[]> = {
  amazon: ["amazon.com", "amazon.co.uk", "amazon.es", "amazon.fr", "amazon.pl", "amazon.de", "amazon.com.mx", "amazonaws.com"],
  paypal: ["paypal.com"],
  apple: ["apple.com", "icloud.com"],
  microsoft: ["microsoft.com", "live.com", "outlook.com", "office.com"],
  google: ["google.com", "gmail.com", "googleapis.com", "youtube.com"],
  netflix: ["netflix.com"],
  dhl: ["dhl.com", "dhl.de", "dhl.pl"],
  fedex: ["fedex.com"],
  ups: ["ups.com"],
  usps: ["usps.com"],
  irs: ["irs.gov"],
  hmrc: ["gov.uk"],
  privatbank: ["privatbank.ua"],
  monobank: ["monobank.ua"],
  novaposhta: ["novaposhta.ua"],
  santander: ["santander.com", "santander.es", "santander.pl"],
  bbva: ["bbva.com", "bbva.es", "bbva.mx"],
  correos: ["correos.es"],
  inpost: ["inpost.pl"],
  ameli: ["ameli.fr"],
  laposte: ["laposte.fr"],
  whatsapp: ["whatsapp.com"],
  facebook: ["facebook.com"],
  instagram: ["instagram.com"],
};

const URL_RE = /\b(?:https?|hxxps?):\/\/(?:\[\.\]|[^\s<>"'`)\[\]])+|\bwww(?:\.|\[\.\]|\(\.\))(?:\[\.\]|[^\s<>"'`)\[\]])+/gi;
const BARE_DOMAIN_RE =
  /(?<![@\w.-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.|\[\.\]|\(\.\)))+(?:com|net|org|info|biz|io|co|xyz|top|click|online|site|shop|app|link|live|support|ua|pl|es|fr|uk|de|ru|tk|ml|ga|cf|gq|icu|cyou|zip|mov|lol)\b(?:\/[^\s<>"'`)]*)?/gi;

export function refang(s: string): string {
  return s.replace(/^hxxp/i, "http").replace(/\[\.\]|\(\.\)/g, ".").replace(/\[:\]/g, ":");
}

export function extractUrls(text: string): { raw: string; defanged: boolean }[] {
  const found: { raw: string; defanged: boolean }[] = [];
  const seen = new Set<string>();
  const add = (raw: string) => {
    const r = raw.replace(/[.,;:!?]+$/, "");
    const key = refang(r).toLowerCase();
    if (seen.has(key)) return;
    // skip bare-domain matches that are part of an already captured URL
    if ([...seen].some((k) => k.includes(key))) return;
    seen.add(key);
    found.push({ raw: r, defanged: refang(r) !== r });
  };
  for (const m of text.matchAll(URL_RE)) add(m[0]);
  for (const m of text.matchAll(BARE_DOMAIN_RE)) add(m[0]);
  return found;
}

export function registrableDomain(host: string): string {
  const labels = host.toLowerCase().replace(/\.$/, "").split(".");
  if (labels.length <= 2) return labels.join(".");
  const last2 = labels.slice(-2).join(".");
  if (MULTI_PART_SUFFIXES.has(last2)) return labels.slice(-3).join(".");
  return last2;
}

/** Normalise common homoglyph / digit substitutions used in look-alike domains. */
export function deconfuse(s: string): string {
  return s
    .toLowerCase()
    .replace(/rn/g, "m")
    .replace(/vv/g, "w")
    .replace(/0/g, "o")
    .replace(/[1|]/g, "l")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/\$/g, "s")
    .replace(/@/g, "a");
}

export function brandsMentioned(text: string): string[] {
  const t = deconfuse(text).replace(/[\s-]/g, "");
  return Object.keys(BRANDS).filter((b) => b.length >= 3 && new RegExp(b).test(t));
}

export function isOfficialDomain(brand: string, registrable: string): boolean {
  return (BRANDS[brand] ?? []).includes(registrable);
}

export function lookalikeBrand(host: string): string | null {
  const reg = registrableDomain(host);
  // Compare label tokens (split on . and -) after homoglyph normalisation. A token that
  // equals or starts with a brand ("paypa1", "amazonsecure") counts; "pineapple" does not.
  const tokens = deconfuse(host).split(/[.-]/).filter(Boolean);
  for (const brand of Object.keys(BRANDS)) {
    if (brand.length < 4) continue; // avoid noisy short tokens (ups, irs, dhl)
    if (isOfficialDomain(brand, reg)) continue;
    if (tokens.some((t) => t === brand || t.startsWith(brand))) return brand;
  }
  return null;
}

export function analyzeUrl(raw: string, defanged = false): UrlInfo | null {
  const normalized = refang(raw);
  let u: URL;
  try {
    u = new URL(/^[a-z]+:\/\//i.test(normalized) ? normalized : `http://${normalized}`);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  const reg = registrableDomain(host);
  const f: UrlFinding[] = [];
  const add = (id: string, weight: number) => f.push({ id, evidence: raw, weight });
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith("[")) add("url_ip_host", 2);
  if (host.split(".").some((l) => l.startsWith("xn--"))) add("url_punycode", 2);
  if (u.username || u.password || /^[^/]*@/.test(normalized.replace(/^[a-z]+:\/\//i, ""))) add("url_userinfo", 2);
  if (SHORTENERS.has(reg) || SHORTENERS.has(host)) add("url_shortener", 1);
  const tld = host.split(".").pop() ?? "";
  if (SUSPICIOUS_TLDS.has(tld)) add("url_suspicious_tld", 1);
  if (lookalikeBrand(host)) add("url_lookalike_brand", 3);
  if (host.split(".").length - reg.split(".").length >= 3) add("url_many_subdomains", 1);
  if (/(log-?in|sign-?in|verif|secure|account|update|password|wallet|confirm|unlock|billing)/i.test(u.pathname + host)) add("url_credential_keywords", 1);
  if (/^http:\/\//i.test(normalized)) add("url_not_https", 1);
  if (defanged) add("url_defanged", 0);
  return { raw, normalized: u.toString(), host, registrable: reg, defanged, findings: f };
}
