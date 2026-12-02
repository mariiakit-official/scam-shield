import React, { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { useBusiness } from "@/lib/BusinessContext";
import { errorMessage } from "@/api/backend";
import { ROLES, canChangeRole, canRemoveMember, canInviteWithRole } from "@shared/permissions.ts";
import { Btn, Card, ErrorBox, Field, Loading, SuccessBox, fmtDate } from "@/components/kit";

export default function BusinessTeam() {
  const { t, lang } = useLanguage();
  const { api, can, role, user, reload } = useBusiness();
  const [members, setMembers] = useState<any>(null);
  const [invites, setInvites] = useState<any[]>([]);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("analyst");
  const [emailErr, setEmailErr] = useState("");
  const [lastLink, setLastLink] = useState<any>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [confirm, setConfirm] = useState<any>(null);

  const load = useCallback(async () => {
    try {
      setMembers(await api("members.list"));
      if (can("invitations.view")) setInvites(await api("invitations.list"));
    } catch (e: any) {
      setErr(errorMessage(t, e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const act = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    setErr("");
    setMsg("");
    try {
      await fn();
      await load();
      if (ok) setMsg(ok);
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setBusy("");
      setConfirm(null);
    }
  };

  const invite = () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return setEmailErr(t("team.err.email"));
    setEmailErr("");
    return act("invite", async () => {
      const r = await api("invitations.create", { email: email.trim(), role: inviteRole });
      setLastLink(r);
      setEmail("");
    }, t("business.team.invitedOk"));
  };

  const leave = () => act("leave", async () => { await api("members.leave"); await reload(); });

  if (!members) return err ? <ErrorBox>{err}</ErrorBox> : <Loading label={t("common.loading")} />;
  const assignable = ROLES.filter((r) => r !== "owner" && canInviteWithRole(role!, r));

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-navy-900">{t("business.team.title")}</h2>
      <ErrorBox>{err}</ErrorBox>
      <SuccessBox>{msg}</SuccessBox>

      {can("members.invite") && (
        <Card title={t("business.team.invite")}>
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
            <Field label={t("business.team.email")} required error={emailErr}>
              <input type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label={t("team.role")}>
              <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>{assignable.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}</select>
            </Field>
            <Btn busy={busy === "invite"} onClick={invite}>{t("business.team.inviteBtn")}</Btn>
          </div>
          <p className="mt-2 text-xs text-slate-600">{t("team.inviteHint")}</p>
          {lastLink && (
            <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
              <p>{lastLink.email_sent ? t("team.emailSent") : t("team.emailNotSent")}</p>
              <label htmlFor="invite-link" className="mt-2 block text-xs font-medium">{t("team.link")}</label>
              <div className="mt-1 flex gap-2">
                <input id="invite-link" readOnly value={lastLink.link} className="w-full rounded-md border border-slate-400 bg-white px-2 py-1 font-mono text-xs" onFocus={(e) => e.target.select()} />
                <Btn variant="secondary" onClick={() => navigator.clipboard?.writeText(lastLink.link).then(() => setMsg(t("team.copied")), () => {})}>{t("team.copy")}</Btn>
              </div>
            </div>
          )}
        </Card>
      )}

      <Card title={t("business.team.members")}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t("business.team.members")}</caption>
            <thead className="text-xs uppercase text-slate-700">
              <tr><th scope="col" className="py-2 pr-2">{t("team.name")}</th><th scope="col" className="py-2 pr-2">{t("team.role")}</th><th scope="col" className="py-2 pr-2">{t("team.joined")}</th><th scope="col" className="py-2"><span className="sr-only">{t("team.actions")}</span></th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((m) => {
                const self = m.user_id === user!.id;
                const options = ROLES.filter((r) => r === m.role || canChangeRole(role!, m.role, r, self));
                return (
                  <tr key={m.user_id}>
                    <td className="py-2 pr-2">{m.display_name}{self && ` (${t("common.you")})`}{m.email && <span className="block text-xs text-slate-600">{m.email}</span>}</td>
                    <td className="py-2 pr-2">
                      {options.length > 1 ? (
                        <>
                          <label htmlFor={`role-${m.user_id}`} className="sr-only">{t("team.roleFor", { name: m.display_name })}</label>
                          <select id={`role-${m.user_id}`} value={m.role} disabled={busy === `role:${m.user_id}`} onChange={(e) => act(`role:${m.user_id}`, () => api("members.changeRole", { userId: m.user_id, role: e.target.value }), t("team.roleChanged"))} className="rounded-md border border-slate-400 px-2 py-1 text-sm">
                            {options.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
                          </select>
                        </>
                      ) : (
                        t(`role.${m.role}`)
                      )}
                    </td>
                    <td className="py-2 pr-2 text-xs text-slate-700">{fmtDate(m.joined, lang)}</td>
                    <td className="py-2 text-right">
                      {!self && canRemoveMember(role!, m.role, false) && (confirm === m.user_id ? (
                        <Btn variant="danger" busy={busy === `rm:${m.user_id}`} onClick={() => act(`rm:${m.user_id}`, () => api("members.remove", { userId: m.user_id }), t("team.removed"))}>{t("common.confirm")}</Btn>
                      ) : (
                        <Btn variant="ghost" onClick={() => setConfirm(m.user_id)} aria-label={t("team.removeName", { name: m.display_name })}>{t("team.remove")}</Btn>
                      ))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-3">
          {confirm === "leave" ? (
            <Btn variant="danger" busy={busy === "leave"} onClick={leave}>{t("team.confirmLeave")}</Btn>
          ) : (
            <Btn variant="ghost" onClick={() => setConfirm("leave")}>{t("team.leave")}</Btn>
          )}
        </div>
      </Card>

      {can("invitations.view") && (
        <Card title={t("business.team.invited")}>
          {invites.length === 0 ? (
            <p className="text-sm text-slate-700">{t("team.noInvites")}</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {invites.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>{i.email} · {t(`role.${i.role}`)}</span>
                  <span className="text-xs text-slate-700">{t(`invite.status.${i.status}`)} · {t("business.expires")} {fmtDate(i.expires_at, lang)}</span>
                  {i.status === "pending" && can("invitations.revoke") && (
                    <Btn variant="ghost" busy={busy === `rv:${i.id}`} onClick={() => act(`rv:${i.id}`, () => api("invitations.revoke", { invitationId: i.id }), t("team.revoked"))}>{t("team.revoke")}</Btn>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
