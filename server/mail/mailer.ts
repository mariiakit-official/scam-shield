// Email.
// - ConsoleMailer (default): nothing is sent. Messages are printed in the server window and kept in a small
//   in-memory "outbox" that the app shows at /dev/outbox (only when the server is reachable from this computer only).
// - SmtpMailer: real email through any SMTP provider (set SMTP_URL in .env), for when the app runs on a real server.
import nodemailer from "nodemailer";
import type { Mailer } from "../../shared/businessService.ts";

export interface OutboxMail {
  to: string;
  subject: string;
  body: string;
  at: string;
}

export class ConsoleMailer implements Mailer {
  readonly outbox: OutboxMail[] = [];
  constructor(private print = true) {}
  async send(to: string, subject: string, body: string) {
    const mail = { to, subject, body, at: new Date().toISOString() };
    this.outbox.unshift(mail);
    this.outbox.length = Math.min(this.outbox.length, 50);
    if (this.print) {
      console.log(`\n──── email (not sent — no SMTP_URL set) ────\nTo: ${to}\nSubject: ${subject}\n\n${body}\n────────────────────────────────────────────\n`);
    }
  }
}

export class SmtpMailer implements Mailer {
  private transport;
  constructor(url: string, private from: string) {
    this.transport = nodemailer.createTransport(url);
  }
  async send(to: string, subject: string, body: string) {
    await this.transport.sendMail({ from: this.from, to, subject, text: body });
  }
  /** Checks the SMTP login once at startup; returns a problem description or null. */
  async check(): Promise<string | null> {
    try {
      await this.transport.verify();
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  }
}
