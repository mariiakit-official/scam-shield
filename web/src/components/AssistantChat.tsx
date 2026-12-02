import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { X, Send, Bot, BookOpen } from "lucide-react";
import { useLocation } from "react-router-dom";
import Art from "@/components/brand/Art";
import { SafeMarkdown } from "@/lib/safeMarkdown";
import { useLanguage } from "@/lib/LanguageContext";
import { useAuth } from "@/lib/AuthContext";
import { request } from "@/api/backend";
import { getReportContext, subscribeReportContext } from "@/lib/assistantContext";
import { matchTopic, suggestionsFor, type Topic, type ChatTurn } from "@shared/assistant.ts";

export const OPEN_ASSISTANT_EVENT = "scamshield:open-assistant";

interface Msg { role: "user" | "assistant"; text: string; source?: "ai" | "guide"; showTopics?: boolean }


/** Floating "Ask ScamShield" chat. Guide answers work offline; free-text questions use the AI when it is on. */
export default function AssistantChat() {
  const { t, lang } = useLanguage();
  const { isAuthenticated } = useAuth();
  const report = useSyncExternalStore(subscribeReportContext, getReportContext);
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const openBtn = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  const topics: Topic[] = suggestionsFor(pathname, !!report, report?.lessons ?? []);
  const label = (k: Topic) => (["clicked", "shared", "paid", "why"].includes(k) ? t(`followup.${k}`) : t(`assistant.q.${k}`));
  const guideAnswer = (k: Topic): string => {
    if (k === "clicked") return t("recovery.guidance.link");
    if (k === "shared") return `${t("recovery.guidance.credentials")} ${t("recovery.guidance.otp")}`;
    if (k === "paid") return t("recovery.guidance.money");
    if (k === "why") {
      if (!report) return t("assistant.fallback");
      const intro = t("assistant.whyIntro", { risk: t(`risk.${report.risk}`) });
      return report.findings?.length ? `${intro} ${report.findings.join(" ")}` : `${intro} ${t("assistant.whyNone")}`;
    }
    return t(`assistant.a.${k}`);
  };

  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus(), 0);
    else if (wasOpen.current) openBtn.current?.focus();
    wasOpen.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_ASSISTANT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_ASSISTANT_EVENT, onOpen);
  }, []);

  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [msgs, busy]);

  const askTopic = (k: Topic) => {
    setMsgs((m) => [...m, { role: "user", text: label(k) }, { role: "assistant", text: guideAnswer(k), source: "guide" }]);
  };

  const send = async () => {
    const q = text.trim();
    if (!q || busy) return;
    setText("");
    const history: ChatTurn[] = msgs.slice(-6).map((m) => ({ role: m.role, text: m.text }));
    setMsgs((m) => [...m, { role: "user", text: q }]);
    let reply: Msg | null = null;
    if (isAuthenticated) {
      setBusy(true);
      try {
        const res = await request<{ data: { source: "ai" | "guide"; answer?: string; topic?: Topic | null } }>("POST", "/api/assistant", { question: q, lang, history, report });
        if (res.data.source === "ai" && res.data.answer) reply = { role: "assistant", text: res.data.answer, source: "ai" };
      } catch { /* fall back to the guide below */ }
      setBusy(false);
    }
    if (!reply) {
      const k = matchTopic(q);
      reply = k
        ? { role: "assistant", text: guideAnswer(k), source: "guide" }
        : { role: "assistant", text: isAuthenticated ? t("assistant.fallback") : `${t("assistant.signIn")} ${t("assistant.fallback")}`, source: "guide", showTopics: true };
    }
    setMsgs((m) => [...m, reply!]);
  };

  const chips = (
    <div className="flex flex-wrap gap-2">
      {topics.map((k) => (
        <button key={k} type="button" onClick={() => askTopic(k)} className="rounded-full border border-teal-300 bg-white px-3 py-1 text-left text-xs font-medium text-teal-800 hover:bg-teal-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
          {label(k)}
        </button>
      ))}
    </div>
  );

  if (!open) {
    return (
      <button
        ref={openBtn}
        type="button"
        onClick={() => setOpen(true)}
        className="assistant-launcher brand-surface theme-keep fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 rounded-full border border-violet-300/40 py-1.5 pl-1.5 pr-4 text-sm font-semibold text-white shadow-xl shadow-violet-900/30 transition-transform hover:-translate-y-0.5 focus:outline-none focus-visible:ring-4 focus-visible:ring-teal-300"
      >
        <Art name="assistant" className="h-9 w-9" /> {t("assistant.open")}
      </button>
    );
  }

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="assistant-title"
      className="chat-enter fixed inset-x-2 bottom-2 z-50 flex max-h-[85dvh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-[400px] sm:max-h-[75dvh]"
    >
      <div className={`brand-surface theme-keep flex items-center justify-between gap-2 px-3 py-2.5 text-white ${busy ? "assistant-thinking" : "assistant-art-live"}`}>
        <h2 id="assistant-title" className="flex items-center gap-2.5 font-semibold">
          <Art name="assistant" className="h-10 w-10" />
          <span className="flex flex-col leading-tight">{t("assistant.title")}<span className="text-[11px] font-normal text-teal-200">{t("brand.slogan")}</span></span>
        </h2>
        <button type="button" onClick={() => setOpen(false)} aria-label={t("assistant.close")} title={t("assistant.close")} className="rounded-md p-1.5 hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div ref={log} role="log" aria-live="polite" aria-relevant="additions" className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
        <div className="pop-in flex items-start gap-3 rounded-xl bg-white p-3 text-sm text-slate-800 shadow-sm">
          <Art name="assistant" className="h-10 w-10 shrink-0" />
          <p>{t("assistant.hello")}</p>
        </div>
        {msgs.length === 0 && (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">{t("assistant.suggested")}</p>
            {chips}
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={`max-w-[92%] rounded-xl p-3 text-sm ${m.role === "user" ? "bg-navy-900 text-white" : "bg-white text-slate-800 shadow-sm"}`}>
              <span className="sr-only">{m.role === "user" ? "You: " : `${t("assistant.title")}: `}</span>
              {m.role === "assistant" ? <SafeMarkdown text={m.text} onNavigate={() => { if (window.matchMedia?.("(max-width: 639px)").matches) setOpen(false); }} /> : m.text}
              {m.source && (
                <p className="mt-2 flex items-center gap-1 text-[11px] text-slate-500">
                  {m.source === "ai" ? <Bot className="h-3 w-3" aria-hidden="true" /> : <BookOpen className="h-3 w-3" aria-hidden="true" />}
                  {t(m.source === "ai" ? "assistant.sourceAi" : "assistant.sourceGuide")}
                </p>
              )}
            </div>
            {m.showTopics && <div className="mt-2">{chips}</div>}
          </div>
        ))}
        {busy && <p className="flex items-center gap-2 text-sm text-slate-600" role="status"><span className="inline-block h-2 w-2 animate-pulse rounded-full bg-violet-500" aria-hidden="true" />{t("assistant.thinking")}</p>}
        {msgs.length > 0 && !busy && (
          <details className="text-xs">
            <summary className="cursor-pointer font-medium text-teal-800">{t("assistant.suggested")}</summary>
            <div className="mt-2">{chips}</div>
          </details>
        )}
      </div>

      <form
        className="border-t border-slate-200 bg-white p-3"
        onSubmit={(e) => { e.preventDefault(); send(); }}
      >
        <div className="flex items-end gap-2">
          <label htmlFor="assistant-input" className="sr-only">{t("assistant.placeholder")}</label>
          <textarea
            id="assistant-input"
            ref={input}
            rows={2}
            maxLength={1500}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder={t("assistant.placeholder")}
            className="min-h-[2.75rem] flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-200"
          />
          <button type="submit" disabled={!text.trim() || busy} aria-label={t("assistant.send")} title={t("assistant.send")} className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-navy-900 text-white disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-slate-600">{t("assistant.privacy")}</p>
      </form>
    </section>
  );
}
