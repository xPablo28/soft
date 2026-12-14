/**
 * Inventory rules. Everything here runs inside a database transaction that
 * already holds row locks, so concurrent requests cannot double-book a room.
 *
 * Physical room states
 *   available   can be allocated or sold
 *   held        locked for a payment in progress; released when the hold expires
 *   committed   allocated to a confirmed advance reservation
 *   occupied    sold through an instant booking
 *   maintenance cannot be used
 */
import type { Tx } from "./db";

export const HOLD_MINUTES = 20;

export type RoomRow = {
  id: string;
  room_number: string;
  status: string;
  hold_expires_at: string | null;
  booking_id: string | null;
  reservation_id: string | null;
};

/**
 * Release expired holds. Called at the start of every inventory operation and
 * by the maintenance job, so an abandoned checkout never locks a room forever.
 */
export async function releaseExpiredHolds(tx: Tx, roomCategoryId?: string): Promise<number> {
  const params: unknown[] = [];
  let filter = "";
  if (roomCategoryId) {
    params.push(roomCategoryId);
    filter = " and room_category_id = $1";
  }
  const released = await tx.query(
    `update room_inventory
        set status = 'available', hold_expires_at = null, booking_id = null
      where status = 'held'
        and hold_expires_at is not null
        and hold_expires_at < now()
        ${filter}
      returning id`,
    params,
  );
  return released.rowCount;
}

/**
 * Lock one available room of a category for a payment in progress.
 * `for update skip locked` means two simultaneous checkouts get different rooms.
 */
export async function holdRoom(tx: Tx, roomCategoryId: string): Promise<RoomRow | null> {
  await releaseExpiredHolds(tx, roomCategoryId);
  const result = await tx.query<RoomRow>(
    `select id, room_number, status, hold_expires_at, booking_id, reservation_id
       from room_inventory
      where room_category_id = $1 and status = 'available'
      order by room_number
      for update skip locked
      limit 1`,
    [roomCategoryId],
  );
  const room = result.rows[0];
  if (!room) return null;
  const updated = await tx.query<RoomRow>(
    `update room_inventory
        set status = 'held', hold_expires_at = now() + make_interval(mins => $2), updated_at = now()
      where id = $1
      returning id, room_number, status, hold_expires_at, booking_id, reservation_id`,
    [room.id, HOLD_MINUTES],
  );
  return updated.rows[0] ?? null;
}

/** Called when a payment fails or is abandoned: the room goes back immediately. */
export async function releaseHold(tx: Tx, roomId: string): Promise<void> {
  await tx.query(
    `update room_inventory
        set status = 'available', hold_expires_at = null, booking_id = null, updated_at = now()
      where id = $1 and status = 'held'`,
    [roomId],
  );
}

/**
 * Reserve one room for an advance reservation. The physical room is not blocked
 * until the manager confirms the allocation: until then the category's
 * `reservation_slots_committed` is the guard against over committing.
 */
export async function commitRoomToReservation(
  tx: Tx,
  roomCategoryId: string,
  reservationId: string,
): Promise<RoomRow | null> {
  await releaseExpiredHolds(tx, roomCategoryId);
  const result = await tx.query<RoomRow>(
    `select id, room_number, status, hold_expires_at, booking_id, reservation_id
       from room_inventory
      where room_category_id = $1 and status = 'available'
      order by room_number
      for update skip locked
      limit 1`,
    [roomCategoryId],
  );
  const room = result.rows[0];
  if (!room) return null;
  const updated = await tx.query<RoomRow>(
    `update room_inventory
        set status = 'committed', reservation_id = $2, hold_expires_at = null, updated_at = now()
      where id = $1
      returning id, room_number, status, hold_expires_at, booking_id, reservation_id`,
    [room.id, reservationId],
  );
  return updated.rows[0] ?? null;
}

/** Free a committed room (reservation cancelled, expired or rejected). */
export async function releaseCommittedRoom(tx: Tx, roomId: string): Promise<void> {
  await tx.query(
    `update room_inventory
        set status = 'available', reservation_id = null, updated_at = now()
      where id = $1 and status = 'committed'`,
    [roomId],
  );
}

/** Keep the denormalised counters on room_categories consistent. */
export async function refreshCategoryCounters(tx: Tx, roomCategoryId: string): Promise<void> {
  await tx.query(
    `update room_categories rc set
       available_rooms = coalesce((select count(*) from room_inventory ri
                                    where ri.room_category_id = rc.id and ri.status = 'available'), 0),
       reservation_slots_committed = coalesce((select count(*) from reservations r
                                                where r.room_category_id = rc.id
                                                  and r.status in ('awaiting_manager','allocation_confirmed','accommodation_ready','active')
                                                  and r.manager_confirmation = 'confirmed'), 0),
       updated_at = now()
     where rc.id = $1`,
    [roomCategoryId],
  );
}
