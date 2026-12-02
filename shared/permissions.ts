// Company-scoped permission matrix. Enforced server-side in businessService.ts.
// The UI uses the same table only to hide controls; hiding is never the protection.

export const ROLES = ["owner", "admin", "analyst", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_RANK: Record<Role, number> = { owner: 4, admin: 3, analyst: 2, viewer: 1 };

export const PERMISSIONS = {
  "org.view": ["owner", "admin", "analyst", "viewer"],
  "org.update_settings": ["owner", "admin"],
  "org.delete": ["owner"],
  "org.transfer_ownership": ["owner"],
  "members.view": ["owner", "admin", "analyst", "viewer"],
  "members.invite": ["owner", "admin"],
  "members.change_role": ["owner", "admin"],
  "members.remove": ["owner", "admin"],
  "invitations.view": ["owner", "admin"],
  "invitations.revoke": ["owner", "admin"],
  "dashboard.view": ["owner", "admin", "analyst", "viewer"],
  "investigations.view": ["owner", "admin", "analyst", "viewer"],
  "investigations.create": ["owner", "admin", "analyst"],
  "investigations.delete": ["owner", "admin"],
  "bulk.run": ["owner", "admin", "analyst"],
  "cases.view": ["owner", "admin", "analyst", "viewer"],
  "cases.create": ["owner", "admin", "analyst"],
  "cases.update": ["owner", "admin", "analyst"],
  "cases.assign": ["owner", "admin", "analyst"],
  "cases.note": ["owner", "admin", "analyst"],
  "cases.reopen": ["owner", "admin"],
  "cases.delete": ["owner", "admin"],
  "reports.export": ["owner", "admin", "analyst"],
  "audit.view": ["owner", "admin"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function isRole(r: unknown): r is Role {
  return typeof r === "string" && (ROLES as readonly string[]).includes(r);
}

export function can(role: Role | null | undefined, perm: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[perm] as readonly Role[]).includes(role);
}

export function permissionsFor(role: Role): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((p) => can(role, p));
}

/**
 * Can `actor` (role actorRole) set `target` (currently targetRole) to newRole?
 * Rules:
 *  - only an Owner may grant or remove the Owner role
 *  - an Admin may only manage Admin/Analyst/Viewer members and only grant up to Admin
 *  - nobody may change their own role (use transfer-ownership / leave instead)
 */
export function canChangeRole(
  actorRole: Role,
  targetRole: Role,
  newRole: Role,
  isSelf: boolean,
): boolean {
  if (isSelf) return false;
  if (!can(actorRole, "members.change_role")) return false;
  if (actorRole === "owner") return true;
  // admin
  if (targetRole === "owner" || newRole === "owner") return false;
  return true;
}

export function canRemoveMember(actorRole: Role, targetRole: Role, isSelf: boolean): boolean {
  if (isSelf) return false; // use leave
  if (!can(actorRole, "members.remove")) return false;
  if (targetRole === "owner") return actorRole === "owner";
  return true;
}

export function canInviteWithRole(actorRole: Role, inviteRole: Role): boolean {
  if (!can(actorRole, "members.invite")) return false;
  if (inviteRole === "owner") return false; // ownership only via transfer
  if (actorRole === "admin" && ROLE_RANK[inviteRole] > ROLE_RANK.admin) return false;
  return true;
}
