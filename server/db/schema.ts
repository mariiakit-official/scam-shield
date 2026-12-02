// Column map for every table the services use through the Repo interface.
// The SQL migrations in ./migrations create these tables; `npm run db:check`
// compares this map with the live database so the two cannot silently drift.
import type { Collection } from "../../shared/repo.ts";

/** id = nvarchar(36) UUID, datetime = datetime2(3) (ISO string in JS), json = nvarchar(max) holding JSON. */
export type ColType = "id" | "string" | "text" | "int" | "bool" | "datetime" | "json";

export interface TableDef {
  table: string;
  columns: Record<string, ColType>;
}

/** Columns every Repo table has (plus an internal identity column `seq` used only for stable ordering). */
export const BASE_COLUMNS: Record<string, ColType> = { id: "id", created_date: "datetime", updated_date: "datetime" };

export const TABLES: Record<Collection, TableDef> = {
  Organization: {
    table: "Organizations",
    columns: {
      name: "string", description: "text", status: "string", created_by_user_id: "id",
      retention_days: "int", store_message_text: "bool", notifications: "json",
      last_retention_run: "string", deleted_at: "datetime",
    },
  },
  Membership: {
    table: "Memberships",
    columns: { organization_id: "id", user_id: "id", email: "string", display_name: "string", role: "string", status: "string" },
  },
  Invitation: {
    table: "Invitations",
    columns: {
      organization_id: "id", organization_name: "string", email: "string", role: "string", token_hash: "string",
      status: "string", expires_at: "datetime", invited_by_user_id: "id", invited_by_name: "string",
      accepted_by_user_id: "id", accepted_at: "datetime", revoked_at: "datetime",
    },
  },
  Investigation: {
    table: "Investigations",
    columns: {
      organization_id: "id", source: "string", batch_id: "id", message: "text", message_stored: "bool", sender: "string",
      content_hash: "string", risk_category: "string", investigation_status: "string", summary: "text", report: "json",
      output_language: "string", created_by_user_id: "id", created_by_name: "string",
    },
  },
  Batch: {
    table: "Batches",
    columns: {
      organization_id: "id", filename: "string", output_language: "string", total: "int", processed: "int", failed: "int",
      skipped: "int", status: "string", items: "json", created_by_user_id: "id", created_by_name: "string",
    },
  },
  Case: {
    table: "Cases",
    columns: {
      organization_id: "id", title: "string", description: "text", investigation_id: "id", priority: "string", status: "string",
      assigned_to_user_id: "id", assigned_to_name: "string", resolution: "text", closed_at: "datetime",
      created_by_user_id: "id", created_by_name: "string",
    },
  },
  CaseNote: {
    table: "CaseNotes",
    columns: { organization_id: "id", case_id: "id", text: "text", author_user_id: "id", author_name: "string" },
  },
  AuditEvent: {
    table: "AuditEvents",
    columns: {
      organization_id: "id", actor_user_id: "id", actor_name: "string", action: "string",
      target_type: "string", target_id: "id", detail: "json",
    },
  },
  PersonalInvestigation: {
    table: "PersonalInvestigations",
    columns: {
      owner_user_id: "id", message: "text", message_stored: "bool", sender: "string", risk_category: "string",
      investigation_status: "string", summary: "text", report: "json", output_language: "string", redactions_applied: "int",
    },
  },
  UsageCounter: {
    table: "UsageCounters",
    columns: { key: "string", count: "int" },
  },
  RatingFeedback: {
    table: "RatingFeedback",
    columns: {
      user_id: "id", source: "string", organization_id: "id", investigation_id: "id", app_risk: "string", user_risk: "string",
      agrees: "bool", comment: "text", finding_ids: "json", engine_version: "string", ai_used: "bool", message: "text",
      sender: "string", language: "string", status: "string",
    },
  },
};

/** Tables owned by the auth module (not reached through Repo). Listed here so db:check covers them too. */
export const AUTH_TABLES: Record<string, string[]> = {
  Users: ["seq", "id", "email", "full_name", "password_hash", "email_verified", "preferred_language", "created_date", "updated_date"],
  Sessions: ["id", "user_id", "expires_at", "created_date", "last_seen"],
  AuthTokens: ["id", "user_id", "purpose", "token_hash", "expires_at", "used_at", "attempts", "created_date"],
};
