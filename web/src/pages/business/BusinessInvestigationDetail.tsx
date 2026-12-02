import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useBusiness } from "@/lib/BusinessContext";
import { errorMessage } from "@/api/backend";
import InvestigationReport from "@/components/InvestigationReport";
import { Btn, Card, ErrorBox, Loading } from "@/components/kit";

export default function BusinessInvestigationDetail() {
  const { id } = useParams();
  const { t } = useLanguage();
  const { api, can, activeOrg } = useBusiness();
  const nav = useNavigate();
  const [rec, setRec] = useState<any>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    api("investigations.get", { id }).then(setRec, (e) => setErr(errorMessage(t, e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const del = async () => {
    setBusy(true);
    try {
      await api("investigations.delete", { id });
      nav("/business/investigations");
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Link to="/business/investigations" className="inline-flex items-center gap-1.5 text-sm text-slate-700 hover:text-slate-950"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> {t("common.back")}</Link>
      <ErrorBox>{err}</ErrorBox>
      {!rec && !err && <Loading label={t("common.loading")} />}
      {rec && (
        <>
          <Card>
            <dl className="grid gap-2 text-sm sm:grid-cols-3">
              <div><dt className="text-xs text-slate-700">{t("business.analyst")}</dt><dd>{rec.created_by_name}</dd></div>
              <div><dt className="text-xs text-slate-700">{t("dash.source")}</dt><dd>{t(`source.${rec.source}`)}</dd></div>
              <div><dt className="text-xs text-slate-700">{t("investigate.label.sender")}</dt><dd className="break-all">{rec.sender || "—"}</dd></div>
            </dl>
            {rec.message_stored ? (
              <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium">{t("history.originalText")}</summary><pre className="mt-2 whitespace-pre-wrap break-words rounded bg-slate-50 p-2 text-xs">{rec.message}</pre></details>
            ) : (
              <p className="mt-3 text-xs text-slate-600">{t("business.textNotStored")}</p>
            )}
          </Card>
          <InvestigationReport
            report={rec.report}
            feedback={{ source: "business", orgId: activeOrg?.id, investigationId: rec.id, message: rec.message_stored ? rec.message : undefined, sender: rec.sender }}
            meta={{ timestamp: rec.created_date }}
            extraActions={
              <>
                {can("cases.create") && <Btn variant="secondary" onClick={() => nav(`/business/cases?new=1&investigationId=${rec.id}`)}>{t("business.case.createFrom")}</Btn>}
                {can("investigations.delete") && !confirm && <Btn variant="ghost" onClick={() => setConfirm(true)}>{t("common.delete")}</Btn>}
                {confirm && <Btn variant="danger" busy={busy} onClick={del}>{t("common.confirmDelete")}</Btn>}
              </>
            }
          />
        </>
      )}
    </div>
  );
}
