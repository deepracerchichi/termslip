import "server-only";
import nodemailer from "nodemailer";
import { emailHtml, type Design } from "./email-template";

type Mail = {
  to: string | string[];
  subject: string;
  text: string;
  replyTo?: string;
  attachments?: { filename: string; content: Buffer }[];
} & Design;

export async function sendMail({ action, facts, ...mail }: Mail) {
  const transport = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  await transport.sendMail({ from: `Koya Talent <${process.env.GMAIL_USER}>`, ...mail, html: emailHtml(mail.subject, mail.text, { action, facts }) });
}

// Only call a send "failed" when we know the message did not leave. Otherwise a retry
// could deliver it twice, so it is "unknown" and a person checks.
export function sendOutcome(error: unknown): "failed" | "unknown" {
  const e = error as { code?: string; command?: string; responseCode?: number };
  const refused = ["EAUTH", "EENVELOPE", "EDNS"].includes(e.code ?? "");
  const beforeMessage = /^(CONN|EHLO|HELO|STARTTLS|AUTH|MAIL|RCPT)/.test(e.command ?? "");
  return refused || beforeMessage || (e.responseCode ?? 0) >= 400 ? "failed" : "unknown";
}
