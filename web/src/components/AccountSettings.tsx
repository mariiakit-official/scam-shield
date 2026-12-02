import React, { useState } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { useAuth } from "@/lib/AuthContext";
import { authApi } from "@/api/auth";
import { personalApi, errorMessage } from "@/api/backend";
import { Btn, ErrorBox, Field, SuccessBox, downloadBlob } from "@/components/kit";
import { UserCircle } from "lucide-react";

export default function AccountSettings() {
  const { t } = useLanguage();
  const { user, isAuthenticated, updateProfile, logout, navigateToLogin } = useAuth();
  const [name, setName] = useState(user?.full_name || "");
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [del, setDel] = useState("");

  if (!isAuthenticated) {
    return (
      <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 font-semibold text-navy-900"><UserCircle className="h-5 w-5 text-teal-700" aria-hidden="true" />{t("account.title")}</h2>
        <p className="mt-1 text-sm text-slate-700">{t("account.signedOut")}</p>
        <Btn className="mt-3" onClick={navigateToLogin}>{t("auth.signIn")}</Btn>
      </section>
    );
  }

  const run = async (key: string, fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(key);
    setErr("");
    setMsg("");
    try {
      await fn();
      if (okMsg) setMsg(okMsg);
    } catch (e: any) {
      setErr(e?.code ? errorMessage(t, e) : e?.message || t("errors.internal"));
    } finally {
      setBusy("");
    }
  };

  const saveName = () =>
    run("name", async () => {
      if (name.trim().length < 1) throw new Error(t("account.nameRequired"));
      await updateProfile({ full_name: name.trim().slice(0, 100) });
    }, t("account.saved"));

  const changePw = () =>
    run("pw", async () => {
      if (pw.next.length < 8) throw new Error(t("account.pwTooShort"));
      if (pw.next !== pw.confirm) throw new Error(t("account.pwMismatch"));
      await authApi.changePassword(pw.current, pw.next);
      setPw({ current: "", next: "", confirm: "" });
    }, t("account.pwChanged"));

  const exportData = () =>
    run("export", async () => {
      const data = await personalApi("account.export");
      downloadBlob(`scamshield-my-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), "application/json");
    });

  const deleteAccount = () =>
    run("delete", async () => {
      const r = await personalApi("account.deleteData", { confirm: del });
      setMsg(t("account.deleted", { n: r.personal_records_deleted, m: r.memberships_removed }));
      setTimeout(() => logout(true), 1500);
    });

  return (
    <section className="mt-8 space-y-5 rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="account-h">
      <h2 id="account-h" className="flex items-center gap-2 font-semibold text-navy-900"><UserCircle className="h-5 w-5 text-teal-700" aria-hidden="true" />{t("account.title")}</h2>
      <p className="text-sm text-slate-700">{t("account.signedInAs", { email: user!.email })}</p>
      <ErrorBox>{err}</ErrorBox>
      <SuccessBox>{msg}</SuccessBox>

      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label={t("account.name")}>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" />
        </Field>
        <Btn busy={busy === "name"} onClick={saveName}>{t("common.save")}</Btn>
      </div>

      <fieldset className="space-y-3 rounded-lg border border-slate-200 p-4">
        <legend className="px-1 text-sm font-semibold text-slate-800">{t("account.changePassword")}</legend>
        <Field label={t("account.currentPassword")}><input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
        <Field label={t("account.newPassword")} hint={t("account.pwHint")}><input type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
        <Field label={t("account.confirmPassword")}><input type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></Field>
        <Btn variant="secondary" busy={busy === "pw"} onClick={changePw} disabled={!pw.current || !pw.next}>{t("account.changePassword")}</Btn>
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <Btn variant="secondary" busy={busy === "export"} onClick={exportData}>{t("account.export")}</Btn>
        <Btn variant="secondary" onClick={() => logout(true)}>{t("auth.signOut")}</Btn>
      </div>

      <fieldset className="space-y-3 rounded-lg border border-red-300 bg-red-50 p-4">
        <legend className="px-1 text-sm font-semibold text-red-900">{t("account.deleteTitle")}</legend>
        <p className="text-sm text-red-950">{t("account.deleteBody")}</p>
        <Field label={t("account.deleteConfirmLabel")}>
          <input value={del} onChange={(e) => setDel(e.target.value)} autoComplete="off" />
        </Field>
        <Btn variant="danger" busy={busy === "delete"} disabled={del !== "DELETE"} onClick={deleteAccount}>{t("account.deleteBtn")}</Btn>
      </fieldset>
    </section>
  );
}
