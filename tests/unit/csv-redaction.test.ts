import { describe, it, expect } from "vitest";
import { parseBulkFile, parseCsvRecords, csvCell, toCsv, BULK_LIMITS, contentHash } from "../../shared/csv.ts";
import { detectPersonalData, applyRedactions, defaultChoices } from "../../shared/redaction.ts";

describe("CSV parsing", () => {
  it("handles escaped quotes, commas and embedded newlines (baseline defect D11)", () => {
    const recs = parseCsvRecords('message,sender\n"a ""b"", c",x@y.com\n"line1\nline2",\r\n');
    expect(recs).toEqual([["message", "sender"], ['a "b", c', "x@y.com"], ["line1\nline2", ""]]);
  });
  it("requires a message column", () => {
    expect(parseBulkFile("a.csv", "text,sender\nhi,x").error).toBe("no_message_column");
  });
  it("enforces row limit, size limit and type", () => {
    const many = "message\n" + Array.from({ length: BULK_LIMITS.maxRows + 1 }, (_, i) => `m${i}`).join("\n");
    expect(parseBulkFile("a.csv", many).error).toBe("too_many_rows");
    expect(parseBulkFile("a.csv", "message\nx", BULK_LIMITS.maxFileBytes + 1).error).toBe("file_too_large");
    expect(parseBulkFile("a.exe", "message\nx").error).toBe("unsupported_type");
    expect(parseBulkFile("a.txt", "abc\u0000def").error).toBe("binary_content");
  });
  it("reports per-row issues and de-duplicates", () => {
    const r = parseBulkFile("a.csv", `message,sender\nHello there,a@b.com\n hello   there ,A@B.com\n,\n${"x".repeat(10001)},`);
    expect(r.rows).toHaveLength(1);
    expect(r.issues.map((i) => i.reason).sort()).toEqual(["duplicate", "empty_message", "message_too_long"]);
  });
  it("TXT: one message per line", () => {
    expect(parseBulkFile("a.txt", "one\n\ntwo\r\n").rows.map((r) => r.message)).toEqual(["one", "two"]);
  });
  it("hash is stable and whitespace/case-insensitive", () => {
    expect(contentHash("Hi  There", "X")).toBe(contentHash("hi there", "x"));
  });
});

describe("CSV export", () => {
  it("neutralises formula injection (baseline defect D10)", () => {
    expect(csvCell("=HYPERLINK(\"http://e\")")).toBe(`"'=HYPERLINK(""http://e"")"`);
    expect(csvCell("+1")).toBe(`"'+1"`);
    expect(csvCell("@SUM")).toBe(`"'@SUM"`);
    expect(csvCell("normal")).toBe(`"normal"`);
    expect(toCsv(["a"], [["-2"]])).toBe(`"a"\r\n"'-2"\r\n`);
  });
});

describe("privacy redaction", () => {
  it("detects emails, phones, valid card numbers, OTP codes and URLs", () => {
    const text = "Mail me at jane.doe@mail.com or +1 (555) 010-1234. Card 4111 1111 1111 1111. Your code: 482913. Visit https://example.com/x";
    const fields = detectPersonalData(text).map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(["emails", "phones", "cards", "otps", "urls"]));
  });
  it("ignores digit runs that fail the Luhn check as cards", () => {
    expect(detectPersonalData("Order 1234 5678 9012 3456").some((d) => d.field === "cards")).toBe(false);
  });
  it("keeps URLs by default and redacts the rest", () => {
    const ch = defaultChoices(detectPersonalData("a@b.co https://x.io"));
    expect(ch.find((c) => c.field === "urls")!.redact).toBe(false);
    expect(ch.find((c) => c.field === "emails")!.redact).toBe(true);
  });
  it("applyRedactions replaces every occurrence, longest first", () => {
    expect(applyRedactions("a@b.co and a@b.co.uk", [{ value: "a@b.co", redact: true }, { value: "a@b.co.uk", redact: true }])).toBe("[REDACTED] and [REDACTED]");
  });
});
