import React, { useState } from "react";
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "@/lib/LanguageContext";
import PrivacyPreview from "@/components/PrivacyPreview";
import InvestigationReport from "@/components/InvestigationReport";
import { analyze } from "../../shared/engine.ts";

function PP({ text, onAnalyze }: { text: string; onAnalyze: () => void }) {
  const [r, setR] = useState<any[]>([]);
  const [c, setC] = useState(false);
  return <PrivacyPreview text={text} redactions={r} setRedactions={setR} consent={c} setConsent={setC} onAnalyze={onAnalyze} onBack={() => {}} analyzing={false} />;
}
const wrap = (ui: React.ReactElement) => render(<MemoryRouter><LanguageProvider>{ui}</LanguageProvider></MemoryRouter>);

describe("PrivacyPreview", () => {
  it("lists detected personal data, redacts by default, and gates Analyze on consent", () => {
    let called = 0;
    wrap(<PP text="mail jane@x.io now, visit https://a.example" onAnalyze={() => called++} />);
    expect(screen.getByText("jane@x.io")).toBeInTheDocument();
    expect(screen.getByTestId("outgoing-text").textContent).toContain("[REDACTED]");
    expect(screen.getByTestId("outgoing-text").textContent).toContain("https://a.example");
    const btn = screen.getByRole("button", { name: /analy/i });
    expect(btn).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    expect(called).toBe(1);
  });
  it("toggle buttons expose pressed state for screen readers", () => {
    wrap(<PP text="call +1 555 010 1234 today" onAnalyze={() => {}} />);
    const toggle = screen.getByRole("button", { pressed: true });
    fireEvent.click(toggle);
    expect(screen.getByTestId("outgoing-text").textContent).toContain("555 010 1234");
  });
});

describe("InvestigationReport", () => {
  it("renders risk, evidence quotes, check provenance and unknowns from a real engine report", async () => {
    const report = await analyze({ message: "URGENT: verify your password at http://paypa1-login.top now" });
    wrap(<InvestigationReport report={report} meta={{ timestamp: new Date().toISOString() }} />);
    expect(screen.getByTestId("risk-category")).toHaveTextContent("High Risk");
    expect(screen.getAllByText(/Evidence/).length).toBeGreaterThan(0);
    expect(screen.getByText(/no reputation provider is configured/)).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
  });
  it("shows the DEMO banner for simulated reports", () => {
    wrap(<InvestigationReport report={{ risk_category: "Low Risk", investigation_status: "Completed", summary: "s", suspicious_indicators: [] } as any} meta={{ simulated: true, demoLabel: "DEMO — simulated" }} />);
    expect(screen.getByText("DEMO — simulated")).toBeInTheDocument();
  });
});
