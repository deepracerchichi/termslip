export const statusLabels: Record<string, string> = {
  draft: "Draft",
  changes_requested: "Changes requested",
  pending_approval: "Waiting for approval",
  approved: "Approved",
  sent: "Sent",
};

export const shortDate = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** A short reference, so two documents for the same company can be told apart. */
export const reference = (id: string) => id.slice(0, 6).toUpperCase();

/** Nothing can be changed in these states. The database enforces it; screens follow. */
export const isLocked = (status: string) => status === "pending_approval" || status === "sent";
