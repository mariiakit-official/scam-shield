// AI providers with fake transports: the right request is sent and the engine keeps only grounded findings.
import { describe, expect, it } from "vitest";
import { buildLlm, checkOllama, claudeInvoker, ollamaInvoker } from "../../server/ai/index.ts";
import { analyze, LLM_SCHEMA } from "../../shared/engine.ts";

const MSG = "Hi, this is your bank. Your card is blocked. Reply with your PIN within 1 hour or the account will be closed.";
const fakeAnswer = {
  summary: "Pressure to share a PIN.",
  indicators: [
    { indicator: "PIN request", explanation: "Banks never ask for a PIN.", evidence_quote: "Reply with your PIN" },
    { indicator: "Invented", explanation: "Not in the text", evidence_quote: "send bitcoin to this wallet" },
  ],
  manipulation_methods: ["urgency", "authority"],
};

describe("Claude provider", () => {
  it("forces the report tool with the engine's JSON schema and returns its input", async () => {
    let sent: any;
    const fake = { messages: { create: async (req: any) => ((sent = req), { content: [{ type: "tool_use", id: "t", name: "report_findings", input: fakeAnswer }] }) } };
    const llm = claudeInvoker("key", "claude-test", fake as any);
    const report = await analyze({ message: MSG }, { llm });
    expect(sent.model).toBe("claude-test");
    expect(sent.tool_choice).toEqual({ type: "tool", name: "report_findings" });
    expect(sent.tools[0].input_schema).toEqual(LLM_SCHEMA);
    const ai = report.findings.filter((f) => f.source === "ai");
    expect(ai.map((f) => f.title)).toEqual(["PIN request"]); // the invented quote was dropped by grounding
    expect(["Medium Risk", "High Risk"]).toContain(report.risk_category);
  });
  it("is disabled without an API key", () => {
    const r = buildLlm({ provider: "claude", anthropicKey: "", anthropicModel: "m", ollamaUrl: "", ollamaModel: "" });
    expect(r.llm).toBeNull();
    expect(r.status.ready).toBe(false);
  });
});

describe("Ollama provider", () => {
  it("posts to /api/chat with format=schema and parses the JSON reply", async () => {
    let url = "";
    let body: any;
    const fetchImpl = (async (u: string, init: any) => {
      url = u;
      body = JSON.parse(init.body);
      return new Response(JSON.stringify({ message: { content: JSON.stringify(fakeAnswer) } }));
    }) as unknown as typeof fetch;
    const raw = await ollamaInvoker("http://localhost:11434", "llama3.2", fetchImpl)("prompt", LLM_SCHEMA);
    expect(url).toBe("http://localhost:11434/api/chat");
    expect(body).toMatchObject({ model: "llama3.2", stream: false, format: LLM_SCHEMA });
    expect(raw).toEqual(fakeAnswer);
  });
  it("explains a missing model or a stopped Ollama", async () => {
    const tags = (async () => new Response(JSON.stringify({ models: [{ name: "mistral:latest" }] }))) as unknown as typeof fetch;
    expect(await checkOllama("http://x", "llama3.2", tags)).toMatch(/ollama pull llama3.2/);
    expect(await checkOllama("http://x", "mistral", tags)).toBeNull();
    const down = (async () => { throw new Error("ECONNREFUSED"); }) as unknown as typeof fetch;
    expect(await checkOllama("http://x", "llama3.2", down)).toMatch(/not reachable/);
  });
  it("a failing AI call still returns a rules-based report", async () => {
    const report = await analyze({ message: MSG }, { llm: async () => { throw new Error("boom"); } });
    expect(report.findings.length).toBeGreaterThan(0);
    expect(report.findings.every((f) => f.source !== "ai")).toBe(true);
  });
});
