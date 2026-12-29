export const statusLabels: Record<string, string> = {
  draft: "Draft",
  changes_requested: "Changes requested",
  pending_approval: "Waiting for approval",
  approved: "Approved",
  sent: "Sent",
};

export const shortDate = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
