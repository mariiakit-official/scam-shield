import { describe, it, expect } from "vitest";
import { modules, mixed, scenarios, scoreAnswers, lessonForFinding, moduleOf } from "../../web/src/lib/academy";
import { ACADEMY_STRINGS } from "../../web/src/lib/i18n-academy";
import { MODULE_STRINGS } from "../../web/src/lib/i18n-academy-modules";
import { BRAND_STRINGS } from "../../web/src/lib/i18n-brand";
import { nextModuleAfter } from "../../web/src/lib/academy";

describe("Academy", () => {
  it("has five modules with four scenarios each, including a safe and an unclear example", () => {
    expect(modules.map((m) => m.id)).toEqual(["urgency", "impersonation", "credentials", "payment", "authority"]);
    for (const m of modules) {
      expect(m.scenarios).toHaveLength(4);
      expect(m.scenarios.some((s) => s.answer === 0)).toBe(true);
      expect(m.scenarios.some((s) => s.answer === 2)).toBe(true);
    }
    expect(new Set(scenarios.map((s) => s.id)).size).toBe(scenarios.length);
    expect(mixed.length).toBeGreaterThan(5);
    expect(moduleOf("p1")).toBe("payment");
  });
  it("scores only correct submitted answers, per module", () => {
    const urgency = modules[0].scenarios;
    expect(scoreAnswers({}, urgency)).toBe(0);
    expect(scoreAnswers({ u1: 1, u2: 0 }, urgency)).toBe(1);
    expect(scoreAnswers(Object.fromEntries(urgency.map((s) => [s.id, s.answer])), urgency)).toBe(4);
  });
  it("maps known findings, not arbitrary AI claims", () => {
    expect(lessonForFinding("otp_request")).toBe("credentials");
    expect(lessonForFinding("ai_1")).toBeUndefined();
  });
  it("has every translation in five languages", () => {
    for (const table of [ACADEMY_STRINGS, MODULE_STRINGS, BRAND_STRINGS]) {
      expect(Object.keys(table)).toHaveLength(5);
      for (const strings of Object.values(table)) expect(Object.keys(strings).sort()).toEqual(Object.keys(table.en).sort());
    }
    for (const s of scenarios) {
      expect(MODULE_STRINGS.en[`academy.s.${s.id}`]).toBeTruthy();
      expect(MODULE_STRINGS.en[`academy.why.${s.id}`]).toBeTruthy();
    }
  });
  it("every scenario says how it arrived, and the next module is always suggested", () => {
    for (const s of scenarios) expect(["sms", "email", "call", "chat", "letter"]).toContain(s.channel);
    expect(nextModuleAfter("urgency")).toBe("impersonation");
    expect(nextModuleAfter("authority")).toBe("mixed");
    expect(nextModuleAfter("mixed")).toBe("urgency");
  });
  it("has the official slogan in all five languages", () => {
    expect(BRAND_STRINGS.en["brand.slogan"]).toBe("Knowledge is your strongest shield.");
    for (const l of ["uk", "es", "pl", "fr"]) expect(BRAND_STRINGS[l]["brand.slogan"]).toBeTruthy();
  });
});

import { ROUND3_STRINGS } from "../../web/src/lib/i18n-round3";
describe("Round 3 texts", () => {
  it("exist in five languages with the same keys", () => {
    for (const s of Object.values(ROUND3_STRINGS)) expect(Object.keys(s).sort()).toEqual(Object.keys(ROUND3_STRINGS.en).sort());
  });
  it("every highlighted warning sign really appears in that language's practice message", () => {
    for (const [lang, strings] of Object.entries(ROUND3_STRINGS)) {
      for (const [key, value] of Object.entries(strings)) {
        if (!key.startsWith("academy.signs.")) continue;
        const id = key.split(".")[2];
        const text = MODULE_STRINGS[lang][`academy.s.${id}`];
        for (const phrase of value.split("|")) expect(text, `${lang} ${id}: "${phrase}"`).toContain(phrase);
      }
    }
  });
});
