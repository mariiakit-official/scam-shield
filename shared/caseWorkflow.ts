// Case lifecycle. Case status (human workflow) is deliberately separate from the
// AI processing status stored on Investigation.investigation_status.

export const CASE_STATUSES = ["new", "under_review", "action_required", "resolved", "closed"] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];
export const PRIORITIES = ["low", "medium", "high", "critical"] as const;
export type Priority = (typeof PRIORITIES)[number];

const TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  new: ["under_review", "action_required", "resolved", "closed"],
  under_review: ["action_required", "resolved", "closed"],
  action_required: ["under_review", "resolved", "closed"],
  resolved: ["closed", "under_review"], // -> under_review is a reopen
  closed: ["under_review"], // reopen
};

export const TERMINAL: CaseStatus[] = ["resolved", "closed"];

export function isCaseStatus(s: unknown): s is CaseStatus {
  return typeof s === "string" && (CASE_STATUSES as readonly string[]).includes(s);
}
export function isPriority(p: unknown): p is Priority {
  return typeof p === "string" && (PRIORITIES as readonly string[]).includes(p);
}

export function allowedTransitions(from: CaseStatus): CaseStatus[] {
  return TRANSITIONS[from] ?? [];
}

export function isReopen(from: CaseStatus, to: CaseStatus): boolean {
  return TERMINAL.includes(from) && !TERMINAL.includes(to);
}

export function requiresResolution(to: CaseStatus): boolean {
  return to === "resolved" || to === "closed";
}

export function canTransition(from: CaseStatus, to: CaseStatus): boolean {
  return allowedTransitions(from).includes(to);
}
