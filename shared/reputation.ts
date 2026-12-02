// Optional live URL-reputation provider + SSRF-safe egress.
// The ONLY outbound network call the engine can make goes to an allow-listed,
// fixed HTTPS API host. Submitted URLs are sent as JSON *data* to that API; they are
// never requested, resolved or followed by this server.

export interface ReputationResult {
  url: string;
  verdict: "malicious" | "no_match";
  threat?: string;
}
export interface ReputationProvider {
  name: string;
  check(urls: string[], signal?: AbortSignal): Promise<ReputationResult[]>;
}

export const EGRESS_ALLOWLIST = new Set(["safebrowsing.googleapis.com"]);

export class EgressBlockedError extends Error {}

export async function guardedFetch(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch = fetch,
  allow: Set<string> = EGRESS_ALLOWLIST,
): Promise<Response> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new EgressBlockedError("bad_url");
  }
  if (u.protocol !== "https:") throw new EgressBlockedError("https_only");
  if (!allow.has(u.hostname)) throw new EgressBlockedError("host_not_allowlisted");
  if (u.username || u.password || (u.port && u.port !== "443")) throw new EgressBlockedError("bad_authority");
  // never follow redirects (a redirect could point at internal addresses)
  return fetchImpl(u.toString(), { ...init, redirect: "error" });
}

/** Google Safe Browsing v4 Lookup API. Enabled only when SAFE_BROWSING_API_KEY is set. */
export function googleSafeBrowsing(apiKey: string, fetchImpl: typeof fetch = fetch): ReputationProvider {
  return {
    name: "Google Safe Browsing",
    async check(urls, signal) {
      if (urls.length === 0) return [];
      const res = await guardedFetch(
        `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            client: { clientId: "scamshield-ai", clientVersion: "1.0" },
            threatInfo: {
              threatTypes: ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION"],
              platformTypes: ["ANY_PLATFORM"],
              threatEntryTypes: ["URL"],
              threatEntries: urls.map((url) => ({ url })),
            },
          }),
          signal,
        },
        fetchImpl,
      );
      if (!res.ok) throw new Error(`reputation_http_${res.status}`);
      const data = (await res.json()) as { matches?: { threat?: { url: string }; threatType?: string }[] };
      const bad = new Map<string, string>();
      for (const m of data.matches ?? []) if (m.threat?.url) bad.set(m.threat.url, m.threatType ?? "THREAT");
      return urls.map((url) => (bad.has(url) ? { url, verdict: "malicious", threat: bad.get(url) } : { url, verdict: "no_match" }));
    },
  };
}
