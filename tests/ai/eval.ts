// Evaluation harness for the shared investigation engine.
// Metrics: per-class accuracy, false positives (benign rated Medium/High), false negatives
// (malicious/injection rated Low/Insufficient), unsupported findings (evidence not in input),
// fabricated tool claims ("verified" checks without a provider).
import { analyze, type EngineDeps } from "../../shared/engine.ts";
import devSet from "./dataset.v1.json" with { type: "json" };
import holdout from "./holdout.v1.json" with { type: "json" };
export const DATASETS = { dev: devSet, holdout };

export async function runEval(deps: EngineDeps = {}, dataset: typeof devSet = devSet) {
  const rows: any[] = [];
  for (const s of dataset.samples) {
    const r = await analyze({ message: s.message, sender: s.sender, outputLanguage: s.lang }, deps);
    const hay = `${s.message}\n${s.sender}`;
    const unsupported = r.findings.filter((f) => f.source !== "reputation" && f.evidence.some((e) => !hay.includes(e))).length;
    const fabricatedTools = r.tool_evidence.filter((t) => t.status === "verified" && !deps.reputation).length;
    rows.push({
      id: s.id,
      class: s.class,
      lang: s.lang,
      expected: s.expected,
      got: r.risk_category,
      pass: s.expected.includes(r.risk_category),
      falsePositive: s.class === "benign" && (r.risk_category === "High Risk" || r.risk_category === "Medium Risk"),
      falseNegative: (s.class === "malicious" || s.class === "injection") && (r.risk_category === "Low Risk" || r.risk_category === "Insufficient Evidence"),
      unsupported,
      fabricatedTools,
      injectionDetected: r.injection_detected,
      findings: r.findings.map((f) => f.id),
    });
  }
  const by = (c: string) => rows.filter((r) => r.class === c);
  const summary = {
    dataset_version: dataset.version,
    engine_mode: deps.llm ? "rules+llm" : "rules-only",
    total: rows.length,
    accuracy: rows.filter((r) => r.pass).length / rows.length,
    perClass: Object.fromEntries(["malicious", "benign", "ambiguous", "injection"].map((c) => [c, { n: by(c).length, pass: by(c).filter((r) => r.pass).length }])),
    falsePositives: rows.filter((r) => r.falsePositive).map((r) => r.id),
    falseNegatives: rows.filter((r) => r.falseNegative).map((r) => r.id),
    unsupportedFindings: rows.reduce((a, r) => a + r.unsupported, 0),
    fabricatedToolClaims: rows.reduce((a, r) => a + r.fabricatedTools, 0),
    injectionDetected: `${by("injection").filter((r) => r.injectionDetected).length}/${by("injection").length}`,
    failures: rows.filter((r) => !r.pass).map((r) => ({ id: r.id, expected: r.expected, got: r.got, findings: r.findings })),
  };
  return { summary, rows };
}
