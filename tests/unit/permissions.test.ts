import { describe, it, expect } from "vitest";
import { can, canChangeRole, canInviteWithRole, canRemoveMember, PERMISSIONS, ROLES } from "../../shared/permissions.ts";
import { allowedTransitions, canTransition, isReopen, requiresResolution } from "../../shared/caseWorkflow.ts";

describe("permission matrix", () => {
  it("every permission lists only known roles and owner has everything", () => {
    for (const [perm, roles] of Object.entries(PERMISSIONS)) {
      for (const r of roles) expect(ROLES).toContain(r);
      expect(can("owner", perm as any)).toBe(true);
    }
  });
  it("viewer is read-only", () => {
    const writes = Object.keys(PERMISSIONS).filter((p) => !/\.view$/.test(p));
    for (const p of writes) expect(can("viewer", p as any), p).toBe(false);
  });
  it("analyst can investigate and work cases but not manage members, reopen or delete", () => {
    expect(can("analyst", "investigations.create")).toBe(true);
    expect(can("analyst", "bulk.run")).toBe(true);
    expect(can("analyst", "cases.update")).toBe(true);
    for (const p of ["members.invite", "members.remove", "members.change_role", "cases.reopen", "cases.delete", "org.update_settings", "audit.view"]) expect(can("analyst", p as any), p).toBe(false);
  });
  it("only owner may delete org or transfer ownership", () => {
    expect(can("admin", "org.delete")).toBe(false);
    expect(can("admin", "org.transfer_ownership")).toBe(false);
  });
  it("null role has nothing", () => expect(can(null, "org.view")).toBe(false));
});

describe("role management rules", () => {
  it("admin cannot grant or remove owner, cannot change self", () => {
    expect(canChangeRole("admin", "analyst", "owner", false)).toBe(false);
    expect(canChangeRole("admin", "owner", "viewer", false)).toBe(false);
    expect(canChangeRole("admin", "analyst", "admin", false)).toBe(true);
    expect(canChangeRole("owner", "owner", "admin", true)).toBe(false);
    expect(canChangeRole("analyst", "viewer", "analyst", false)).toBe(false);
  });
  it("removal rules", () => {
    expect(canRemoveMember("admin", "owner", false)).toBe(false);
    expect(canRemoveMember("owner", "owner", false)).toBe(true);
    expect(canRemoveMember("admin", "admin", true)).toBe(false);
  });
  it("invites never grant owner and admin cannot exceed admin", () => {
    expect(canInviteWithRole("owner", "owner")).toBe(false);
    expect(canInviteWithRole("admin", "admin")).toBe(true);
    expect(canInviteWithRole("analyst", "viewer")).toBe(false);
  });
});

describe("case workflow", () => {
  it("defines the five statuses and reopen", () => {
    expect(canTransition("new", "under_review")).toBe(true);
    expect(canTransition("closed", "resolved")).toBe(false);
    expect(canTransition("closed", "under_review")).toBe(true);
    expect(isReopen("closed", "under_review")).toBe(true);
    expect(isReopen("new", "under_review")).toBe(false);
    expect(requiresResolution("resolved")).toBe(true);
    expect(allowedTransitions("resolved")).toEqual(["closed", "under_review"]);
  });
});
