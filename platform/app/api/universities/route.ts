import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public university and campus directory, flattened to one row per campus. */
export async function GET() {
  const rows = await query<{
    id: string;
    name: string;
    short_name: string | null;
    city: string;
    region: string | null;
    campus_id: string | null;
    campus_name: string | null;
    campus_address: string | null;
    latitude: string | null;
    longitude: string | null;
  }>(
    `select u.id, u.name, u.short_name, u.city, u.region,
            c.id as campus_id, c.name as campus_name, c.address as campus_address,
            coalesce(c.latitude, u.latitude)::text as latitude,
            coalesce(c.longitude, u.longitude)::text as longitude
       from universities u
       left join campuses c on c.university_id = u.id and c.is_active
      where u.is_active
      order by u.name, c.name`,
  );
  return NextResponse.json({ universities: rows });
}
