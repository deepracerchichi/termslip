// One layout for every email. Built with tables and inline styles, because mail apps ignore
// most modern CSS. The words come from the plain-text version, so the two never differ.

export type Design = { action?: { label: string; url: string }; facts?: [string, string][] };

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const font = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function emailHtml(subject: string, text: string, { action, facts = [] }: Design) {
  const paragraph = (p: string) =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#1b1512">${escape(p).replace(/\n/g, "<br>")}</p>`;

  const details = facts.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 24px;background:#f7f0e4;border-radius:10px">${facts
        .map(([name, value]) => `<tr><td style="padding:10px 18px;font-size:13px;color:#6d5a4c">${escape(name)}</td><td align="right" style="padding:10px 18px;font-size:15px;font-weight:600;color:#1b1512">${escape(value)}</td></tr>`)
        .join("")}</table>`
    : "";
  const button = action
    ? `${details}<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px"><tr><td style="background:#b93d0a;border-radius:8px"><a href="${escape(action.url)}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none">${escape(action.label)}</a></td></tr></table>`
    : details;

  // The paragraph carrying the link becomes the button. Without one, the details go last but one.
  const parts = text.split("\n\n");
  let at = action ? parts.findIndex((p) => p.includes(action.url)) : -1;
  const found = at >= 0;
  if (!found) at = Math.max(parts.length - 1, 0);
  const body = [...parts.slice(0, at).map(paragraph), button, ...parts.slice(found ? at + 1 : at).map(paragraph)].join("");

  return `<!doctype html><html><body style="margin:0;padding:0;background:#ece3d3;${font}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ece3d3;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;${font}">
<tr><td style="background:#1b1512;border-radius:14px 14px 0 0;padding:22px 32px;font-size:20px;font-weight:600;color:#ffffff">Koya <span style="color:#e8702e">Talent</span></td></tr>
<tr><td style="background:#ffffff;padding:32px 32px 16px">
<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;color:#1b1512">${escape(subject)}</h1>
${body}
</td></tr>
<tr><td style="background:#ffffff;border-top:1px solid #eadfce;border-radius:0 0 14px 14px;padding:18px 32px;font-size:12px;line-height:1.6;color:#6d5a4c">${action ? `If the button does not work, open this address:<br><a href="${escape(action.url)}" style="color:#b93d0a;word-break:break-all">${escape(action.url)}</a>` : "Sent by KoyaSlip for Koya Talent."}</td></tr>
</table></td></tr></table></body></html>`;
}
