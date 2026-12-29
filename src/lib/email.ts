import "server-only";
import nodemailer from "nodemailer";

export async function sendMail(to: string | string[], subject: string, text: string) {
  const transport = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  await transport.sendMail({ from: `TermSlip <${process.env.GMAIL_USER}>`, to, subject, text });
}
