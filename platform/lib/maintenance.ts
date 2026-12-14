import "server-only";
import { query, transaction } from "./db";
import { notify, notifyMany } from "./notifications";
import { activeProvider, providerConfigured, verifyWithProvider, finalisePayment } from "./payments";
import { getReservationPolicy } from "./settings";

/**
 * Scheduled maintenance.
 *
 * Run by a scheduler (Vercel Cron or any HTTP caller) against
 * /api/cron/maintenance with `Authorization: Bearer $CRON_SECRET`.
 *
 * It is idempotent: every step filters on the state it is moving away from, so
 * running it twice in a minute changes nothing the second time.
 */

export type MaintenanceReport = {
  holdsReleased: number;
  reservationsExpired: number;
  paymentsReconciled: number;
  reservationsMarkedReady: number;
  expiringRemindersSent: number;
  stalePaymentsAbandoned: number;
  compensationActivated: number;
  errors: string[];
};

export async function runMaintenance(): Promise<MaintenanceReport> {
  const report: MaintenanceReport = {
    holdsReleased: 0,
    reservationsExpired: 0,
    paymentsReconciled: 0,
    reservationsMarkedReady: 0,
    expiringRemindersSent: 0,
    stalePaymentsAbandoned: 0,
    compensationActivated: 0,
    errors: [],
  };

  // 1. Release expired inventory holds (a checkout that was abandoned).
  await transaction(async (tx) => {
    const released = await tx.query(
      `update room_inventory set status = 'available', hold_expires_at = null, booking_id = null, updated_at = now()
        where status = 'held' and hold_expires_at is not null and hold_expires_at < now() returning id`,
    );
    report.holdsReleased = released.rowCount;
  });

  // 2. Abandon bookings whose payment never arrived.
  await transaction(async (tx) => {
    const abandoned = await tx.query<{ id: string; student_id: string; booking_ref: string; room_inventory_id: string | null }>(
      `update bookings set status = 'cancelled', updated_at = now()
        where status = 'pending_payment' and hold_expires_at is not null and hold_expires_at < now()
        returning id, student_id, booking_ref, room_inventory_id`,
    );
    for (const booking of abandoned.rows) {
      if (booking.room_inventory_id) {
        await tx.query(
          `update room_inventory set status = 'available', booking_id = null, hold_expires_at = null, updated_at = now()
            where id = $1 and status = 'held'`,
          [booking.room_inventory_id],
        );
      }
      await notify(
        {
          userId: booking.student_id,
          type: "booking_expired",
          title: "Your booking hold expired",
          body: `The room hold for ${booking.booking_ref} expired before payment was confirmed, so the room was released. No money was taken.`,
          link: "/student/bookings",
        },
        tx,
      );
    }
    report.stalePaymentsAbandoned = abandoned.rowCount;
  });

  // 3. Expire reservations whose period passed without being used.
  await transaction(async (tx) => {
    const expired = await tx.query<{
      id: string; student_id: string; reservation_ref: string; allocated_room_inventory_id: string | null;
      room_category_id: string;
    }>(
      `update reservations set status = 'expired', updated_at = now()
        where status in ('allocation_confirmed','accommodation_ready','awaiting_manager','rejected')
          and expiry_date < current_date
        returning id, student_id, reservation_ref, allocated_room_inventory_id, room_category_id`,
    );
    for (const reservation of expired.rows) {
      if (reservation.allocated_room_inventory_id) {
        await tx.query(
          "update room_inventory set status = 'available', reservation_id = null, updated_at = now() where id = $1 and status = 'committed'",
          [reservation.allocated_room_inventory_id],
        );
      }
      await tx.query(
        `update room_categories rc set
           available_rooms = coalesce((select count(*) from room_inventory ri where ri.room_category_id = rc.id and ri.status = 'available'), 0),
           updated_at = now()
         where rc.id = $1`,
        [reservation.room_category_id],
      );
      await notify(
        {
          userId: reservation.student_id,
          type: "reservation_expired",
          title: "Your reservation has expired",
          body: `Reservation ${reservation.reservation_ref} passed its expiry date and is now closed. Contact support if you believe this is wrong.`,
          link: "/student/reservations",
        },
        tx,
      );
    }
    report.reservationsExpired = expired.rowCount;
  });

  // 4. Move reservations into "accommodation ready" once the start date arrives.
  await transaction(async (tx) => {
    const ready = await tx.query(
      `update reservations set status = 'accommodation_ready', updated_at = now()
        where status = 'allocation_confirmed' and start_date <= current_date returning id`,
    );
    report.reservationsMarkedReady = ready.rowCount;
  });

  // 5. Remind students whose reservations expire soon.
  try {
    const policy = await getReservationPolicy();
    const noticeDays = Math.max(1, Math.min(60, policy.expiry_notice_days));
    const expiring = await query<{
      id: string; student_id: string; reservation_ref: string; expiry_date: string;
    }>(
      `select id, student_id, reservation_ref, expiry_date::text
         from reservations
        where status in ('allocation_confirmed','accommodation_ready')
          and expiry_date between current_date and current_date + ($1::int + 1)
          and not exists (
            select 1 from notifications n
             where n.user_id = reservations.student_id
               and n.type = 'reservation_expiry_reminder'
               and n.link = '/student/reservations/' || reservations.id
          )`,
      [noticeDays],
    );
    await notifyMany(
      expiring.map((reservation) => ({
        userId: reservation.student_id,
        type: "reservation_expiry_reminder",
        title: "Your reservation expires soon",
        body: `Reservation ${reservation.reservation_ref} is valid until ${reservation.expiry_date}. You can request one extension from your reservation page before it expires.`,
        link: `/student/reservations/${reservation.id}`,
      })),
    );
    report.expiringRemindersSent = expiring.length;
  } catch (error) {
    report.errors.push(`reminders: ${error instanceof Error ? error.message : String(error)}`);
  }

  // 6. Reconcile payments left in a pending state with real credentials.
  if (activeProvider() === "paystack" && providerConfigured()) {
    const pending = await query<{ id: string; provider_reference: string | null }>(
      `select id, provider_reference from payments
        where status in ('initialized','pending','abandoned')
          and provider = 'paystack' and provider_reference is not null
          and created_at > now() - interval '3 days'
        limit 50`,
    );
    for (const payment of pending) {
      try {
        const verified = await verifyWithProvider("paystack", payment.provider_reference as string);
        if (verified.status === "paid") {
          await finalisePayment(payment.id, verified, { event: "cron.verify" });
          report.paymentsReconciled += 1;
        }
      } catch (error) {
        report.errors.push(`payment ${payment.id}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  // 7. Complete reservations whose full period was honoured, and unlock the
  //    manager compensation for one-month reservations.
  await transaction(async (tx) => {
    const completed = await tx.query<{ id: string; manager_id: string; student_id: string; reservation_ref: string }>(
      `update reservations set status = 'active', updated_at = now()
        where status = 'accommodation_ready' and start_date <= current_date and expiry_date >= current_date
        returning id, (select manager_id from hostels where id = reservations.hostel_id) as manager_id, student_id, reservation_ref`,
    );
    void completed;
    const earned = await tx.query<{ id: string; manager_id: string; amount_minor: string }>(
      `update manager_compensations mc set status = 'eligible', eligible_at = coalesce(eligible_at, now()), updated_at = now()
        from reservations r join hostels h on h.id = r.hostel_id
        where mc.reservation_id = r.id and h.is_demo = false
          and mc.status = 'pending' and r.manager_confirmation = 'confirmed'
          and r.expiry_date < current_date
        returning mc.id, mc.manager_id, mc.amount_minor::text`,
    );
    for (const compensation of earned.rows) {
      await notify(
        {
          userId: compensation.manager_id,
          type: "compensation_eligible",
          title: "Reservation compensation is now eligible",
          body: `GH₵${(Number(compensation.amount_minor) / 100).toFixed(2)} is now payable: the one-month reservation was honoured in full.`,
          link: "/manager/compensation",
        },
        tx,
      );
    }
    report.compensationActivated = earned.rowCount;
  });

  return report;
}

/** Small dashboard for staff: what the next run would change. */
export async function maintenanceSnapshot() {
  const rows = await query<Record<string, string>>(
    `select
       (select count(*) from room_inventory where status = 'held' and hold_expires_at < now())::text as expired_holds,
       (select count(*) from bookings where status = 'pending_payment' and hold_expires_at < now())::text as abandoned_bookings,
       (select count(*) from reservations where status in ('allocation_confirmed','accommodation_ready','awaiting_manager') and expiry_date < current_date)::text as expired_reservations,
       (select count(*) from reservations where status = 'allocation_confirmed' and start_date <= current_date)::text as ready_reservations,
       (select count(*) from payments where status in ('initialized','pending','abandoned'))::text as pending_payments,
       (select count(*) from payments where status = 'paid' and verified_at is null)::text as unverified_paid`,
  );
  const row = rows[0] ?? {};
  return {
    expiredHolds: Number(row.expired_holds ?? 0),
    abandonedBookings: Number(row.abandoned_bookings ?? 0),
    expiredReservations: Number(row.expired_reservations ?? 0),
    readyReservations: Number(row.ready_reservations ?? 0),
    pendingPayments: Number(row.pending_payments ?? 0),
    unverifiedPaid: Number(row.unverified_paid ?? 0),
  };
}
