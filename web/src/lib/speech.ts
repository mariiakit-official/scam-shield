// Read-aloud built on the browser's free Web Speech API (no server, nothing sent anywhere).
// One shared reader for the whole app: the header button, report buttons and the floating
// controls bar all use it, so only one thing is read at a time.
import { useSyncExternalStore } from "react";

const VOICE_LANG: Record<string, string> = { en: "en-US", uk: "uk-UA", es: "es-ES", pl: "pl-PL", fr: "fr-FR" };
const RATE_KEY = "scamshield.speechRate";
export const RATE = { min: 0.6, max: 1.4, step: 0.1, default: 0.9 }; // a little slower than normal is easier to follow

export type SpeechStatus = "idle" | "speaking" | "paused";
export interface SpeechState {
  status: SpeechStatus;
  /** Sentence being read now (shown in the controls bar so people can follow along). */
  sentence: string;
  index: number;
  total: number;
  /** Who started reading ("page", "report", "settings"), so each button knows if it is the active one. */
  source: string | null;
  rate: number;
}

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";

function readRate(): number {
  try {
    const n = Number(localStorage.getItem(RATE_KEY));
    if (Number.isFinite(n) && n >= RATE.min && n <= RATE.max) return Math.round(n * 10) / 10;
  } catch {
    /* storage unavailable */
  }
  return RATE.default;
}

let state: SpeechState = { status: "idle", sentence: "", index: 0, total: 0, source: null, rate: readRate() };
let chunks: string[] = [];
let voiceLang = "en-US";
let run = 0; // increases on every start/stop so callbacks from an old utterance are ignored
const listeners = new Set<() => void>();

function set(patch: Partial<SpeechState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

/** Splits text into sentence-sized pieces. Long single utterances get cut off in some browsers. */
export function splitIntoChunks(text: string, max = 220): string[] {
  const sentences = text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?…:;])\s+|(?<=\S)\s+(?=•)/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const s of sentences) {
    if (s.length <= max) {
      out.push(s);
      continue;
    }
    let rest = s;
    while (rest.length > max) {
      let cut = rest.lastIndexOf(", ", max);
      if (cut < max / 2) cut = rest.lastIndexOf(" ", max);
      if (cut < 1) cut = max;
      out.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

function speakChunk(i: number, myRun: number) {
  if (myRun !== run) return;
  if (i >= chunks.length) {
    set({ status: "idle", sentence: "", index: 0, total: 0, source: null });
    return;
  }
  const u = new SpeechSynthesisUtterance(chunks[i]);
  u.lang = voiceLang;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().startsWith(voiceLang.slice(0, 2).toLowerCase()));
  if (voice) u.voice = voice;
  u.rate = state.rate;
  u.onend = () => speakChunk(i + 1, myRun);
  u.onerror = (e) => {
    if (myRun !== run) return;
    if (e.error === "interrupted" || e.error === "canceled") return;
    stopSpeaking();
  };
  set({ sentence: chunks[i], index: i + 1, total: chunks.length });
  window.speechSynthesis.speak(u);
}

/** Starts reading `text`. Returns false when the browser cannot read aloud or there is nothing to read. */
export function speak(text: string, lang = "en", { source = "page" }: { source?: string } = {}) {
  if (!canSpeak()) return false;
  const pieces = splitIntoChunks(text);
  if (!pieces.length) return false;
  window.speechSynthesis.cancel();
  run += 1;
  chunks = pieces;
  voiceLang = VOICE_LANG[lang] || lang;
  set({ status: "speaking", source, index: 0, total: pieces.length, sentence: "" });
  speakChunk(0, run);
  return true;
}

export function pauseSpeaking() {
  if (!canSpeak() || state.status !== "speaking") return;
  window.speechSynthesis.pause();
  set({ status: "paused" });
}

export function resumeSpeaking() {
  if (!canSpeak() || state.status !== "paused") return;
  window.speechSynthesis.resume();
  set({ status: "speaking" });
}

export function togglePause() {
  if (state.status === "speaking") pauseSpeaking();
  else if (state.status === "paused") resumeSpeaking();
}

export function stopSpeaking() {
  run += 1;
  chunks = [];
  if (canSpeak()) window.speechSynthesis.cancel();
  if (state.status !== "idle") set({ status: "idle", sentence: "", index: 0, total: 0, source: null });
}

/** Changes the reading speed (saved on this device). While reading, the current sentence restarts at the new speed. */
export function setSpeechRate(rate: number) {
  const r = Math.round(Math.min(RATE.max, Math.max(RATE.min, rate)) * 10) / 10;
  try {
    localStorage.setItem(RATE_KEY, String(r));
  } catch {
    /* storage unavailable */
  }
  set({ rate: r });
  if (state.status === "speaking" && chunks.length) {
    const i = Math.max(0, state.index - 1);
    window.speechSynthesis.cancel();
    run += 1;
    speakChunk(i, run);
  }
}

export const getSpeechState = () => state;

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** React hook: the reader's current state. */
export function useSpeech(): SpeechState {
  return useSyncExternalStore(subscribe, getSpeechState, getSpeechState);
}

// Text that should not be read: controls, hidden things, and anything marked data-no-read.
const SKIP = "button, input, select, textarea, svg, nav, script, style, [aria-hidden='true'], [hidden], .sr-only, [data-no-read], [role='dialog']";
const BLOCKS = "h1, h2, h3, h4, h5, h6, p, li, dt, dd, th, td, label, legend, figcaption, blockquote, pre, summary, [role='status'], [role='alert']";

/** The readable text of an area of the page, in reading order, one block per line. */
export function readableText(root: Element | null): string {
  if (!root) return "";
  const out: string[] = [];
  root.querySelectorAll(BLOCKS).forEach((el) => {
    if (el.closest(SKIP)) return;
    // Skip blocks inside another block we already took (e.g. a <p> inside an <li>).
    const parentBlock = el.parentElement?.closest(BLOCKS);
    if (parentBlock && root.contains(parentBlock) && !parentBlock.closest(SKIP)) return;
    if (!(el as HTMLElement).getClientRects().length) return; // not visible
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (!text) return;
    out.push(/[.!?…:;]$/.test(text) ? text : `${text}.`);
  });
  return out.join("\n");
}

/** What the header button reads: the selected text if there is any, otherwise the main content. */
export function pageTextToRead(): string {
  const selected = window.getSelection?.()?.toString().trim();
  if (selected) return selected;
  return readableText(document.getElementById("main") || document.querySelector("main"));
}
