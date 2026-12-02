import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useLanguage } from "@/lib/LanguageContext";
import { useAuth } from "@/lib/AuthContext";
import { businessApi, errorMessage } from "@/api/backend";
import { Btn, ErrorBox } from "@/components/kit";
import { UserPlus } from "lucide-react";

export default function InviteAccept() {
  const { t } = useLanguage();
  const { isAuthenticated, user, navigateToLogin } = useAuth();
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const accept = async () => {
    setBusy(true);
    setErr("");
    try {
      const r = await businessApi("invitations.accept", { token });
      try {
        localStorage.setItem(`scamshield.activeOrg.${user!.id}`, r.orgId);
      } catch { /* ignore */ }
      nav("/business", { replace: true });
    } catch (e: any) {
      setErr(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <UserPlus className="mx-auto h-10 w-10 text-teal-700" aria-hidden="true" />
      <h1 className="mt-3 text-xl font-bold text-navy-900">{t("invite.title")}</h1>
      {!token ? (
        <p className="mt-2 text-sm text-slate-700">{t("errors.invitation_invalid")}</p>
      ) : !isAuthenticated ? (
        <>
          <p className="mt-2 text-sm text-slate-700">{t("invite.signinFirst")}</p>
          <Btn className="mt-4" onClick={navigateToLogin}>{t("auth.signIn")}</Btn>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-slate-700">{t("invite.signedInAs", { email: user!.email })}</p>
          <div className="mt-4 space-y-3">
            <ErrorBox>{err}</ErrorBox>
            <Btn busy={busy} onClick={accept}>{t("invite.accept")}</Btn>
          </div>
        </>
      )}
    </div>
  );
}
