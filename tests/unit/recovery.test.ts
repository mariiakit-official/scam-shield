import { describe, it, expect } from "vitest";
import { recoveryPlan } from "../../web/src/lib/recovery";
import { translate } from "../../web/src/lib/i18n";

describe("Recovery checklist", () => {
  it("is empty until a situation is chosen", () => { expect(recoveryPlan([])).toEqual([]); });
  it("groups steps into immediate, protect, report and monitor", () => {
    const plan = recoveryPlan(["money"]);
    expect(plan.map((s) => s.id)).toEqual(["immediate", "protect", "report", "monitor"]);
    expect(plan[0].items).toEqual(["recovery.guidance.money"]);
    expect(plan[1].items).toEqual(["recovery.protect.bank"]);
  });
  it("adds device and password protection for a clicked link, without bank steps", () => {
    const protect = recoveryPlan(["link"]).find((s) => s.id === "protect")!;
    expect(protect.items).toEqual(["recovery.protect.passwords", "recovery.protect.device"]);
  });
  it("supports several situations at once and every step is translated in five languages", () => {
    const plan = recoveryPlan(["link", "credentials", "otp", "money", "download", "personal", "business", "unsure"]);
    expect(plan[0].items).toHaveLength(8);
    for (const lang of ["en", "uk", "es", "pl", "fr"]) for (const key of plan.flatMap((s) => s.items)) expect(translate(lang, key)).not.toBe(key);
  });
});
