/** Shared class strings so every page uses the same design system. */
export const ui = {
  container: "mx-auto w-full max-w-6xl px-4 sm:px-6",
  containerNarrow: "mx-auto w-full max-w-3xl px-4 sm:px-6",
  /* Surfaces are square-cornered and outlined by a hairline: the page is a
     document, not a stack of cards. */
  card: "border border-line bg-surface p-5 sm:p-6",
  cardTight: "border border-line bg-surface p-4",
  cardTilt: "tilt",
  /* One primary action per view. Ink black, not the accent: the accent marks
     state and emphasis, it does not shout on every button. */
  btn: "inline-flex h-10 items-center justify-center gap-2 rounded-none bg-ink-950 px-4 text-sm font-semibold text-paper hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-60",
  btnAccent:
    "inline-flex h-10 items-center justify-center gap-2 rounded-none bg-flame-700 px-4 text-sm font-semibold text-white hover:bg-flame-800 disabled:cursor-not-allowed disabled:opacity-60",
  btnSecondary:
    "inline-flex h-10 items-center justify-center gap-2 rounded-none border border-ink-950/25 bg-transparent px-4 text-sm font-medium text-ink-900 hover:border-ink-950 hover:bg-surface",
  btnGhost:
    "inline-flex h-10 items-center justify-center gap-2 rounded-none px-3 text-sm font-medium text-ink-700 hover:bg-paper-deep",
  btnDanger:
    "inline-flex h-10 items-center justify-center gap-2 rounded-none border border-danger/40 bg-danger-bg px-4 text-sm font-semibold text-danger-ink",
  btnSmall:
    "inline-flex h-8 items-center justify-center rounded-none border border-ink-950/25 px-2.5 text-xs font-medium text-ink-900 hover:border-ink-950 hover:bg-surface",
  label: "text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-ink-500",
  h1: "display text-[2.1rem] leading-[1.02] text-ink-950 sm:text-[2.7rem]",
  /* Section headings carry the display serif; labels inside cards stay sans so
     dense data screens remain easy to scan. */
  h2: "display text-[1.5rem] leading-tight text-ink-950 sm:text-[1.75rem]",
  h3: "text-sm font-semibold tracking-[-0.01em] text-ink-950",
  body: "text-sm leading-relaxed text-ink-600",
  meta: "text-xs text-ink-500",
  input: "field",
  textarea: "field-area",
  table: "w-full border-collapse text-sm",
  th: "border-b border-line-strong px-3 py-2 text-left text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-ink-500",
  td: "border-b border-line px-3 py-2.5 align-top text-ink-800",
  badge: "inline-flex items-center gap-1 rounded-none px-2 py-0.5 text-[0.68rem] font-semibold uppercase tracking-[0.08em]",
  badgeGreen: "bg-flame-50 text-flame-800",
  badgeAmber: "bg-amber-bg text-amber-ink",
  badgeRed: "bg-danger-bg text-danger-ink",
  badgeNeutral: "border border-line-strong text-ink-600",
  banner: "border border-line bg-surface px-4 py-3 text-sm leading-relaxed",
  bannerError: "border border-danger/30 bg-danger-bg px-4 py-3 text-sm leading-relaxed text-danger-ink",
  bannerSuccess: "border border-flame-600/30 bg-flame-50 px-4 py-3 text-sm leading-relaxed text-flame-800",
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
  demo: "Demo — not paid",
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
  if (["pending", "pending_payment", "awaiting_manager", "under_review", "awaiting_information", "initialized", "requested", "draft", "queued", "demo"].includes(status)) {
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
