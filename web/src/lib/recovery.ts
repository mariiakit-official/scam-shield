// Recovery checklist: which steps to show for the situations a person selected. Pure function (tested).
export const RECOVERY_OPTIONS = ["link", "credentials", "otp", "money", "download", "personal", "business", "unsure"] as const;
export type RecoveryOption = (typeof RECOVERY_OPTIONS)[number];
export interface PlanSection { id: "immediate" | "protect" | "report" | "monitor"; items: string[] }

const IMMEDIATE: Record<RecoveryOption, string> = {
  link: "recovery.guidance.link", credentials: "recovery.guidance.credentials", otp: "recovery.guidance.otp", money: "recovery.guidance.money",
  download: "recovery.guidance.download", personal: "academy.personalAdvice", business: "academy.businessAdvice", unsure: "academy.unsureAdvice",
};

export function recoveryPlan(selected: readonly RecoveryOption[]): PlanSection[] {
  if (!selected.length) return [];
  const has = (...k: RecoveryOption[]) => k.some((x) => selected.includes(x));
  const protect: string[] = [];
  if (has("link", "credentials", "otp", "download", "personal")) protect.push("recovery.protect.passwords");
  if (has("link", "download")) protect.push("recovery.protect.device");
  if (has("money", "personal", "business")) protect.push("recovery.protect.bank");
  const sections: PlanSection[] = [{ id: "immediate", items: RECOVERY_OPTIONS.filter((k) => selected.includes(k)).map((k) => IMMEDIATE[k]) }];
  if (protect.length) sections.push({ id: "protect", items: protect });
  sections.push({ id: "report", items: ["academy.report", "recovery.report.evidence"] });
  sections.push({ id: "monitor", items: ["academy.monitor", "recovery.monitor.followup"] });
  return sections;
}
