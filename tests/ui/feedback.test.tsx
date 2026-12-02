import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LanguageProvider } from "@/lib/LanguageContext";

const auth = { isAuthenticated: true };
vi.mock("@/lib/AuthContext", () => ({ useAuthOptional: () => auth }));
const calls: any[] = [];
vi.mock("@/api/backend", () => ({
  request: vi.fn(async (_m: string, _p: string, body: any) => { calls.push(body); return { data: { id: "f1" } }; }),
  errorMessage: () => "error",
}));
import RatingFeedback from "@/components/RatingFeedback";

const report = { risk_category: "Medium Risk", engine_version: "2.0.0", findings: [{ id: "urgency", source: "message" }] };
const wrap = (ui: React.ReactElement) => render(<LanguageProvider>{ui}</LanguageProvider>);

describe("Was this rating right?", () => {
  beforeEach(() => { calls.length = 0; auth.isAuthenticated = true; });

  it("is hidden when signed out", () => {
    auth.isAuthenticated = false;
    const { container } = wrap(<RatingFeedback report={report} target={{ source: "personal" }} />);
    expect(container.textContent).toBe("");
  });

  it("Yes sends agreement with the app's rating and the warning-sign ids, never the message", async () => {
    wrap(<RatingFeedback report={report} target={{ source: "personal", message: "secret" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    await screen.findByText(/Thank you/);
    expect(calls[0].action).toBe("submit");
    expect(calls[0].params).toMatchObject({ appRisk: "Medium Risk", agrees: true, userRisk: "Medium Risk", findingIds: ["urgency"], shareMessage: false });
    expect(calls[0].params.message).toBeUndefined();
  });

  it("No asks what it should be; message is sent only after ticking the box", async () => {
    wrap(<RatingFeedback report={report} target={{ source: "personal", message: "Pay now", sender: "x@y.test" }} />);
    fireEvent.click(screen.getByRole("button", { name: "No" }));
    const send = screen.getByRole("button", { name: "Send feedback" });
    expect((send as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByLabelText("Medium Risk")).toBeNull(); // can't pick the same rating
    fireEvent.click(screen.getByLabelText("High Risk"));
    fireEvent.change(screen.getByLabelText(/What did we miss/), { target: { value: "urgent bank message" } });
    fireEvent.click(screen.getByLabelText(/Share the message text/));
    fireEvent.click(send);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].params).toMatchObject({ agrees: false, userRisk: "High Risk", comment: "urgent bank message", shareMessage: true, message: "Pay now", sender: "x@y.test" });
  });

  it("does not offer sharing when there is no message text", () => {
    wrap(<RatingFeedback report={report} target={{ source: "business", orgId: "o1", investigationId: "i1" }} />);
    fireEvent.click(screen.getByRole("button", { name: "No" }));
    expect(screen.queryByLabelText(/Share the message text/)).toBeNull();
  });
});
