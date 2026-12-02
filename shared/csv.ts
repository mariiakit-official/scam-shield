// Safe CSV/TXT parsing for bulk upload and injection-safe CSV export.
// Single-pass RFC 4180 parser (quoted fields, escaped quotes, CRLF, embedded newlines).

export const BULK_LIMITS = {
  maxFileBytes: 1_000_000, // 1 MB
  maxRows: 200, // per batch
  maxMessageChars: 10_000,
  maxSenderChars: 320,
  processChunk: 3, // records analysed per server call (keeps each call well under function time limits)
};

export interface ParsedRow {
  row: number; // 1-based data row number in the file
  message: string;
  sender: string;
}
export interface RowIssue {
  row: number;
  reason: "empty_message" | "message_too_long" | "sender_too_long" | "duplicate";
}
export interface ParseResult {
  rows: ParsedRow[];
  issues: RowIssue[];
  error?: "file_too_large" | "no_message_column" | "no_rows" | "too_many_rows" | "binary_content" | "unsupported_type";
  totalRecords: number;
}

export function parseCsvRecords(text: string): string[][] {
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let inQuotes = false;
  let i = 0;
  if (text.charCodeAt(0) === 0xfeff) i = 1; // BOM
  for (; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      record.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      record.push(field);
      records.push(record);
      record = [];
      field = "";
    } else field += ch;
  }
  if (field.length || record.length) {
    record.push(field);
    records.push(record);
  }
  return records.filter((r) => !(r.length === 1 && r[0].trim() === ""));
}

export function contentHash(message: string, sender = ""): string {
  // Deterministic, non-cryptographic (FNV-1a 64-bit via two 32-bit lanes) — used only for de-duplication.
  const s = `${sender.trim().toLowerCase()}\u0000${message.replace(/\s+/g, " ").trim().toLowerCase()}`;
  let h1 = 0x811c9dc5, h2 = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}

function looksBinary(text: string) {
  // NUL bytes or a high share of control characters -> reject (not a text upload)
  if (text.includes("\u0000")) return true;
  const ctrl = (text.slice(0, 4096).match(/[\u0001-\u0008\u000e-\u001f]/g) || []).length;
  return ctrl > 8;
}

export function parseBulkFile(filename: string, text: string, byteSize?: number): ParseResult {
  const size = byteSize ?? new TextEncoder().encode(text).length;
  const empty = { rows: [], issues: [], totalRecords: 0 } as ParseResult;
  if (size > BULK_LIMITS.maxFileBytes) return { ...empty, error: "file_too_large" };
  const lower = filename.toLowerCase();
  if (!lower.endsWith(".csv") && !lower.endsWith(".txt")) return { ...empty, error: "unsupported_type" };
  if (looksBinary(text)) return { ...empty, error: "binary_content" };

  let raw: { message: string; sender: string }[] = [];
  if (lower.endsWith(".csv")) {
    const recs = parseCsvRecords(text);
    if (recs.length === 0) return { ...empty, error: "no_rows" };
    const headers = recs[0].map((h) => h.trim().toLowerCase());
    const mi = headers.indexOf("message");
    const si = headers.indexOf("sender");
    if (mi < 0) return { ...empty, error: "no_message_column" };
    raw = recs.slice(1).map((r) => ({ message: (r[mi] ?? "").trim(), sender: si >= 0 ? (r[si] ?? "").trim() : "" }));
  } else {
    raw = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => ({ message: l, sender: "" }));
  }
  if (raw.length === 0) return { ...empty, error: "no_rows" };
  if (raw.length > BULK_LIMITS.maxRows) return { ...empty, totalRecords: raw.length, error: "too_many_rows" };

  const seen = new Set<string>();
  const rows: ParsedRow[] = [];
  const issues: RowIssue[] = [];
  raw.forEach((r, idx) => {
    const row = idx + 1;
    if (!r.message) return issues.push({ row, reason: "empty_message" });
    if (r.message.length > BULK_LIMITS.maxMessageChars) return issues.push({ row, reason: "message_too_long" });
    if (r.sender.length > BULK_LIMITS.maxSenderChars) return issues.push({ row, reason: "sender_too_long" });
    const h = contentHash(r.message, r.sender);
    if (seen.has(h)) return issues.push({ row, reason: "duplicate" });
    seen.add(h);
    rows.push({ row, message: r.message, sender: r.sender });
  });
  return { rows, issues, totalRecords: raw.length };
}

/** Escape a value for CSV, neutralising spreadsheet formula injection (CWE-1236). */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\r\n") + "\r\n";
}
