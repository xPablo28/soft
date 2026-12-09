import "server-only";
import { query, queryOne } from "./db";
import { slugify } from "./references";
import { writeAudit } from "./audit";

export function parseCoordinates(lat: unknown, lng: unknown): { lat: string | null; lng: string | null } {
  const la = lat === null || lat === undefined || lat === "" ? null : Number(lat);
  const ln = lng === null || lng === undefined || lng === "" ? null : Number(lng);
  const valid = (value: number | null) => value !== null && Number.isFinite(value) && Math.abs(value) <= 180;
  return {
    lat: valid(la) ? (la as number).toFixed(6) : null,
    lng: valid(ln) ? (ln as number).toFixed(6) : null,
  };
}

export async function uniqueSlug(name: string): Promise<string> {
  const base = slugify(name) || "hostel";
  let candidate = base;
  for (let i = 2; i < 60; i += 1) {
    const existing = await queryOne("select 1 from hostels where slug = $1", [candidate]);
    if (!existing) return candidate;
    candidate = `${base}-${i}`;
  }
  return `${base}-${Date.now()}`;
}

export async function ownedHostel(hostelId: string, managerId: string) {
  return queryOne<{
    id: string;
    name: string;
    slug: string;
    status: string;
    campus_id: string | null;
    area: string;
  }>("select id, name, slug, status, campus_id, area from hostels where id = $1 and manager_id = $2", [
    hostelId,
    managerId,
  ]);
}

export async function auditHostel(action: string, managerId: string, hostelId: string, detail?: Record<string, unknown>) {
  await writeAudit({
    action,
    actorId: managerId,
    actorRole: "manager",
    entityType: "hostel",
    entityId: hostelId,
    detail,
  });
}

export async function hostelStatusCounts(hostelId: string) {
  return query<{ status: string; count: string }>(
    "select status, count(*)::text as count from room_inventory ri join room_categories rc on rc.id = ri.room_category_id where rc.hostel_id = $1 group by status",
    [hostelId],
  );
}
