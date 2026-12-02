import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { authApi } from "@/api/auth";
import { errorMessage, type ApiError } from "@/api/backend";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus, Mail, Lock, Loader2 } from "lucide-react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import AuthLayout from "@/components/AuthLayout";
import { useLanguage } from "@/lib/LanguageContext";
import { toast } from "@/components/ui/use-toast";
import { safeReturnTo } from "@/lib/authReturnTo";

const CODE_MINUTES = 15;

export default function Register() {
  const { t } = useLanguage();
  const { setSignedIn } = useAuth();
  const navigate = useNavigate();
  // /register?verify=<email> comes from Login when the account exists but is not verified yet.
  const verifyEmail = new URLSearchParams(window.location.search).get("verify") ?? "";
  const [email, setEmail] = useState(verifyEmail);
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showOtp, setShowOtp] = useState(!!verifyEmail);
  const [otpCode, setOtpCode] = useState("");
  // The emailed code works for 15 minutes (server/auth/store.ts). Show the time left and warn before it runs out.
  const [codeSentAt, setCodeSentAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!showOtp) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [showOtp]);
  const secondsLeft = Math.max(0, Math.ceil((codeSentAt + CODE_MINUTES * 60_000 - now) / 1000));
  const timeLeft = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;
  const codeStage = secondsLeft === 0 ? "expired" : secondsLeft <= 120 ? "soon" : "ok";

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError(t("account.pwTooShort"));
      return;
    }
    if (password !== confirmPassword) {
      setError(t("account.pwMismatch"));
      return;
    }
    setLoading(true);
    try {
      await authApi.register(email, password, fullName.trim() || undefined);
      setCodeSentAt(Date.now());
      setNow(Date.now());
      setShowOtp(true);
    } catch (err: any) {
      setError((err as ApiError).code === "email_taken" ? errorMessage(t, err) : errorMessage(t, err));
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    setError("");
    setLoading(true);
    try {
      setSignedIn(await authApi.verify(email, otpCode));
      navigate(safeReturnTo(), { replace: true });
    } catch (err: any) {
      const code = (err as ApiError).code;
      setError(code === "invalid_code" ? t("auth.err.otp") : errorMessage(t, err));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError("");
    try {
      await authApi.resend(email);
      setCodeSentAt(Date.now());
      setNow(Date.now());
      setOtpCode("");
      toast({
        title: t("auth.codeSent"),
        description: t("auth.codeSentBody"),
      });
    } catch (err: any) {
      setError(t("errors.network"));
    }
  };

  if (showOtp) {
    return (
      <AuthLayout
        icon={Mail}
        title={t("auth.verify.title")}
        subtitle={t("auth.verify.subtitle", { email })}
      >
        {error && (
          <div role="alert" className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
            {error}
          </div>
        )}
        <div className="flex justify-center mb-6">
          <InputOTP
            aria-label={t("auth.verify.code")}
            maxLength={6}
            value={otpCode}
            onChange={setOtpCode}
            autoFocus
            autoComplete="one-time-code"
          >
            <InputOTPGroup>
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
        </div>
        <p className="mb-2 text-center text-sm text-muted-foreground" data-testid="code-timer">
          {t("auth.code.validFor", { time: timeLeft })}
        </p>
        {/* Announced to screen readers only when the stage changes, not every second. */}
        <div role="status" aria-live="polite">
          {codeStage !== "ok" && (
            <p className={`mb-4 rounded-lg p-3 text-sm ${codeStage === "expired" ? "bg-destructive/10 text-destructive" : "border border-amber-300 bg-amber-50 text-amber-950"}`}>
              {codeStage === "expired" ? t("auth.code.expired") : t("auth.code.soon")}
            </p>
          )}
        </div>
        <Button
          className="w-full h-12 font-medium"
          onClick={handleVerify}
          disabled={loading || otpCode.length < 6 || codeStage === "expired"}
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              {t("auth.verifying")}
            </>
          ) : (
            t("auth.verify.btn")
          )}
        </Button>
        <p className="text-center text-sm text-muted-foreground mt-4">
          {t("auth.noCode")}{" "}
          <button type="button" onClick={handleResend} className={`font-medium hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded ${codeStage === "expired" ? "text-teal-700 underline text-base" : "text-primary"}`}>
            {t("auth.resend")}
          </button>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      icon={UserPlus}
      title={t("auth.register.title")}
      subtitle={t("auth.register.subtitle")}
      footer={
        <>
          {t("auth.haveAccount")}{" "}
          <Link
            to={"/login" + (safeReturnTo() !== "/" ? "?returnTo=" + encodeURIComponent(safeReturnTo()) : "")}
            className="text-primary font-medium hover:underline"
          >
            {t("auth.login.btn")}
          </Link>
        </>
      }
    >

      {error && (
        <div role="alert" className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="fullName">{t("account.name")}</Label>
          <Input
            id="fullName"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="h-12"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">{t("auth.email")}</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">{t("auth.password")}</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">{t("account.confirmPassword")}</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="confirm"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              {t("auth.creating")}
            </>
          ) : (
            t("auth.createAccount")
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}
