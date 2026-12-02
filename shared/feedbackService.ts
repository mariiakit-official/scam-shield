// "Was this rating right?" — users tell us when a risk rating looks wrong, so rules and AI can be improved.
// Privacy: the message text is stored ONLY when the user ticks "share the message", and personal data is
// removed again on the server. Feedback never changes a rating automatically; people review it.
import type { Repo, Rec } from "./repo.ts";
import type { Actor } from "./businessService.ts";
import { AppError, invalid, unauthenticated } from "./errors.ts";
import { detectPersonalData, applyRedactions } from "./redaction.ts";

export const RISKS = ["Low Risk", "Medium Risk", "High Risk", "Insufficient Evidence"] as const;
export const USER_CHOICES = [...RISKS, "Not sure"] as const;
const SOURCES = ["personal", "business"] as const;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function scrub(text: string): string {
  const found = detectPersonalData(text).filter((d) => d.field !== "urls");
  return found.length ? applyRedactions(text, found.map((d) => ({ value: d.value, redact: true }))) : text;
}

export interface FeedbackStats {
  total: number;
  agreed: number;
  agreeRate: number | null;
  matrix: Record<string, Record<string, number>>; // app rating -> user rating -> count
  underRated: number; // users said it should be HIGHER (the risky mistakes)
  overRated: number;
  latestDisagreements: Rec[];
}

const LEVEL: Record<string, number> = { "Low Risk": 1, "Medium Risk": 2, "High Risk": 3 };

export class FeedbackService {
  constructor(private repo: Repo, private admins: string[] = []) {}

  isAdmin(actor: Actor | null) {
    return !!actor?.email && this.admins.map((a) => a.toLowerCase()).includes(actor.email.toLowerCase());
  }

  async submit(actor: Actor | null, p: Record<string, any> = {}) {
    if (!actor?.id) throw unauthenticated();
    const source = SOURCES.includes(p.source) ? p.source : "personal";
    const appRisk = str(p.appRisk, 40);
    if (!(RISKS as readonly string[]).includes(appRisk)) throw invalid("appRisk");
    const agrees = p.agrees === true;
    const userRisk = agrees ? appRisk : str(p.userRisk, 40);
    if (!(USER_CHOICES as readonly string[]).includes(userRisk)) throw invalid("userRisk");
    const comment = scrub(str(p.comment, 1000));
    const findingIds = (Array.isArray(p.findingIds) ? p.findingIds : []).filter((x: unknown) => typeof x === "string").slice(0, 30).map((x: string) => x.slice(0, 60));
    const share = p.shareMessage === true;
    const message = share ? scrub(str(p.message, 10000)) : "";
    const sender = share ? scrub(str(p.sender, 450)) : "";

    let organization_id: string | null = null;
    const investigation_id = str(p.investigationId, 36) || null;
    if (source === "business") {
      organization_id = str(p.orgId, 36);
      if (!organization_id) throw invalid("orgId");
      const member = await this.repo.find("Membership", { organization_id, user_id: actor.id, status: "active" }, { limit: 1 });
      if (!member.length) throw new AppError("forbidden", 403);
      if (investigation_id) {
        const inv = await this.repo.get("Investigation", investigation_id);
        if (!inv || inv.organization_id !== organization_id) throw new AppError("not_found", 404);
      }
    } else if (investigation_id) {
      const inv = await this.repo.get("PersonalInvestigation", investigation_id);
      if (!inv || inv.owner_user_id !== actor.id) throw new AppError("not_found", 404);
    }

    const data = {
      user_id: actor.id, source, organization_id, investigation_id, app_risk: appRisk, user_risk: userRisk, agrees: agrees || userRisk === appRisk,
      comment, finding_ids: findingIds, engine_version: str(p.engineVersion, 40), ai_used: p.aiUsed === true,
      message, sender, language: str(p.language, 10) || "en", status: "new",
    };
    // One answer per person per saved report: answering again updates it.
    if (investigation_id) {
      const prev = await this.repo.find("RatingFeedback", { user_id: actor.id, investigation_id }, { limit: 1 });
      if (prev.length) { await this.repo.update("RatingFeedback", prev[0].id, data); return { id: prev[0].id, updated: true }; }
    }
    const rec = await this.repo.create("RatingFeedback", data);
    return { id: rec.id, updated: false };
  }

  async stats(actor: Actor | null): Promise<FeedbackStats> {
    if (!actor?.id) throw unauthenticated();
    if (!this.isAdmin(actor)) throw new AppError("forbidden", 403);
    const all = await this.repo.find("RatingFeedback", {}, { sort: "-created_date", limit: 5000 });
    const matrix: FeedbackStats["matrix"] = {};
    let agreed = 0, underRated = 0, overRated = 0;
    for (const f of all) {
      (matrix[f.app_risk] ??= {})[f.user_risk] = (matrix[f.app_risk][f.user_risk] ?? 0) + 1;
      if (f.agrees) agreed++;
      const a = LEVEL[f.app_risk], u = LEVEL[f.user_risk];
      if (a && u && u > a) underRated++;
      if (a && u && u < a) overRated++;
    }
    return {
      total: all.length, agreed, agreeRate: all.length ? Math.round((agreed / all.length) * 100) : null, matrix, underRated, overRated,
      latestDisagreements: all.filter((f) => !f.agrees).slice(0, 25).map(({ user_id: _u, ...rest }) => rest as Rec),
    };
  }

  /** Shared messages with the user's label, in the format of tests/ai/dataset.v1.json (for review before adding). */
  async exportForEval(actor: Actor | null) {
    if (!actor?.id) throw unauthenticated();
    if (!this.isAdmin(actor)) throw new AppError("forbidden", 403);
    const all = await this.repo.find("RatingFeedback", {}, { sort: "-created_date", limit: 5000 });
    return {
      note: "Candidate samples from user rating feedback. Review each one before adding it to the evaluation set.",
      samples: all.filter((f) => f.message && f.user_risk !== "Not sure").map((f, i) => ({
        id: `fb${String(i + 1).padStart(3, "0")}`, lang: f.language || "en", sender: f.sender || "", message: f.message,
        expected: [f.user_risk], app_said: f.app_risk, comment: f.comment || "",
      })),
    };
  }

  async handle(actor: Actor | null, action: string, params: Record<string, any> = {}) {
    if (action === "submit") return this.submit(actor, params);
    if (action === "stats") return this.stats(actor);
    if (action === "export") return this.exportForEval(actor);
    if (action === "whoami") return { admin: this.isAdmin(actor) };
    throw new AppError("unknown_action", 400);
  }
}
