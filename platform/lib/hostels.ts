import "server-only";
import { query } from "./db";

export type HostelCard = {
  id: string;
  slug: string;
  name: string;
  area: string;
  city: string;
  description: string | null;
  facilities: string[];
  distance_from_campus_km: string | null;
  campus_name: string | null;
  university_name: string | null;
  university_id: string | null;
  starting_price_minor: string | null;
  available_rooms: string;
  category_count: string;
  photo_id: string | null;
  review_count: string;
  rating: string | null;
  is_demo: boolean;
};

export type HostelSearch = {
  universityId?: string;
  campusId?: string;
  area?: string;
  q?: string;
  minPriceMinor?: number | null;
  maxPriceMinor?: number | null;
  occupancy?: number | null;
  facilities?: string[];
  onlyAvailable?: boolean;
  sort?: "distance" | "price" | "newest";
  limit?: number;
  offset?: number;
};

/**
 * The select fragment is built per request. `onlyAvailable` is interpolated as a
 * boolean literal rather than a bound parameter: PostgreSQL rejects a bound
 * parameter that the final statement never references, and the set of filters
 * changes between requests.
 */
function selectFragment(onlyAvailable: boolean): string {
  const availableOnly = onlyAvailable ? "true" : "false";
  return `
  select h.id, h.slug, h.name, h.area, h.city, h.description, h.facilities, h.is_demo,
         h.distance_from_campus_km,
         c.name as campus_name, u.name as university_name, u.id as university_id,
         (select min(rc.price_minor)::text from room_categories rc
           where rc.hostel_id = h.id and rc.is_active
             and (not ${availableOnly} or rc.available_rooms > 0)) as starting_price_minor,
         coalesce((select sum(rc.available_rooms) from room_categories rc
                    where rc.hostel_id = h.id and rc.is_active), 0)::text as available_rooms,
         (select count(*) from room_categories rc where rc.hostel_id = h.id and rc.is_active)::text as category_count,
         (select hp.id from hostel_photos hp where hp.hostel_id = h.id order by hp.sort_order, hp.created_at limit 1) as photo_id,
         (select count(*) from reviews r where r.hostel_id = h.id and r.status = 'published')::text as review_count,
         (select round(avg(r.overall_rating)::numeric, 1)::text from reviews r
           where r.hostel_id = h.id and r.status = 'published') as rating
    from hostels h
    left join campuses c on c.id = h.campus_id
    left join universities u on u.id = c.university_id
`;
}

export async function searchHostels(input: HostelSearch): Promise<HostelCard[]> {
  const params: unknown[] = [];
  const where: string[] = ["h.status = 'approved'"];

  const push = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  const onlyAvailable = input.onlyAvailable ?? true;

  if (input.universityId) {
    where.push(`u.id = ${push(input.universityId)}`);
  }
  if (input.campusId) {
    where.push(`h.campus_id = ${push(input.campusId)}`);
  }
  if (input.area) {
    where.push(`lower(h.area) = lower(${push(input.area)})`);
  }
  if (input.q) {
    const term = `%${String(input.q).trim().slice(0, 60).toLowerCase()}%`;
    where.push(`(lower(h.name) like ${push(term)} or lower(h.area) like $${params.length} or lower(coalesce(h.address,'')) like $${params.length})`);
  }
  if (input.occupancy) {
    where.push(
      `exists (select 1 from room_categories rc where rc.hostel_id = h.id and rc.is_active and rc.occupancy >= ${push(input.occupancy)})`,
    );
  }
  if (input.minPriceMinor || input.maxPriceMinor) {
    const min = input.minPriceMinor ?? 0;
    const max = input.maxPriceMinor ?? 1_000_000_00;
    where.push(
      `exists (select 1 from room_categories rc where rc.hostel_id = h.id and rc.is_active
               and rc.price_minor between ${push(min)} and ${push(max)})`,
    );
  }
  if (input.facilities?.length) {
    where.push(`h.facilities && ${push(input.facilities)}::text[]`);
  }
  if (onlyAvailable) {
    where.push(
      `exists (select 1 from room_categories rc where rc.hostel_id = h.id and rc.is_active and rc.available_rooms > 0)`,
    );
  }

  const order =
    input.sort === "price"
      ? "starting_price_minor asc nulls last, h.name"
      : input.sort === "newest"
        ? "h.approved_at desc nulls last, h.name"
        : "h.distance_from_campus_km asc nulls last, h.name";

  const limit = push(Math.min(input.limit ?? 24, 60));
  const offset = push(input.offset ?? 0);

  return query<HostelCard>(
    `${selectFragment(onlyAvailable)} where ${where.join(" and ")} order by ${order} limit ${limit} offset ${offset}`,
    params,
  );
}

export async function countHostels(input: HostelSearch): Promise<number> {
  const rows = await searchHostels({ ...input, limit: 60, offset: 0 });
  if (rows.length < 60) return rows.length;
  return 60; // capped display; refine filters to narrow further
}

export async function hostelAreas(): Promise<{ area: string; count: string }[]> {
  return query(
    `select h.area, count(*)::text as count from hostels h
      where h.status = 'approved' group by h.area order by h.area`,
  );
}

export async function featuredHostels(limit = 3): Promise<HostelCard[]> {
  return searchHostels({ limit, sort: "newest" });
}
