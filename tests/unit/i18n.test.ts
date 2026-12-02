import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { DICT, LANGUAGES } from "@/lib/i18n";
import { PERMISSIONS } from "../../shared/permissions.ts";
import { CASE_STATUSES, PRIORITIES } from "../../shared/caseWorkflow.ts";
import { ENGINE_STRINGS } from "../../shared/engineI18n.ts";

const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

describe("i18n coverage — five languages", () => {
  const en = Object.keys(DICT.en);
  it("supports exactly en, uk, es, pl, fr", () => expect(LANGUAGES.map((l) => l.code)).toEqual(["en", "uk", "es", "pl", "fr"]));
  for (const lang of ["uk", "es", "pl", "fr"]) {
    it(`${lang} defines every English UI key`, () => {
      const missing = en.filter((k) => !(k in DICT[lang]));
      expect(missing).toEqual([]);
    });
    it(`${lang} defines every engine report string`, () => {
      expect(Object.keys(ENGINE_STRINGS.en).filter((k) => !(k in ENGINE_STRINGS[lang]))).toEqual([]);
    });
  }
  it("every statically referenced t(\"key\") exists", () => {
    const files = walk("web/src").filter((f) => /\.(jsx?|tsx?)$/.test(f) && !f.includes("components/ui"));
    const used = new Set<string>();
    for (const f of files) for (const m of readFileSync(f, "utf8").matchAll(/\bt\(\s*"([a-zA-Z0-9_.\- ]+)"/g)) used.add(m[1]);
    expect([...used].filter((k) => !(k in DICT.en))).toEqual([]);
  });
  it("every dynamic key family is complete", () => {
    const fam = [
      ...["owner", "admin", "analyst", "viewer"].map((r) => `role.${r}`),
      ...CASE_STATUSES.map((s) => `case.status.${s}`),
      ...PRIORITIES.map((p) => `priority.${p}`),
      ...Object.keys(PERMISSIONS).map((p) => `perm.${p}`),
      ...["Low Risk", "Medium Risk", "High Risk", "Insufficient Evidence"].map((r) => `risk.${r}`),
      ...["Completed", "Partial Result", "Failed"].map((s) => `status.${s}`),
      ...["verified", "derived", "unknown", "failed"].map((s) => `report.provenance.${s}`),
      ...["emails", "phones", "cards", "ibans", "accounts", "otps", "urls"].map((f) => `privacy.field.${f}`),
    ];
    expect(fam.filter((k) => !(k in DICT.en))).toEqual([]);
  });
  it("every backend error code has a translation", () => {
    const codes = new Set<string>();
    for (const f of [...walk("shared"), ...walk("server")]) for (const m of readFileSync(f, "utf8").matchAll(/AppError\("([a-z_]+)"/g)) codes.add(m[1]);
    for (const c of ["not_found", "forbidden", "unauthenticated", "validation"]) codes.add(c);
    expect([...codes].filter((c) => !(`errors.${c}` in DICT.en))).toEqual([]);
  });
  it("every audit action has a translation", () => {
    const acts = new Set<string>();
    for (const m of readFileSync("shared/businessService.ts", "utf8").matchAll(/"([a-z]+\.[a-z_]+)", "(Organization|Membership|Invitation|Investigation|Batch|Case)"/g)) acts.add(m[1]);
    expect(acts.size).toBeGreaterThan(10);
    expect([...acts].filter((a) => !(`audit.${a}` in DICT.en))).toEqual([]);
  });
});
