/** Shared class strings so every page uses the same design system. */
export const ui = {
  container: "mx-auto w-full max-w-6xl px-4 sm:px-6",
  containerNarrow: "mx-auto w-full max-w-3xl px-4 sm:px-6",
  card: "border border-line bg-surface p-5 sm:p-6",
  cardTight: "border border-line bg-surface p-4",
  /** Card that leans towards the pointer; needs a `.stage` parent for perspective. */
  cardTilt: "tilt",
  btn: "inline-flex h-10 items-center justify-center gap-2 rounded-sm bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60",
  btnSecondary:
    "inline-flex h-10 items-center justify-center gap-2 rounded-sm border border-line-strong bg-surface px-4 text-sm font-medium text-ink-800 hover:border-ink-400",
  btnGhost:
    "inline-flex h-10 items-center justify-center gap-2 rounded-sm px-3 text-sm font-medium text-ink-700 hover:bg-paper",
  btnDanger:
    "inline-flex h-10 items-center justify-center gap-2 rounded-sm border border-danger/40 bg-danger-bg px-4 text-sm font-semibold text-danger-ink",
  btnSmall: "inline-flex h-8 items-center justify-center rounded-sm border border-line-strong bg-surface px-2.5 text-xs font-medium text-ink-800 hover:border-ink-400",
  label: "text-xs font-semibold uppercase tracking-wider text-ink-500",
  h1: "text-2xl font-semibold tracking-tight text-ink-950 sm:text-3xl",
  h2: "text-lg font-semibold text-ink-950",
  h3: "text-sm font-semibold text-ink-950",
  body: "text-sm leading-relaxed text-ink-600",
  meta: "text-xs text-ink-500",
  input: "field",
  textarea: "field-area",
  table: "w-full border-collapse text-sm",
  th: "border-b border-line px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-ink-500",
  td: "border-b border-line px-3 py-2.5 align-top text-ink-800",
  badge: "inline-flex items-center rounded-sm px-2 py-0.5 text-xs font-medium",
  badgeGreen: "bg-teal-50 text-teal-800",
  badgeAmber: "bg-amber-bg text-amber-ink",
  badgeRed: "bg-danger-bg text-danger-ink",
  badgeNeutral: "bg-paper text-ink-600 border border-line",
  banner: "border border-line bg-surface px-4 py-3 text-sm leading-relaxed",
  bannerError: "border border-danger/30 bg-danger-bg px-4 py-3 text-sm leading-relaxed text-danger-ink",
  bannerSuccess: "border border-teal-600/30 bg-teal-50 px-4 py-3 text-sm leading-relaxed text-teal-800",
} as const;

export const ADMISSION_STATUS_LABELS: Record<string, string> = {
  planning_to_apply: "Planning to apply",
  application_submitted: "Application submitted",
  awaiting_admission: "Awaiting admission",
  admission_received: "Admission received",
  admission_accepted: "Admission accepted",
  admission_declined: "Admission declined",
  university_changed: "University changed",
  currently_enrolled: "Currently enrolled",
};

export const RESERVATION_STATUS_LABELS: Record<string, string> = {
  pending_payment: "Payment pending",
  awaiting_manager: "Awaiting hostel confirmation",
  allocation_confirmed: "Allocation confirmed",
  accommodation_ready: "Accommodation ready",
  active: "Active",
  expired: "Expired",
  cancelled: "Cancelled",
  refunded: "Refunded",
  disputed: "Disputed",
  rejected: "Rejected by hostel",
};

export const BOOKING_STATUS_LABELS: Record<string, string> = {
  pending_payment: "Payment pending",
  confirmed: "Confirmed",
  checked_in: "Checked in",
  completed: "Completed",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  initialized: "Awaiting payment",
  paid: "Paid",
  failed: "Failed",
  abandoned: "Abandoned",
  refunded: "Refunded",
  partially_refunded: "Partly refunded",
};

export const TICKET_STATUS_LABELS: Record<string, string> = {
  open: "Open",
  under_review: "Under review",
  awaiting_information: "Awaiting information",
  resolved: "Resolved",
  closed: "Closed",
};

/** Tailwind class for a status badge. */
export function statusTone(status: string): string {
  if (
    ["confirmed", "allocation_confirmed", "accommodation_ready", "active", "paid", "approved", "resolved", "completed", "published", "checked_in"].includes(
      status,
    )
  ) {
    return ui.badgeGreen;
  }
  if (["pending", "pending_payment", "awaiting_manager", "under_review", "awaiting_information", "initialized", "requested", "draft", "queued"].includes(status)) {
    return ui.badgeAmber;
  }
  if (["failed", "rejected", "cancelled", "suspended", "hidden", "flagged", "urgent"].includes(status)) {
    return ui.badgeRed;
  }
  return ui.badgeNeutral;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function formatDate(value: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = {}): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", ...opts });
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
