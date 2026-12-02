import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "@/lib/LanguageContext";
import { useBusiness } from "@/lib/BusinessContext";
import { errorMessage } from "@/api/backend";
import { permissionsFor } from "@shared/permissions.ts";
import { Btn, Card, ErrorBox, Field, Loading, SuccessBox, fmtDate } from "@/components/kit";

export default function BusinessSettings() {
  const { t, lang } = useLanguage();
  const { api, can, role, reload, user } = useBusiness();
  const nav = useNavigate();
  const [org, setOrg] = useState<any>(null);
  const [form, setForm] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [audit, setAudit] = useState<any[]>([]);
  const [transferTo, setTransferTo] = useState("");
  const [confirmName, setConfirmName] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const r = await api("org.get");
        setOrg(r.org);
        setForm({ name: r.org.name, description: r.org.description || "", retention_days: r.org.retention_days ?? 365, store_message_text: r.org.store_message_text !== false, notifications: { case_assigned: !!r.org.notifications?.case_assigned, high_risk_detected: !!r.org.notifications?.high_risk_detected } });
        setMembers(await api("members.list"));
        if (can("audit.view")) setAudit(await api("audit.list"));
      } catch (e: any) {
        setErr(errorMessage(t, e));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    setErr("");
    setMsg("");
    try {
      await fn();
      if (ok) setMsg(ok);
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setBusy("");
    }
  };

  if (!form) return err ? <ErrorBox>{err}</ErrorBox> : <Loading label={t("common.loading")} />;
  const editable = can("org.update_settings");

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-navy-900">{t("orgset.title")}</h2>
      <ErrorBox>{err}</ErrorBox>
      <SuccessBox>{msg}</SuccessBox>

      <Card title={t("orgset.general")}>
        <fieldset disabled={!editable} className="space-y-3">
          <Field label={t("business.orgName")} required><input value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label={t("business.orgDesc")}><textarea rows={2} maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label={t("orgset.retention")} hint={t("orgset.retentionHint")}>
            <input type="number" min={30} max={1825} value={form.retention_days} onChange={(e) => setForm({ ...form, retention_days: e.target.value })} />
          </Field>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={form.store_message_text} onChange={(e) => setForm({ ...form, store_message_text: e.target.checked })} />{t("orgset.storeText")}</label>
          <fieldset className="space-y-2 rounded-md border border-slate-200 p-3">
            <legend className="px-1 text-sm font-semibold">{t("orgset.notifications")}</legend>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={form.notifications.case_assigned} onChange={(e) => setForm({ ...form, notifications: { ...form.notifications, case_assigned: e.target.checked } })} />{t("orgset.notifyAssigned")}</label>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" checked={form.notifications.high_risk_detected} onChange={(e) => setForm({ ...form, notifications: { ...form.notifications, high_risk_detected: e.target.checked } })} />{t("orgset.notifyHighRisk")}</label>
          </fieldset>
          {editable && <Btn busy={busy === "save"} onClick={() => run("save", async () => { await api("org.updateSettings", { ...form, retention_days: Number(form.retention_days) }); await reload(org.id); }, t("account.saved"))}>{t("common.save")}</Btn>}
        </fieldset>
        {!editable && <p className="mt-2 text-xs text-slate-600">{t("orgset.readOnly")}</p>}
      </Card>

      <Card title={t("orgset.permissions")}>
        <p className="text-sm text-slate-700">{t("orgset.yourPerms", { role: t(`role.${role}`) })}</p>
        <ul className="mt-2 flex flex-wrap gap-1">{permissionsFor(role!).map((p) => <li key={p} className="rounded bg-slate-100 px-2 py-0.5 text-xs">{t(`perm.${p}`)}</li>)}</ul>
      </Card>

      {can("org.transfer_ownership") && (
        <Card title={t("orgset.transfer")}>
          <p className="mb-2 text-sm text-slate-700">{t("orgset.transferHint")}</p>
          <div className="flex flex-wrap items-end gap-2">
            <Field label={t("orgset.newOwner")}>
              <select value={transferTo} onChange={(e) => setTransferTo(e.target.value)}>
                <option value="">—</option>
                {members.filter((m) => m.user_id !== user!.id).map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name} ({t(`role.${m.role}`)})</option>)}
              </select>
            </Field>
            <Btn variant="secondary" disabled={!transferTo} busy={busy === "transfer"} onClick={() => run("transfer", async () => { await api("org.transferOwnership", { toUserId: transferTo }); await reload(org.id); }, t("orgset.transferred"))}>{t("orgset.transferBtn")}</Btn>
          </div>
        </Card>
      )}

      {can("org.delete") && (
        <Card title={t("orgset.delete")} className="border-red-300">
          <p className="mb-2 text-sm text-red-900">{t("orgset.deleteHint", { name: org.name })}</p>
          <Field label={t("orgset.typeName")}><input value={confirmName} onChange={(e) => setConfirmName(e.target.value)} autoComplete="off" /></Field>
          <Btn className="mt-2" variant="danger" disabled={confirmName !== org.name} busy={busy === "delete"} onClick={() => run("delete", async () => { await api("org.delete", { confirmName }); await reload(); nav("/business"); })}>{t("orgset.deleteBtn")}</Btn>
        </Card>
      )}

      {can("audit.view") && (
        <Card title={t("orgset.audit")}>
          <ul className="max-h-72 space-y-1 overflow-auto text-sm">
            {audit.map((a) => <li key={a.id}><span className="text-xs text-slate-600">{fmtDate(a.created_date, lang)}</span> — <span className="font-medium">{a.actor_name}</span>: {t(`audit.${a.action}`)}</li>)}
          </ul>
        </Card>
      )}
    </div>
  );
}
