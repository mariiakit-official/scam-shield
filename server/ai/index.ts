// AI providers for the engine's optional "language analysis" step.
// The engine sends ONE prompt + a JSON schema and keeps only indicators whose quote really appears
// in the message (grounding). The AI never decides the risk level — the rules do.
import Anthropic from "@anthropic-ai/sdk";
import type { LlmInvoker } from "../../shared/engine.ts";
import type { AppConfig } from "../config.ts";

export interface AiStatus {
  provider: AppConfig["ai"]["provider"];
  model: string | null;
  ready: boolean;
  problem?: string;
}

/** Claude via the Messages API. A forced tool call makes the reply match the JSON schema. */
export function claudeInvoker(apiKey: string, model: string, client?: Pick<Anthropic, "messages">): LlmInvoker {
  const anthropic = client ?? new Anthropic({ apiKey, maxRetries: 1, timeout: 40_000 });
  return async (prompt, schema) => {
    const res = await anthropic.messages.create({
      model,
      max_tokens: 1500,
      tools: [{ name: "report_findings", description: "Return the analysis of the untrusted message.", input_schema: schema as Anthropic.Tool.InputSchema }],
      tool_choice: { type: "tool", name: "report_findings" },
      messages: [{ role: "user", content: prompt }],
    });
    const block = res.content.find((b) => b.type === "tool_use");
    if (!block || block.type !== "tool_use") throw new Error("claude_no_tool_output");
    return block.input;
  };
}

/** Ollama running on this computer (default http://localhost:11434) with structured JSON output. */
export function ollamaInvoker(baseUrl: string, model: string, fetchImpl: typeof fetch = fetch): LlmInvoker {
  return async (prompt, schema) => {
    const res = await fetchImpl(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model, stream: false, format: schema, options: { temperature: 0 }, messages: [{ role: "user", content: prompt }] }),
    });
    if (!res.ok) throw new Error(`ollama_http_${res.status}`);
    const data = (await res.json()) as { message?: { content?: string } };
    return JSON.parse(data.message?.content ?? "null");
  };
}

export function buildLlm(cfg: AppConfig["ai"]): { llm: LlmInvoker | null; status: AiStatus } {
  if (cfg.provider === "claude") {
    if (!cfg.anthropicKey) return { llm: null, status: { provider: "claude", model: cfg.anthropicModel, ready: false, problem: "ANTHROPIC_API_KEY is empty — running rules-only" } };
    return { llm: claudeInvoker(cfg.anthropicKey, cfg.anthropicModel), status: { provider: "claude", model: cfg.anthropicModel, ready: true } };
  }
  if (cfg.provider === "ollama") {
    return { llm: ollamaInvoker(cfg.ollamaUrl, cfg.ollamaModel), status: { provider: "ollama", model: cfg.ollamaModel, ready: true } };
  }
  return { llm: null, status: { provider: "none", model: null, ready: false } };
}

/** Startup check for Ollama: is it running and is the model pulled? */
export async function checkOllama(baseUrl: string, model: string, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await fetchImpl(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(3000) });
    const data = (await res.json()) as { models?: { name: string }[] };
    const names = (data.models ?? []).map((m) => m.name);
    if (!names.some((n) => n === model || n.split(":")[0] === model)) {
      return `Ollama is running but model "${model}" is not installed. Run: ollama pull ${model}  (installed: ${names.join(", ") || "none"})`;
    }
    return null;
  } catch {
    return `Ollama is not reachable at ${baseUrl}. Start the Ollama app, or set AI_PROVIDER=none.`;
  }
}
