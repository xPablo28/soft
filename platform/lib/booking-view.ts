/**
 * Shapes a booking row for API responses. Money that belongs to a different
 * party is removed before the row leaves the server: students never receive the
 * platform commission or the manager payout, managers never receive the
 * platform commission split.
 */
export type BookingViewOptions = { includeManagerPayout: boolean };

export function formatBooking(row: Record<string, unknown>, options: BookingViewOptions) {
  const value = (key: string) => row[key];
  const view: Record<string, unknown> = {
    id: value("id"),
    booking_ref: value("booking_ref"),
    status: value("status"),
    hostel_id: value("hostel_id"),
    hostel_name: value("hostel_name"),
    room_category_id: value("room_category_id"),
    category_name: value("category_name"),
    room_number: value("room_number"),
    accommodation_start: isoDate(value("accommodation_start")),
    accommodation_end: isoDate(value("accommodation_end")),
    billing_period: value("billing_period"),
    total_minor: value("total_minor"),
    check_in_code: value("check_in_code"),
    hold_expires_at: value("hold_expires_at"),
    confirmed_at: value("confirmed_at"),
    created_at: value("created_at"),
    payment: value("transaction_ref")
      ? {
          transaction_ref: value("transaction_ref"),
          status: value("payment_status"),
          channel: value("payment_channel"),
        }
      : null,
  };
  if (options.includeManagerPayout) {
    view.manager_payout_minor = value("manager_payout_minor");
  }
  return view;
}

function isoDate(input: unknown): string | null {
  if (input instanceof Date) return input.toISOString().slice(0, 10);
  if (typeof input === "string") return input.slice(0, 10);
  return null;
}
