// Safe, tiny Markdown for chat answers. Supports **bold**, "**Heading**" lines, "## Heading",
// numbered lists, bullet lists, paragraphs and links to OUR OWN pages only.
// It never creates HTML from text (React escapes everything) and never makes external or
// javascript: links clickable — those are shown as plain text.
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

const INTERNAL = /^\/(investigate|history|learn|recovery|about|settings|accessibility|business)?(#[a-z-]+)?$/;

/** Only links to known app pages (optionally with a #section) are allowed. */
export function safeInternalPath(href: string): string | null {
  const h = href.trim();
  return INTERNAL.test(h) ? h : null;
}

export type Block =
  | { type: "heading"; text: string }
  | { type: "p"; text: string }
  | { type: "ol" | "ul"; items: string[] };

export function parseBlocks(input: unknown): Block[] {
  const text = typeof input === "string" ? input.replace(/\r\n?/g, "\n").slice(0, 6000) : "";
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { type: "ol" | "ul"; items: string[] } | null = null;
  const flushPara = () => { if (para.length) { blocks.push({ type: "p", text: para.join(" ") }); para = []; } };
  const flushList = () => { if (list) { blocks.push(list); list = null; } };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) { flushPara(); flushList(); continue; }
    const heading = line.match(/^#{1,4}\s+(.+)$/) || line.match(/^\*\*([^*]+)\*\*:?$/);
    const ol = line.match(/^\d{1,2}[.)]\s+(.+)$/);
    const ul = line.match(/^[-*•]\s+(.+)$/);
    if (heading) { flushPara(); flushList(); blocks.push({ type: "heading", text: heading[1].trim() }); }
    else if (ol || ul) {
      flushPara();
      const type = ol ? "ol" : "ul";
      if (!list || list.type !== type) { flushList(); list = { type, items: [] }; }
      list.items.push((ol || ul)![1]);
    } else { flushList(); para.push(line); }
  }
  flushPara(); flushList();
  return blocks;
}

/** Inline: **bold** and [label](/internal-page). Everything else stays plain text. */
export function inline(text: string, onNavigate?: () => void): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]{1,80})\]\(([^)\s]{1,200})\)/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<strong key={i++}>{m[1]}</strong>);
    else {
      const path = safeInternalPath(m[3]);
      out.push(path
        ? <Link key={i++} to={path} onClick={onNavigate} className="font-semibold text-teal-700 underline underline-offset-2">{m[2]}</Link>
        : `${m[2]} (${m[3]})`);
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function SafeMarkdown({ text, onNavigate }: { text: string; onNavigate?: () => void }) {
  const blocks = parseBlocks(text);
  if (!blocks.length) return null;
  return (
    <div className="space-y-2">
      {blocks.map((b, i) => {
        if (b.type === "heading") return <p key={i} className="font-semibold text-navy-900">{inline(b.text, onNavigate)}</p>;
        if (b.type === "p") return <p key={i}>{inline(b.text, onNavigate)}</p>;
        const Tag = b.type;
        return (
          <Tag key={i} className={`${b.type === "ol" ? "list-decimal" : "list-disc"} space-y-1 pl-5`}>
            {b.items.map((it, j) => <li key={j}>{inline(it, onNavigate)}</li>)}
          </Tag>
        );
      })}
    </div>
  );
}
