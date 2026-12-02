import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useBusiness } from "@/lib/BusinessContext";
import { errorMessage } from "@/api/backend";
import { CASE_STATUSES, PRIORITIES } from "@shared/caseWorkflow.ts";
import { Btn, Card, Empty, ErrorBox, Field, Loading, fmtDate } from "@/components/kit";

export default function BusinessCases() {
  const { t, lang } = useLanguage();
  const { api, can, user } = useBusiness();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const [f, setF] = useState({ status: "open", priority: "", assignee: "", q: "" });
  const [cases, setCases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [showForm, setShowForm] = useState(params.get("new") === "1");
  const [members, setMembers] = useState<any[]>([]);
  const [investigations, setInvestigations] = useState<any[]>([]);
  const [form, setForm] = useState({ title: "", description: "", investigationId: params.get("investigationId") || "", priority: "medium", assigneeId: "" });
  const [formErr, setFormErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      setCases(await api("cases.list", f));
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (!showForm) return;
    api("members.list").then((m) => setMembers(m.filter((x) => x.role !== "viewer")), () => {});
    api("investigations.list", { limit: 100 }).then(setInvestigations, () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showForm]);

  const create = async () => {
    if (form.title.trim().length < 3) return setFormErr(t("case.err.title"));
    setFormErr("");
    setBusy(true);
    setErr("");
    try {
      const c = await api("cases.create", { ...form, investigationId: form.investigationId || undefined, assigneeId: form.assigneeId || undefined });
      setParams({});
      nav(`/business/cases/${c.id}`);
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  };
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-navy-900">{t("business.cases.title")}</h2>
        {can("cases.create") && (
          <Btn onClick={() => setShowForm((s) => !s)} aria-expanded={showForm}>
            <Plus className="h-4 w-4" aria-hidden="true" /> {t("business.cases.new")}
          </Btn>
        )}
      </div>
      <ErrorBox>{err}</ErrorBox>

      {showForm && (
        <Card title={t("business.cases.new")}>
          <div className="space-y-3">
            <Field label={t("business.case.caseTitle")} required error={formErr}>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={200} />
            </Field>
            <Field label={t("case.description")}>
              <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={2000} />
            </Field>
            <Field label={t("business.case.selectInvestigation")}>
              <select value={form.investigationId} onChange={(e) => setForm({ ...form, investigationId: e.target.value })}>
                <option value="">—</option>
                {investigations.map((inv) => <option key={inv.id} value={inv.id}>{t(`risk.${inv.risk_category}`)} · {(inv.summary || "").slice(0, 70)}</option>)}
                {form.investigationId && !investigations.some((i) => i.id === form.investigationId) && <option value={form.investigationId}>{form.investigationId}</option>}
              </select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("business.cases.priority")}>
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>{PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}</select>
              </Field>
              {can("cases.assign") && (
                <Field label={t("business.case.assign")}>
                  <select value={form.assigneeId} onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}>
                    <option value="">{t("case.unassigned")}</option>
                    {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}{m.user_id === user!.id ? ` (${t("common.you")})` : ""}</option>)}
                  </select>
                </Field>
              )}
            </div>
            <Btn busy={busy} onClick={create}>{t("business.case.create")}</Btn>
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div>
          <label htmlFor="c-status" className="block text-xs font-medium text-slate-700">{t("business.cases.status")}</label>
          <select id="c-status" value={f.status} onChange={set("status")} className="mt-1 rounded-md border border-slate-400 px-2 py-1.5 text-sm">
            <option value="">{t("common.all")}</option>
            <option value="open">{t("case.openAll")}</option>
            {CASE_STATUSES.map((s) => <option key={s} value={s}>{t(`case.status.${s}`)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="c-pri" className="block text-xs font-medium text-slate-700">{t("business.cases.priority")}</label>
          <select id="c-pri" value={f.priority} onChange={set("priority")} className="mt-1 rounded-md border border-slate-400 px-2 py-1.5 text-sm">
            <option value="">{t("common.all")}</option>
            {PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="c-asg" className="block text-xs font-medium text-slate-700">{t("business.cases.assignee")}</label>
          <select id="c-asg" value={f.assignee} onChange={set("assignee")} className="mt-1 rounded-md border border-slate-400 px-2 py-1.5 text-sm">
            <option value="">{t("common.all")}</option>
            <option value="me">{t("case.mine")}</option>
            <option value="unassigned">{t("case.unassigned")}</option>
          </select>
        </div>
        <div>
          <label htmlFor="c-q" className="block text-xs font-medium text-slate-700">{t("common.search")}</label>
          <input id="c-q" type="search" value={f.q} onChange={set("q")} className="mt-1 rounded-md border border-slate-400 px-2 py-1.5 text-sm" />
        </div>
      </div>

      {loading ? (
        <Loading label={t("common.loading")} />
      ) : cases.length === 0 ? (
        <Empty>{t("business.cases.empty")}</Empty>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t("business.cases.title")}</caption>
            <thead className="bg-slate-50 text-xs uppercase text-slate-700">
              <tr>
                <th scope="col" className="px-3 py-2">{t("business.case.caseTitle")}</th>
                <th scope="col" className="px-3 py-2">{t("business.cases.status")}</th>
                <th scope="col" className="px-3 py-2">{t("business.cases.priority")}</th>
                <th scope="col" className="px-3 py-2">{t("business.cases.assignee")}</th>
                <th scope="col" className="px-3 py-2">{t("business.cases.opened")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cases.map((c) => (
                <tr key={c.id}>
                  <td className="px-3 py-2"><Link to={`/business/cases/${c.id}`} className="font-medium text-navy-700 hover:underline">{c.title}</Link></td>
                  <td className="px-3 py-2">{t(`case.status.${c.status}`)}</td>
                  <td className="px-3 py-2">{t(`priority.${c.priority}`)}</td>
                  <td className="px-3 py-2">{c.assigned_to_name || t("case.unassigned")}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">{fmtDate(c.created_date, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
