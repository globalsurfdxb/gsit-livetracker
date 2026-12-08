export const PAGE_STATUS_LABEL = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  CHANGES_REQUESTED: "Changes requested",
  LIVE_READY: "Live-ready",
} as const;

export const STAGE_STATUS_LABEL = {
  LOCKED: "Locked",
  PENDING: "Pending",
  IN_REVIEW: "In review",
  CHANGES_REQUESTED: "Changes requested",
  APPROVED: "Approved",
} as const;

export type PageStatusKey = keyof typeof PAGE_STATUS_LABEL;
export type StageStatusKey = keyof typeof STAGE_STATUS_LABEL;

export function formatDateTime(d: Date | string) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dubai" }).format(new Date(d));
}
