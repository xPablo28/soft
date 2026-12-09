/**
 * Support ticket categories. Plain data with no server imports so the client
 * form and the server-side ticket code can share one source of truth.
 */
export const TICKET_CATEGORIES = [
  { value: "booking", label: "Booking complaint" },
  { value: "payment", label: "Payment complaint" },
  { value: "hostel", label: "Hostel complaint" },
  { value: "reservation", label: "Reservation issue" },
  { value: "refund", label: "Refund request" },
  { value: "account", label: "Account issue" },
  { value: "other", label: "Something else" },
] as const;
