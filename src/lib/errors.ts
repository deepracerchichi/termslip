// Everything a person reads when something fails. Technical detail goes to the
// server log and to History, never into the message itself.

/** Our database rules raise sentences written for people (code P0001). Anything else is not for them. */
export function dbMessage(error: { code?: string; message: string }, fallback: string) {
  if (error.code === "P0001") return error.message;
  console.error(fallback, error.code, error.message);
  return fallback;
}

export function explainAiError(raw: string) {
  if (/^(401|403)\b|authentication|api ?key|auth ?token/i.test(raw)) return "Claude is not set up correctly, so an administrator needs to check the API key.";
  if (/credit balance|billing/i.test(raw)) return "The Claude account is out of credit, so an administrator needs to top it up.";
  if (/^404\b|not_found/i.test(raw)) return "The chosen Claude model is not available, so an administrator needs to change it.";
  if (/^(429|500|502|503|529)\b|overloaded|timed? ?out|connection/i.test(raw)) return "Claude is busy or unreachable. Try again in a minute.";
  if (/declined|incomplete|has no .* section/i.test(raw)) return "Claude did not return a complete draft. Try again.";
  return "Something went wrong while writing. Try again, and check History if it keeps happening.";
}

export function explainSend(raw: string) {
  if (!raw.startsWith("Failed while")) return raw;
  if (raw.startsWith("Failed while loading")) return "The approved copy could not be loaded, so nothing was sent. Try again.";
  if (raw.startsWith("Failed while creating")) return "The PDF could not be created, so nothing was sent. Try again, and check History if it keeps happening.";
  if (/EAUTH|535|invalid login|username and password/i.test(raw)) return "The email was not sent because the mail account refused our sign-in. An administrator needs to check the Gmail app password.";
  if (/EENVELOPE|recipient|\b55[0-4]\b/i.test(raw)) return "The email was not sent because the client's address was refused. Check the address.";
  return "The email service could not be reached. Check your connection and try again in a few minutes.";
}

/** For the banner and History, from what was logged. */
export function explainFailure(action: string, raw: string) {
  if (action === "generation_failed") return explainAiError(raw);
  if (action === "notification_failed") return "The notification email did not send, so tell your colleague directly. Your change was saved.";
  if (action === "pdf_failed") return "The PDF could not be created. Try again.";
  if (action === "delivery_unknown") return "We could not confirm that the email arrived. Check the client's inbox before sending again.";
  if (action.startsWith("delivery")) return explainSend(raw);
  return "The last step did not finish. Try again.";
}
