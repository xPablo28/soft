import "server-only";
import { query } from "./db";

/**
 * Manager dashboard aggregates. Every query is scoped by manager_id; there is
 * no code path here that can read another manager's hostels or money.
 */

export type ManagerStats = {
  hostels: number;
  approved_hostels: number;
  pending_verification: number;
  active_reservations: number;
  decisions_needed: number;
  live_bookings: number;
  public_reviews: number;
  average_rating: string | null;
};

export async function managerStats(managerId: string): Promise<ManagerStats> {
  const rows = await query<{
    hostels: string; approved_hostels: string; pending_verification: string; active_reservations: string;
    decisions_needed: string; live_bookings: string; public_reviews: string; average_rating: string | null;
  }>(
    `select
       (select count(*) from hostels h where h.manager_id = $1)::text as hostels,
       (select count(*) from hostels h where h.manager_id = $1 and h.status = 'approved')::text as approved_hostels,
       (select count(*) from hostels h where h.manager_id = $1 and h.status in ('submitted','draft','rejected'))::text as pending_verification,
       (select count(*) from reservations r join hostels h on h.id = r.hostel_id
         where h.manager_id = $1 and r.status in ('awaiting_manager','allocation_confirmed','accommodation_ready','active'))::text as active_reservations,
       (select count(*) from reservations r join hostels h on h.id = r.hostel_id
         where h.manager_id = $1 and r.status = 'awaiting_manager' and r.manager_confirmation = 'pending')::text as decisions_needed,
       (select count(*) from bookings b join hostels h on h.id = b.hostel_id
         where h.manager_id = $1 and b.status in ('confirmed','checked_in'))::text as live_bookings,
       (select count(*) from reviews rv join hostels h on h.id = rv.hostel_id
         where h.manager_id = $1 and rv.is_public)::text as public_reviews,
       (select round(avg(rv.rating), 2)::text from reviews rv join hostels h on h.id = rv.hostel_id
         where h.manager_id = $1 and rv.is_public) as average_rating`,
    [managerId],
  );
  const row = rows[0];
  return {
    hostels: Number(row?.hostels ?? 0),
    approved_hostels: Number(row?.approved_hostels ?? 0),
    pending_verification: Number(row?.pending_verification ?? 0),
    active_reservations: Number(row?.active_reservations ?? 0),
    decisions_needed: Number(row?.decisions_needed ?? 0),
    live_bookings: Number(row?.live_bookings ?? 0),
    public_reviews: Number(row?.public_reviews ?? 0),
    average_rating: row?.average_rating ?? null,
  };
}

export type ManagerHostel = {
  id: string;
  name: string;
  slug: string;
  area: string;
  status: string;
  verification_notes: string | null;
  categories: number;
  rooms: number;
  available: number;
  photo_id: string | null;
};

export async function managerHostels(managerId: string): Promise<ManagerHostel[]> {
  const rows = await query<{
    id: string; name: string; slug: string; area: string; status: string; verification_notes: string | null;
    categories: string; rooms: string; available: string; photo_id: string | null;
  }>(
    `select h.id, h.name, h.slug, h.area, h.status, h.verification_notes,
            (select count(*) from room_categories rc where rc.hostel_id = h.id)::text as categories,
            coalesce((select sum(rc.total_rooms) from room_categories rc where rc.hostel_id = h.id),0)::text as rooms,
            coalesce((select sum(rc.available_rooms) from room_categories rc where rc.hostel_id = h.id),0)::text as available,
            (select hp.id from hostel_photos hp where hp.hostel_id = h.id order by hp.sort_order, hp.created_at limit 1) as photo_id
       from hostels h where h.manager_id = $1 order by h.created_at desc`,
    [managerId],
  );
  return rows.map((row) => ({
    ...row,
    categories: Number(row.categories),
    rooms: Number(row.rooms),
    available: Number(row.available),
  }));
}

export type ManagerReservationRow = {
  id: string;
  reservation_ref: string;
  status: string;
  manager_confirmation: string;
  package_code: string;
  start_date: string;
  expiry_date: string;
  amount_minor: string;
  manager_compensation_minor: string;
  compensation_status: string;
  hostel_name: string;
  category_name: string;
  student_ref: string | null;
  student_name: string;
  created_at: string;
};

export async function managerReservations(managerId: string, limit = 50): Promise<ManagerReservationRow[]> {
  return query<ManagerReservationRow>(
    `select r.id, r.reservation_ref, r.status, r.manager_confirmation, r.package_code,
            r.start_date::text, r.expiry_date::text, r.amount_minor::text,
            r.manager_compensation_minor::text, r.compensation_status,
            h.name as hostel_name, rc.name as category_name, sp.student_ref,
            u.full_name as student_name, r.created_at
       from reservations r
       join hostels h on h.id = r.hostel_id
       join room_categories rc on rc.id = r.room_category_id
       join users u on u.id = r.student_id
       left join student_profiles sp on sp.user_id = r.student_id
      where h.manager_id = $1
      order by (r.manager_confirmation = 'pending' and r.status = 'awaiting_manager') desc, r.created_at desc
      limit $2`,
    [managerId, limit],
  );
}

export type ManagerBookingRow = {
  id: string;
  booking_ref: string;
  status: string;
  accommodation_start: string;
  accommodation_end: string;
  total_minor: string;
  manager_payout_minor: string;
  hostel_name: string;
  category_name: string;
  room_number: string | null;
  student_ref: string | null;
  created_at: string;
};

export async function managerBookings(managerId: string, limit = 20): Promise<ManagerBookingRow[]> {
  return query<ManagerBookingRow>(
    `select b.id, b.booking_ref, b.status, b.accommodation_start::text, b.accommodation_end::text,
            b.total_minor::text, b.manager_payout_minor::text, h.name as hostel_name, rc.name as category_name,
            b.room_number, sp.student_ref, b.created_at
       from bookings b
       join hostels h on h.id = b.hostel_id
       join room_categories rc on rc.id = b.room_category_id
       left join student_profiles sp on sp.user_id = b.student_id
      where h.manager_id = $1 order by b.created_at desc limit $2`,
    [managerId, limit],
  );
}

/** Manager compensation totals, split by status. Own records only. */
export async function managerCompensationSummary(managerId: string) {
  const rows = await query<{ status: string; total: string; count: string }>(
    `select mc.status, coalesce(sum(mc.amount_minor),0)::text as total, count(*)::text as count
       from manager_compensations mc
       join hostels h on h.id = mc.hostel_id
       join reservations r on r.id = mc.reservation_id and r.hostel_id = h.id
      where mc.manager_id = $1 and h.is_demo = false
      group by mc.status`,
    [managerId],
  );
  return rows.map((row) => ({ status: row.status, total: Number(row.total), count: Number(row.count) }));
}
