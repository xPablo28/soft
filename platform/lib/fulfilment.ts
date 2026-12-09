/**
 * Fulfilment: what happens after a payment is verified.
 *
 * This module owns the money rules and the inventory rules:
 *   * Booking (instant): the held room becomes occupied, the platform commission
 *     and the amount payable to the hostel manager are recorded separately, the
 *     ambassador commission is created for qualifying bookings.
 *   * Reservation (advance): the reservation becomes awaiting_manager, and the
 *     internal split is recorded. Only a one-month package creates a GH₵140
 *     manager compensation obligation, and only after the manager confirms.
 *
 * Every money movement is an immutable ledger entry. Nothing here is visible to
 * students: the split is only readable by administrators and the owning manager.
 */
import "server-only";
import type { Tx } from "./db";
import { query, queryOne, transaction } from "./db";
import { nextReference } from "./references";
import { getCommissionBasisPoints, getAmbassadorRateMinor, getSetting } from "./settings";
import { notify } from "./notifications";

type PaymentRow = {
  id: string;
  status: string;
  purpose: "reservation" | "booking" | "extension";
  student_id: string;
  amount_minor: string;
  reservation_id: string | null;
  booking_id: string | null;
};

async function ledger(
  tx: Tx,
  entry: {
    category: string;
    direction: "credit" | "debit";
    amountMinor: number;
    studentId?: string | null;
    managerId?: string | null;
    ambassadorId?: string | null;
    hostelId?: string | null;
    reservationId?: string | null;
    bookingId?: string | null;
    paymentId?: string | null;
    description: string;
  },
) {
  if (entry.amountMinor <= 0) return;
  const ref = await nextReference(tx, "ledger");
  await tx.query(
    `insert into ledger_entries
       (entry_ref, category, direction, amount_minor, student_id, manager_id, ambassador_id,
        hostel_id, reservation_id, booking_id, payment_id, description)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      ref,
      entry.category,
      entry.direction,
      entry.amountMinor,
      entry.studentId ?? null,
      entry.managerId ?? null,
      entry.ambassadorId ?? null,
      entry.hostelId ?? null,
      entry.reservationId ?? null,
      entry.bookingId ?? null,
      entry.paymentId ?? null,
      entry.description,
    ],
  );
}

export async function fulfilPaidPayment(paymentId: string): Promise<void> {
  const payment = await queryOne<PaymentRow>(
    `select id, status, purpose, student_id, amount_minor, reservation_id, booking_id
       from payments where id = $1`,
    [paymentId],
  );
  if (!payment) return;
  if (payment.purpose === "booking" && payment.booking_id) {
    await confirmBooking(payment.id, payment.booking_id);
  } else if (payment.purpose === "reservation" && payment.reservation_id) {
    await activateReservation(payment.id, payment.reservation_id);
  } else if (payment.purpose === "extension" && payment.reservation_id) {
    await applyExtensionPayment(payment.id, payment.reservation_id);
  }
}

/** Payment failed or was abandoned: release whatever it was holding. */
export async function abandonPendingPayment(paymentId: string): Promise<void> {
  await transaction(async (tx) => {
    const payment = await tx.query<PaymentRow>(
      "select id, status, purpose, student_id, amount_minor, reservation_id, booking_id from payments where id = $1 for update",
      [paymentId],
    );
    const row = payment.rows[0];
    if (!row) return;
    if (row.booking_id) {
      const booking = await tx.query<{ status: string; room_inventory_id: string | null }>(
        "select status, room_inventory_id from bookings where id = $1 for update",
        [row.booking_id],
      );
      if (booking.rows[0]?.status === "pending_payment") {
        await tx.query(
          "update bookings set status = 'cancelled', updated_at = now() where id = $1",
          [row.booking_id],
        );
        if (booking.rows[0].room_inventory_id) {
          await tx.query(
            `update room_inventory set status = 'available', hold_expires_at = null, booking_id = null, updated_at = now()
              where id = $1 and status = 'held'`,
            [booking.rows[0].room_inventory_id],
          );
        }
      }
    }
    if (row.reservation_id) {
      const reservation = await tx.query<{ status: string }>(
        "select status from reservations where id = $1 for update",
        [row.reservation_id],
      );
      if (reservation.rows[0]?.status === "pending_payment") {
        await tx.query(
          "update reservations set status = 'cancelled', updated_at = now() where id = $1",
          [row.reservation_id],
        );
      }
    }
  });
}

async function confirmBooking(paymentId: string, bookingId: string): Promise<void> {
  // Settings are read BEFORE the transaction opens. Reading them inside would
  // borrow a second pooled connection while this one holds locks, which
  // deadlocks on any single-connection PostgreSQL (PGlite in development).
  const basisPoints = await getCommissionBasisPoints();
  const ambassadorRate = await getAmbassadorRateMinor();

  const result = await transaction(async (tx) => {
    const bookingRes = await tx.query<{
      id: string;
      booking_ref: string;
      status: string;
      student_id: string;
      hostel_id: string;
      room_category_id: string;
      room_inventory_id: string | null;
      room_number: string | null;
      total_minor: string;
      ambassador_id: string | null;
      hostel_name: string;
      manager_id: string;
    }>(
      `select b.*, h.name as hostel_name, h.manager_id
         from bookings b join hostels h on h.id = b.hostel_id
        where b.id = $1 for update of b`,
      [bookingId],
    );
    const booking = bookingRes.rows[0];
    if (!booking) return null;
    if (booking.status !== "pending_payment") return null;

    const total = Number(booking.total_minor);
    const commission = Math.round((total * basisPoints) / 10000);
    const payout = total - commission;

    await tx.query(
      `update bookings
          set status = 'confirmed', confirmed_at = now(), hold_expires_at = null,
              platform_commission_minor = $2, manager_payout_minor = $3,
              check_in_code = upper(substr(md5(random()::text), 1, 6)),
              updated_at = now()
        where id = $1`,
      [booking.id, commission, payout],
    );

    if (booking.room_inventory_id) {
      await tx.query(
        `update room_inventory set status = 'occupied', hold_expires_at = null, updated_at = now()
          where id = $1`,
        [booking.room_inventory_id],
      );
    }
    await tx.query(
      `update room_categories rc set
         available_rooms = coalesce((select count(*) from room_inventory ri
                                      where ri.room_category_id = rc.id and ri.status = 'available'), 0),
         updated_at = now()
       where rc.id = $1`,
      [booking.room_category_id],
    );

    await ledger(tx, {
      category: "accommodation_payment",
      direction: "credit",
      amountMinor: total,
      studentId: booking.student_id,
      managerId: booking.manager_id,
      hostelId: booking.hostel_id,
      bookingId: booking.id,
      paymentId,
      description: `Accommodation payment for ${booking.booking_ref}`,
    });
    await ledger(tx, {
      category: "platform_accommodation_commission",
      direction: "credit",
      amountMinor: commission,
      managerId: booking.manager_id,
      hostelId: booking.hostel_id,
      bookingId: booking.id,
      paymentId,
      description: `Platform commission (${(basisPoints / 100).toFixed(2)}%) on ${booking.booking_ref}`,
    });
    await ledger(tx, {
      category: "manager_accommodation_payable",
      direction: "credit",
      amountMinor: payout,
      managerId: booking.manager_id,
      hostelId: booking.hostel_id,
      bookingId: booking.id,
      paymentId,
      description: `Payable to hostel manager for ${booking.booking_ref}`,
    });

    // Ambassador commission: created only for a completed, paid booking.
    if (booking.ambassador_id) {
      const rate = ambassadorRate;
      const ref = await nextReference(tx, "commission");
      await tx.query(
        `insert into ambassador_commissions (commission_ref, ambassador_id, booking_id, amount_minor, status)
         values ($1, $2, $3, $4, 'pending') on conflict (booking_id) do nothing`,
        [ref, booking.ambassador_id, booking.id, rate],
      );
    }

    await notify(
      {
        userId: booking.student_id,
        type: "booking_confirmed",
        title: "Accommodation booking confirmed",
        body: `${booking.hostel_name} is confirmed for ${booking.booking_ref}. Your check-in code is ${
          booking.room_number ? `for room ${booking.room_number}` : "shown in your dashboard"
        }.`,
        link: `/student/bookings/${booking.id}`,
      },
      tx,
    );
    await notify(
      {
        userId: booking.manager_id,
        type: "booking_received",
        title: "New accommodation booking",
        body: `${booking.booking_ref} has been paid and confirmed at ${booking.hostel_name}.`,
        link: `/manager/bookings/${booking.id}`,
      },
      tx,
    );

    return { booking };
  });

  if (result) {
    // A confirmed booking is still not "completed"; the commission becomes
    // payable when the stay is completed (student checked in and period over).
    // The pending row exists so administrators can see the obligation.
    void result;
  }
}

async function activateReservation(paymentId: string, reservationId: string): Promise<void> {
  await transaction(async (tx) => {
    const res = await tx.query<{
      id: string;
      reservation_ref: string;
      status: string;
      student_id: string;
      hostel_id: string;
      room_category_id: string;
      amount_minor: string;
      platform_share_minor: string;
      manager_compensation_minor: string;
      package_code: string;
      hostel_name: string;
      manager_id: string;
    }>(
      `select r.*, h.name as hostel_name, h.manager_id
         from reservations r join hostels h on h.id = r.hostel_id
        where r.id = $1 for update of r`,
      [reservationId],
    );
    const reservation = res.rows[0];
    if (!reservation || reservation.status !== "pending_payment") return;

    await tx.query(
      "update reservations set status = 'awaiting_manager', updated_at = now() where id = $1",
      [reservation.id],
    );

    const amount = Number(reservation.amount_minor);
    const platformShare = Number(reservation.platform_share_minor);
    const compensation = Number(reservation.manager_compensation_minor);

    await ledger(tx, {
      category: "reservation_fee",
      direction: "credit",
      amountMinor: amount,
      studentId: reservation.student_id,
      managerId: reservation.manager_id,
      hostelId: reservation.hostel_id,
      reservationId: reservation.id,
      paymentId,
      description: `Advance reservation ${reservation.reservation_ref} (${reservation.package_code})`,
    });
    await ledger(tx, {
      category: "platform_reservation_revenue",
      direction: "credit",
      amountMinor: platformShare,
      managerId: reservation.manager_id,
      hostelId: reservation.hostel_id,
      reservationId: reservation.id,
      paymentId,
      description: `Platform share of ${reservation.reservation_ref}`,
    });

    if (compensation > 0) {
      await ledger(tx, {
        category: "manager_reservation_compensation",
        direction: "credit",
        amountMinor: compensation,
        managerId: reservation.manager_id,
        hostelId: reservation.hostel_id,
        reservationId: reservation.id,
        paymentId,
        description: `Manager compensation obligation for ${reservation.reservation_ref} (payable on confirmed allocation)`,
      });
      await tx.query(
        "update reservations set compensation_status = 'pending', updated_at = now() where id = $1",
        [reservation.id],
      );
    }

    await notify(
      {
        userId: reservation.student_id,
        type: "reservation_submitted",
        title: "Reservation payment received",
        body: `${reservation.reservation_ref} is now with ${reservation.hostel_name} for allocation confirmation.`,
        link: `/student/reservations/${reservation.id}`,
      },
      tx,
    );
    await notify(
      {
        userId: reservation.manager_id,
        type: "reservation_request",
        title: "New advance reservation to confirm",
        body: `${reservation.reservation_ref} needs an allocation decision for ${reservation.hostel_name}.`,
        link: `/manager/reservations/${reservation.id}`,
      },
      tx,
    );
  });
}

async function applyExtensionPayment(paymentId: string, reservationId: string): Promise<void> {
  await transaction(async (tx) => {
    const ext = await tx.query<{
      id: string;
      reservation_id: string;
      requested_days: number;
      amount_minor: string;
      status: string;
      previous_expiry_date: string;
    }>(
      `select id, reservation_id, requested_days, amount_minor, status, previous_expiry_date
         from reservation_extensions
        where reservation_id = $1 and status = 'requested'
        order by created_at desc limit 1
        for update`,
      [reservationId],
    );
    const row = ext.rows[0];
    if (!row) return;
    await tx.query(
      "update reservation_extensions set status = 'approved', decided_at = now() where id = $1",
      [row.id],
    );
    await tx.query(
      `update reservations
          set expiry_date = expiry_date + make_interval(days => $2),
              extension_count = extension_count + 1, updated_at = now()
        where id = $1`,
      [reservationId, row.requested_days],
    );
    await ledger(tx, {
      category: "reservation_fee",
      direction: "credit",
      amountMinor: Number(row.amount_minor),
      reservationId,
      paymentId,
      description: `Reservation extension (${row.requested_days} days)`,
    });
    await ledger(tx, {
      category: "platform_reservation_revenue",
      direction: "credit",
      amountMinor: Number(row.amount_minor),
      reservationId,
      paymentId,
      description: "Platform share of reservation extension",
    });
  });
}

/** Read the reservation package split from settings. */
export async function packageSplit(code: string) {
  const packages = await getSetting<Record<string, {
    label: string; days: number; amount_minor: number; platform_share_minor: number; manager_compensation_minor: number;
  }>>("reservation_packages");
  return packages?.[code] ?? null;
}
