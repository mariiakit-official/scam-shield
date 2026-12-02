// The report currently on screen, so "Ask ScamShield" can answer "Why this rating?" about it.
import type { ReportContext } from "@shared/assistant.ts";

let current: ReportContext | null = null;
const listeners = new Set<() => void>();

export function setReportContext(r: ReportContext | null) {
  current = r;
  listeners.forEach((l) => l());
}
export const getReportContext = () => current;
export function subscribeReportContext(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}
