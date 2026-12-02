import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "@/lib/LanguageContext";
import { useBusiness } from "@/lib/BusinessContext";
import { businessApi, errorMessage } from "@/api/backend";
import { Building2, UserPlus } from "lucide-react";
import { Btn, Card, ErrorBox, Field, fmtDate } from "@/components/kit";

export default function BusinessOnboard() {
  const { t, lang } = useLanguage();
  const { invitations, reload, orgs } = useBusiness();
  const nav = useNavigate();
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [fieldErr, setFieldErr] = useState("");

  const create = async () => {
    if (name.trim().length < 2) return setFieldErr(t("business.error.nameRequired"));
    setFieldErr("");
    setBusy("create");
    setErr("");
    try {
      const o = await businessApi("org.create", { name: name.trim(), description: desc.trim() });
      await reload(o.id);
      nav("/business");
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setBusy("");
    }
  };

  const respond = async (inv, accept) => {
    setBusy(inv.id);
    setErr("");
    try {
      if (accept) {
        const r = await businessApi("invitations.accept", { invitationId: inv.id });
        await reload(r.orgId);
        nav("/business");
      } else {
        await businessApi("invitations.decline", { invitationId: inv.id });
        await reload();
      }
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="mx-auto max-w-lg space-y-4 px-4 py-8">
      <ErrorBox>{err}</ErrorBox>
      {invitations.length > 0 && (
        <Card title={t("business.invitedTitle")}>
          <ul className="space-y-3">
            {invitations.map((inv) => (
              <li key={inv.id} className="rounded-md border border-slate-200 p-3">
                <p className="flex items-center gap-2 text-sm text-slate-900">
                  <UserPlus className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  <span>{t("business.invitedLine", { org: inv.organization_name, role: t(`role.${inv.role}`), by: inv.invited_by_name })}</span>
                </p>
                <p className="mt-1 text-xs text-slate-600">{t("business.expires")}: {fmtDate(inv.expires_at, lang)}</p>
                <div className="mt-2 flex gap-2">
                  <Btn busy={busy === inv.id} onClick={() => respond(inv, true)}>{t("business.join")}</Btn>
                  <Btn variant="secondary" disabled={busy === inv.id} onClick={() => respond(inv, false)}>{t("business.decline")}</Btn>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <Building2 className="mx-auto h-10 w-10 text-navy-700" aria-hidden="true" />
        <h2 className="mt-3 text-center text-lg font-semibold text-navy-900">{t("business.createTitle")}</h2>
        <p className="mt-1 text-center text-sm text-slate-700">{t("business.createNotice")}</p>
        <div className="mt-4 space-y-3">
          <Field label={t("business.orgName")} required error={fieldErr}>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
          </Field>
          <Field label={t("business.orgDesc")}>
            <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} maxLength={500} />
          </Field>
          <Btn className="w-full" busy={busy === "create"} onClick={create}>{t("business.create")}</Btn>
          {orgs.length > 0 && <Btn variant="ghost" className="w-full" onClick={() => nav("/business")}>{t("common.cancel")}</Btn>}
        </div>
      </Card>
    </div>
  );
}
