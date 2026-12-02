// Client-side PDF generation with an embedded Unicode font (DejaVu Sans, free license)
// so Ukrainian/Polish/Spanish/French text renders correctly. The font is fetched lazily,
// only when the user actually exports a PDF.
import fontUrl from "dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url";

async function loadFontBase64() {
  const buf = await (await fetch(fontUrl)).arrayBuffer();
  let bin = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function newDoc(orientation: "portrait" | "landscape" = "portrait") {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation, unit: "pt", format: "a4" });
  doc.addFileToVFS("DejaVuSans.ttf", await loadFontBase64());
  doc.addFont("DejaVuSans.ttf", "DejaVu", "normal");
  doc.setFont("DejaVu", "normal");
  return doc;
}

function writer(doc) {
  const margin = 40;
  const width = doc.internal.pageSize.getWidth() - margin * 2;
  const height = doc.internal.pageSize.getHeight();
  let y = margin;
  const line = (text, size = 10, gap = 4) => {
    doc.setFontSize(size);
    for (const l of doc.splitTextToSize(String(text ?? ""), width)) {
      if (y > height - margin) {
        doc.addPage();
        y = margin;
      }
      doc.text(l, margin, y);
      y += size + gap;
    }
  };
  return { line, space: (n = 8) => (y += n) };
}

/** Investigation report PDF (personal or business). */
export async function reportToPdf(report, meta, t, filename) {
  const doc = await newDoc();
  const w = writer(doc);
  w.line(`${t("app.name")} — ${t("report.title")}`, 16);
  if (meta?.simulated) w.line(t("demo.banner"), 11);
  w.line(`${t("report.timestamp")}: ${new Date(meta?.timestamp || Date.now()).toLocaleString()}`, 9);
  w.space();
  w.line(`${t("report.risk")}: ${t(`risk.${report.risk_category}`)}    ${t("report.status")}: ${t(`status.${report.investigation_status}`)}`, 12);
  w.space();
  w.line(t("report.summary"), 12);
  w.line(report.summary);
  if (report.ai_summary) {
    w.line(`${t("report.aiSummary")}: ${report.ai_summary}`);
  }
  w.space();
  w.line(t("report.findings"), 12);
  for (const f of report.findings || report.suspicious_indicators || []) {
    w.line(`• ${f.title || f.indicator} [${t(`report.source.${f.source || "message"}`)}]`, 10, 2);
    w.line(`  ${f.explanation}`, 9, 2);
    if (f.evidence?.length) w.line(`  ${t("report.evidenceQuote")}: ${f.evidence.map((e) => `“${e}”`).join(", ")}`, 9);
  }
  w.space();
  w.line(t("report.checks"), 12);
  for (const c of report.tool_evidence || []) w.line(`• ${c.check} — ${t(`report.provenance.${c.status}`)}: ${c.detail}`, 9);
  if (report.unknowns?.length) {
    w.space();
    w.line(t("report.unknowns"), 12);
    for (const u of report.unknowns) w.line(`• ${u}`, 9);
  }
  w.space();
  w.line(t("report.actions"), 12);
  (report.recommended_actions || []).forEach((a, i) => w.line(`${i + 1}. ${a}`, 9));
  w.space();
  w.line(t("report.disclaimer"), 8);
  doc.save(filename);
}

/** Tabular organisation report PDF. */
export async function tableToPdf({ title, subtitle, headers, rows }, filename) {
  const doc = await newDoc("landscape");
  const w = writer(doc);
  w.line(title, 15);
  w.line(subtitle, 9);
  w.space();
  for (const r of rows) {
    w.line(headers.map((h, i) => `${h}: ${r[i] ?? ""}`).join("  |  "), 8, 3);
    w.space(4);
  }
  if (!rows.length) w.line("—");
  doc.save(filename);
}
