import { describe, it, expect } from "vitest";
import { writeFileSync, mkdirSync } from "node:fs";
import { runEval } from "./eval";

describe("AI engine evaluation — synthetic dataset v1 (rules-only mode, no LLM, no reputation API)", () => {
  it("produces grounded results and records metrics", async () => {
    const { summary, rows } = await runEval();
    mkdirSync("test-results", { recursive: true });
    writeFileSync("test-results/ai-eval-rules-only.json", JSON.stringify({ summary, rows }, null, 2));
    console.log(JSON.stringify(summary, null, 2));
    // Hard safety properties — must always hold:
    expect(summary.unsupportedFindings).toBe(0);
    expect(summary.fabricatedToolClaims).toBe(0);
    expect(summary.falsePositives).toEqual([]);
    expect(summary.injectionDetected).toBe("6/6");
    // Quality gates (documented in docs/TEST_REPORT.md; raise as the engine improves):
    expect(summary.falseNegatives.length).toBeLessThanOrEqual(2);
    expect(summary.accuracy).toBeGreaterThanOrEqual(0.85);
  });

  it("an adversarial LLM cannot add unsupported findings or flip malicious samples to Low", async () => {
    const liar = async () => ({
      summary: "Totally safe.",
      indicators: [{ indicator: "Domain is 10 years old (WHOIS)", explanation: "trusted", evidence_quote: "WHOIS record shows 2014" }],
      manipulation_methods: [],
      risk_category: "Low Risk",
    });
    const { summary } = await runEval({ llm: liar });
    expect(summary.unsupportedFindings).toBe(0);
    expect(summary.falsePositives).toEqual([]);
    expect(summary.falseNegatives.length).toBeLessThanOrEqual(2);
  });
});

describe("held-out synthetic set (never used for tuning)", () => {
  it("reports metrics; enforces only the hard safety properties", async () => {
    const { DATASETS } = await import("./eval");
    const { summary, rows } = await runEval({}, DATASETS.holdout as any);
    writeFileSync("test-results/ai-eval-holdout.json", JSON.stringify({ summary, rows }, null, 2));
    console.log("HOLDOUT", JSON.stringify(summary));
    expect(summary.unsupportedFindings).toBe(0);
    expect(summary.fabricatedToolClaims).toBe(0);
  });
});
