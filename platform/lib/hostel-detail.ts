import "server-only";
import { query, queryOne } from "./db";

export type HostelDetail = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  address: string | null;
  area: string;
  city: string;
  latitude: string | null;
  longitude: string | null;
  distance_from_campus_km: string | null;
  security_information: string | null;
  facilities: string[];
  house_rules: string | null;
  check_in_information: string | null;
  status: string;
  is_demo: boolean;
  manager_id: string;
  campus_id: string | null;
  campus_name: string | null;
  university_name: string | null;
  university_id: string | null;
  campus_latitude: string | null;
  campus_longitude: string | null;
};

export type Category = {
  id: string;
  name: string;
  occupancy: number;
  price_minor: string;
  billing_period: string;
  facilities: string[];
  description: string | null;
  total_rooms: number;
  available_rooms: number;
  reservation_slots: number;
  reservation_slots_committed: number;
};

export async function getHostelBySlug(slug: string): Promise<HostelDetail | null> {
  return queryOne<HostelDetail>(
    `select h.id, h.slug, h.name, h.description, h.address, h.area, h.city, h.latitude, h.longitude,
            h.distance_from_campus_km, h.security_information, h.facilities, h.house_rules,
            h.check_in_information, h.status, h.is_demo, h.manager_id, h.campus_id,
            c.name as campus_name, u.name as university_name, u.id as university_id,
            c.latitude::text as campus_latitude, c.longitude::text as campus_longitude
       from hostels h
       left join campuses c on c.id = h.campus_id
       left join universities u on u.id = c.university_id
      where h.slug = $1`,
    [slug],
  );
}

export async function categoriesFor(hostelId: string, includeInactive = false): Promise<Category[]> {
  return query<Category>(
    `select id, name, occupancy, price_minor::text, billing_period, facilities, description,
            total_rooms, available_rooms, reservation_slots, reservation_slots_committed
       from room_categories
      where hostel_id = $1 ${includeInactive ? "" : "and is_active"}
      order by price_minor`,
    [hostelId],
  );
}

export async function photosFor(hostelId: string) {
  return query<{ id: string; caption: string | null }>(
    "select id, caption from hostel_photos where hostel_id = $1 order by sort_order, created_at",
    [hostelId],
  );
}

export async function reviewsFor(hostelId: string) {
  return query<{
    id: string;
    overall_rating: number;
    cleanliness_rating: number | null;
    security_rating: number | null;
    location_rating: number | null;
    facilities_rating: number | null;
    comment: string | null;
    created_at: string;
    first_name: string;
  }>(
    `select r.id, r.overall_rating, r.cleanliness_rating, r.security_rating, r.location_rating,
            r.facilities_rating, r.comment, r.created_at,
            split_part(u.full_name, ' ', 1) as first_name
       from reviews r join users u on u.id = r.student_id
      where r.hostel_id = $1 and r.status = 'published'
      order by r.created_at desc limit 30`,
    [hostelId],
  );
}

/** OpenStreetMap embed (no API key). Coordinates are the approximate hostel point. */
export function mapEmbedUrl(lat: string | number, lng: string | number, zoom = 15): string {
  const la = Number(lat);
  const ln = Number(lng);
  const delta = 0.012 / (zoom / 15);
  const bbox = [ln - delta, la - delta, ln + delta, la + delta].join("%2C");
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${la}%2C${ln}`;
}
