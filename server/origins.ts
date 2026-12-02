// Helpers for the request-origin check (no side effects, safe to import in tests).
const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
export const isLoopbackHost = (h: string) => LOOPBACK.has(h.toLowerCase());

/** Private home/office network addresses (phones and tablets on the same Wi-Fi). */
export function isPrivateNetworkOrigin(origin: string): boolean {
  try {
    const { hostname, protocol } = new URL(origin);
    if (protocol !== "http:" && protocol !== "https:") return false;
    if (isLoopbackHost(hostname)) return true;
    const m = hostname.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (!m) return hostname.endsWith(".local");
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
  } catch {
    return false;
  }
}
