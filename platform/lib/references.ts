/**
 * Public identifiers.
 *
 *   Student    STU-000039
 *   Booking    BK-2027-000145
 *   Reservation RSV-2027-000145
 *   Transaction TXN-2027-000145
 *   Ambassador AMB-ATU-001
 *   Settlement SET-2027-000045
 *
 * Sequences live in `reference_sequences` and are advanced with a row lock, so
 * two concurrent requests can never receive the same number. Call these inside
 * the transaction that inserts the record.
 */
import type { Tx } from "./db";

export type ReferenceKind =
  | "student"
  | "booking"
  | "reservation"
  | "transaction"
  | "settlement"
  | "compensation"
  | "ticket"
  | "refund"
  | "extension"
  | "ledger"
  | "commission";

const PREFIX: Record<ReferenceKind, string> = {
  student: "STU",
  booking: "BK",
  reservation: "RSV",
  transaction: "TXN",
  settlement: "SET",
  compensation: "CMP",
  ticket: "TKT",
  refund: "REF",
  extension: "EXT",
  ledger: "LED",
  commission: "COM",
};

/** Kinds that include the year, e.g. BK-2027-000145. */
const YEARLY = new Set<ReferenceKind>(["booking", "reservation", "transaction", "settlement", "ticket", "refund"]);

function format(kind: ReferenceKind, year: number, value: number): string {
  const padded = String(value).padStart(kind === "student" ? 6 : 6, "0");
  return YEARLY.has(kind) ? `${PREFIX[kind]}-${year}-${padded}` : `${PREFIX[kind]}-${padded}`;
}

/** Reserve the next reference of `kind` for the given year (default: current). */
export async function nextReference(tx: Tx, kind: ReferenceKind, year = new Date().getUTCFullYear()): Promise<string> {
  // Lock the row, read, increment. Upsert first so a brand new year works.
  await tx.query(
    `insert into reference_sequences (kind, year, last_value) values ($1, $2, 0)
     on conflict (kind) do nothing`,
    [kind, year],
  );
  const current = await tx.query<{ year: number; last_value: number }>(
    "select year, last_value from reference_sequences where kind = $1 for update",
    [kind],
  );
  const row = current.rows[0];
  const next = row.year === year ? row.last_value + 1 : 1;
  await tx.query("update reference_sequences set year = $2, last_value = $3 where kind = $1", [kind, year, next]);
  return format(kind, year, next);
}

/** Ambassador references look like AMB-ATU-001: university code plus a counter. */
export async function nextAmbassadorReference(tx: Tx, universityCode: string): Promise<string> {
  const kind = `ambassador:${universityCode.toUpperCase()}`;
  await tx.query(
    `insert into reference_sequences (kind, year, last_value) values ($1, $2, 0) on conflict (kind) do nothing`,
    [kind, new Date().getUTCFullYear()],
  );
  const current = await tx.query<{ last_value: number }>(
    "select last_value from reference_sequences where kind = $1 for update",
    [kind],
  );
  const next = (current.rows[0]?.last_value ?? 0) + 1;
  await tx.query("update reference_sequences set last_value = $2, year = $3 where kind = $1", [
    kind,
    next,
    new Date().getUTCFullYear(),
  ]);
  return `AMB-${universityCode.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4)}-${String(next).padStart(3, "0")}`;
}

/** Human readable slug helpers used for hostels and threads. */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 70);
}
