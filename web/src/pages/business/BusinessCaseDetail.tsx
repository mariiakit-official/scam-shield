import React, { useCallback, useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useBusiness } from "@/lib/BusinessContext";
import { errorMessage } from "@/api/backend";
import { PRIORITIES, requiresResolution, isReopen } from "@shared/caseWorkflow.ts";
import InvestigationReport from "@/components/InvestigationReport";
import { Btn, Card, ErrorBox, Field, Loading, SuccessBox, fmtDate } from "@/components/kit";

export default function BusinessCaseDetail() {
  const { id } = useParams();
  const { t, lang } = useLanguage();
  const { api, can, activeOrg } = useBusiness();
  const nav = useNavigate();
  const [data, setData] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [note, setNote] = useState("");
  const [nextStatus, setNextStatus] = useState("");
  const [resolution, setResolution] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api("cases.get", { caseId: id });
      setData(d);
      setNextStatus("");
    } catch (e: any) {
      setErr(errorMessage(t, e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => {
    load();
    api("members.list").then((m) => setMembers(m.filter((x) => x.role !== "viewer")), () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    }
  };

  if (!data) return err ? <ErrorBox>{err}</ErrorBox> : <Loading label={t("common.loading")} />;
  const c = data.case;
  const transitions = data.allowedTransitions.filter((s: any) => !isReopen(c.status, s) || can("cases.reopen"));
  const needRes = !!nextStatus && requiresResolution(nextStatus as any);

  return (
    <div className="space-y-4">
      <Link to="/business/cases" className="inline-flex items-center gap-1.5 text-sm text-slate-700 hover:text-slate-950"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> {t("business.case.back")}</Link>
      <ErrorBox>{err}</ErrorBox>
      <SuccessBox>{msg}</SuccessBox>

      <Card>
        <h2 className="text-lg font-semibold text-navy-900">{c.title}</h2>
        {c.description && <p className="mt-1 text-sm text-slate-700">{c.description}</p>}
        <p className="mt-1 text-xs text-slate-600">{t("case.createdBy", { name: c.created_by_name, date: fmtDate(c.created_date, lang) })}</p>
        <dl className="mt-3 grid gap-3 sm:grid-cols-3">
          <div><dt className="text-xs font-medium uppercase text-slate-700">{t("business.case.status")}</dt><dd className="text-sm font-semibold" data-testid="case-status">{t(`case.status.${c.status}`)}</dd></div>
          <div><dt className="text-xs font-medium uppercase text-slate-700">{t("business.cases.priority")}</dt><dd className="text-sm">{t(`priority.${c.priority}`)}</dd></div>
          <div><dt className="text-xs font-medium uppercase text-slate-700">{t("business.cases.assignee")}</dt><dd className="text-sm">{c.assigned_to_name || t("case.unassigned")}</dd></div>
        </dl>
        {c.resolution && <p className="mt-3 rounded-md bg-slate-50 p-2 text-sm"><span className="font-medium">{t("business.case.resolution")}:</span> {c.resolution}</p>}
      </Card>

      {(can("cases.update") || can("cases.assign")) && (
        <Card title={t("case.manage")}>
          <div className="grid gap-4 md:grid-cols-3">
            {can("cases.update") && (
              <div className="space-y-2">
                <Field label={t("case.moveTo")}>
                  <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                    <option value="">—</option>
                    {transitions.map((s) => <option key={s} value={s}>{isReopen(c.status, s) ? `${t("case.reopen")}: ` : ""}{t(`case.status.${s}`)}</option>)}
                  </select>
                </Field>
                {needRes && (
                  <Field label={t("business.case.resolution")} required>
                    <textarea rows={2} value={resolution} onChange={(e) => setResolution(e.target.value)} maxLength={2000} />
                  </Field>
                )}
                <Btn busy={busy === "status"} disabled={!nextStatus || (needRes && !resolution.trim() && !c.resolution)} onClick={() => act("status", () => api("cases.update", { caseId: c.id, status: nextStatus, resolution }), t("case.updated"))}>{t("case.apply")}</Btn>
              </div>
            )}
            {can("cases.update") && (
              <Field label={t("business.cases.priority")}>
                <select value={c.priority} disabled={busy === "priority"} onChange={(e) => act("priority", () => api("cases.update", { caseId: c.id, priority: e.target.value }), t("case.updated"))}>
                  {PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}
                </select>
              </Field>
            )}
            {can("cases.assign") && (
              <Field label={t("business.case.assign")}>
                <select value={c.assigned_to_user_id || ""} disabled={busy === "assign"} onChange={(e) => act("assign", () => api("cases.update", { caseId: c.id, assigneeId: e.target.value || null }), t("case.updated"))}>
                  <option value="">{t("case.unassigned")}</option>
                  {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
                </select>
              </Field>
            )}
          </div>
        </Card>
      )}

      {data.investigation && (
        <Card title={t("business.case.investigation")}>
          <Link className="text-sm underline" to={`/business/investigations/${data.investigation.id}`}>{t("case.openInvestigation")}</Link>
          <div className="mt-3"><InvestigationReport report={data.investigation.report} meta={{ timestamp: data.investigation.created_date }} feedback={{ source: "business", orgId: activeOrg?.id, investigationId: data.investigation.id }} /></div>
        </Card>
      )}

      <Card title={t("business.case.notes")}>
        <ul className="mb-3 space-y-2">
          {data.notes.map((n) => (
            <li key={n.id} className="rounded-md bg-slate-50 p-2 text-sm">
              <p className="whitespace-pre-wrap text-slate-900">{n.text}</p>
              <p className="mt-0.5 text-xs text-slate-600">{n.author_name} · {fmtDate(n.created_date, lang)}</p>
            </li>
          ))}
          {data.notes.length === 0 && <li className="text-sm text-slate-600">{t("case.noNotes")}</li>}
        </ul>
        {can("cases.note") && (
          <>
            <Field label={t("case.addNoteLabel")}>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={5000} placeholder={t("business.case.notePlaceholder")} />
            </Field>
            <Btn className="mt-2" busy={busy === "note"} disabled={!note.trim()} onClick={() => act("note", async () => { await api("cases.addNote", { caseId: c.id, text: note }); setNote(""); })}>{t("business.case.addNote")}</Btn>
          </>
        )}
      </Card>

      <Card title={t("case.activity")}>
        <ol className="space-y-1 text-sm">
          {data.activity.map((a) => (
            <li key={a.id}>
              <span className="text-xs text-slate-600">{fmtDate(a.created_date, lang)}</span> — <span className="font-medium">{a.actor_name}</span>: {t(`audit.${a.action}`)}
              {a.detail?.status?.from && <> ({t(`case.status.${a.detail.status.from}`)} → {t(`case.status.${a.detail.status.to}`)})</>}
              {a.detail?.priority?.from && <> ({t(`priority.${a.detail.priority.from}`)} → {t(`priority.${a.detail.priority.to}`)})</>}
              {a.action === "case.updated" && a.detail?.assignee !== undefined && <> ({t("case.reassigned")})</>}
            </li>
          ))}
        </ol>
      </Card>

      {can("cases.delete") && (
        <div>
          {!confirmDel ? (
            <Btn variant="ghost" onClick={() => setConfirmDel(true)}>{t("case.delete")}</Btn>
          ) : (
            <Btn variant="danger" busy={busy === "del"} onClick={async () => { setBusy("del"); try { await api("cases.delete", { caseId: c.id }); nav("/business/cases"); } catch (e: any) { setErr(errorMessage(t, e)); setBusy(""); } }}>{t("common.confirmDelete")}</Btn>
          )}
        </div>
      )}
    </div>
  );
}
