import React from "react";
import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { SafeMarkdown, parseBlocks, safeInternalPath } from "@/lib/safeMarkdown";
import { shouldShowIntro, INTRO_KEY } from "@/lib/welcome";
import WelcomeIntro from "@/components/WelcomeIntro";
import { LanguageProvider } from "@/lib/LanguageContext";
import Art from "@/components/brand/Art";

const wrap = (ui: React.ReactElement) => render(<MemoryRouter><LanguageProvider>{ui}</LanguageProvider></MemoryRouter>);

describe("Safe chat formatting", () => {
  it("turns headings, numbered steps and bullets into structure", () => {
    const b = parseBlocks("**Immediate actions**\n1. Call your bank.\n2. Freeze the card.\n\n- tip one\n- tip two\nDone.");
    expect(b.map((x) => x.type)).toEqual(["heading", "ol", "ul", "p"]);
    wrap(<SafeMarkdown text={"**Immediate actions**\n1. Call your **bank**."} />);
    expect(screen.getByText("Immediate actions")).toBeTruthy();
    expect(screen.getByRole("listitem").textContent).toBe("Call your bank.");
  });
  it("never renders HTML from the answer", () => {
    const { container } = wrap(<SafeMarkdown text={'<img src=x onerror="alert(1)"><script>alert(2)</script>'} />);
    expect(container.querySelector("img, script")).toBeNull();
    expect(container.textContent).toContain("<script>");
  });
  it("only makes links to our own pages clickable", () => {
    expect(safeInternalPath("/recovery")).toBe("/recovery");
    expect(safeInternalPath("/learn#payment")).toBe("/learn#payment");
    expect(safeInternalPath("javascript:alert(1)")).toBeNull();
    expect(safeInternalPath("https://evil.example")).toBeNull();
    expect(safeInternalPath("//evil.example")).toBeNull();
    const { container } = wrap(<SafeMarkdown text={"[Recovery](/recovery) and [click](javascript:alert(1)) and [site](https://evil.example)"} />);
    const links = container.querySelectorAll("a");
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("/recovery");
  });
  it("handles malformed or empty answers without crashing", () => {
    expect(parseBlocks(undefined)).toEqual([]);
    expect(parseBlocks("**unclosed bold\n1.")).toHaveLength(1);
  });
});

describe("Living Shield welcome", () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); document.documentElement.classList.remove("reduce-motion", "intro-pending"); window.history.pushState({}, "", "/"); });
  afterEach(() => { vi.useRealTimers(); });
  it("shows on the first visit to the home page only", () => {
    expect(shouldShowIntro()).toBe(true);
    sessionStorage.setItem(INTRO_KEY, "1");
    expect(shouldShowIntro()).toBe(false);
  });
  it("does not interrupt deep links (e.g. sign-in or a shared page)", () => {
    window.history.pushState({}, "", "/login");
    expect(shouldShowIntro()).toBe(false);
  });
  it("is skipped when reduced motion is on (in-app setting)", () => {
    document.documentElement.classList.add("reduce-motion");
    expect(shouldShowIntro()).toBe(false);
  });
  it("is skipped when the in-app reduced-motion setting is saved, even before it is applied to the page", () => {
    localStorage.setItem("scamshield.reducedMotion", "1");
    expect(shouldShowIntro()).toBe(false);
  });
  it("keeps the home page hidden while the logo shows, then reveals it", () => {
    vi.useFakeTimers();
    document.documentElement.classList.add("intro-pending");
    wrap(<WelcomeIntro />);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(document.documentElement.classList.contains("intro-pending")).toBe(true);
    act(() => { vi.advanceTimersByTime(1200); });
    expect(document.documentElement.classList.contains("intro-pending")).toBe(false);
  });
  it("reveals the page at once when there is no intro (deep link)", () => {
    window.history.pushState({}, "", "/learn");
    document.documentElement.classList.add("intro-pending");
    wrap(<WelcomeIntro />);
    expect(document.documentElement.classList.contains("intro-pending")).toBe(false);
  });
  it("can be skipped, removes itself, and does not come back this session", () => {
    vi.useFakeTimers();
    wrap(<WelcomeIntro />);
    expect(screen.getByText("Knowledge is your strongest shield.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Skip intro" }));
    act(() => { vi.advanceTimersByTime(400); });
    expect(screen.queryByText("Knowledge is your strongest shield.")).toBeNull();
    expect(sessionStorage.getItem(INTRO_KEY)).toBe("1");
  });
  it("stays about 3 seconds, then ends by itself", () => {
    vi.useFakeTimers();
    wrap(<WelcomeIntro />);
    act(() => { vi.advanceTimersByTime(2500); });
    expect(screen.getByRole("button", { name: "Skip intro" })).toBeTruthy();
    act(() => { vi.advanceTimersByTime(1200); });
    expect(screen.queryByRole("button", { name: "Skip intro" })).toBeNull();
  });
});

describe("Illustrations", () => {
  it("are decorative (hidden from screen readers) unless given a title", () => {
    const { container } = render(<><Art name="shield" /><Art name="educate" title="Academy" /></>);
    const svgs = container.querySelectorAll("svg");
    expect(svgs[0].getAttribute("aria-hidden")).toBe("true");
    expect(svgs[1].getAttribute("role")).toBe("img");
    expect(svgs[1].getAttribute("aria-label")).toBe("Academy");
  });
});

import { highlightSigns } from "@/pages/AcademyPractice";
describe("Practice warning-sign highlights", () => {
  it("marks each phrase without changing the text", () => {
    const { container } = render(<p>{highlightSigns("Last chance! Pay a $1.99 fee now: (link)", ["Pay a $1.99 fee now", "Last chance!"])}</p>);
    expect(container.textContent).toBe("Last chance! Pay a $1.99 fee now: (link)");
    expect([...container.querySelectorAll("mark")].map((m) => m.textContent)).toEqual(["Last chance!", "Pay a $1.99 fee now"]);
  });
  it("leaves text alone when there is nothing to mark, and never parses HTML", () => {
    const { container } = render(<p>{highlightSigns("<b>hi</b>", ["zzz"])}</p>);
    expect(container.querySelector("b, mark")).toBeNull();
  });
});
