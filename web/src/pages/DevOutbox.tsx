// Local development helper: shows the emails the server "sent" (verification codes, reset links,
// invitations). The server only exposes this when DEV_OUTBOX=true.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "@/api/backend";
import { useLanguage } from "@/lib/LanguageContext";

interface Mail {
  to: string;
  subject: string;
  body: string;
  at: string;
}

const linkify = (text: string) =>
  text.split(/(https?:\/\/\S+)/g).map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a key={i} href={part} className="text-primary underline break-all">
        {part}
      </a>
    ) : (
      <span key={i}>{part}</span>
    ),
  );

export default function DevOutbox() {
  const { t } = useLanguage();
  const [mails, setMails] = useState<Mail[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = () =>
      request<{ data: Mail[] }>("GET", "/api/dev/outbox")
        .then((r) => setMails(r.data))
        .catch(() => setError("The dev outbox is turned off (DEV_OUTBOX=false)."));
    load();
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, []);

  return (
    <main className="max-w-2xl mx-auto p-6 space-y-4">
      <Link to="/" className="text-sm text-primary hover:underline">← Scam Shield</Link>
      <h1 className="text-2xl font-bold">{t("dev.outbox.title")}</h1>
      <p className="text-sm text-muted-foreground">{t("dev.outbox.note")}</p>
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      {mails && mails.length === 0 && <p className="text-muted-foreground">{t("dev.outbox.empty")}</p>}
      <ul className="space-y-3">
        {(mails ?? []).map((m, i) => (
          <li key={i} className="rounded-lg border border-border bg-card p-4" data-testid="outbox-mail">
            <div className="text-xs text-muted-foreground">{new Date(m.at).toLocaleString()} · {m.to}</div>
            <div className="font-semibold mt-1">{m.subject}</div>
            <pre className="whitespace-pre-wrap text-sm mt-2 font-sans">{linkify(m.body)}</pre>
          </li>
        ))}
      </ul>
    </main>
  );
}
