import { NextResponse } from "next/server";
import { searchHostels } from "@/lib/hostels";
import { parseMoneyToMinor } from "@/lib/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public hostel search used by the discovery page and API clients.
 * Query parameters mirror the filters students see:
 *   university, campus, area, q, min_price, max_price, occupancy,
 *   facility (repeatable), available, sort, limit, offset
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const params = url.searchParams;
  const int = (name: string) => {
    const raw = params.get(name);
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? Math.trunc(value) : null;
  };

  const sortParam = params.get("sort");
  const hostels = await searchHostels({
    universityId: params.get("university") ?? undefined,
    campusId: params.get("campus") ?? undefined,
    area: params.get("area") ?? undefined,
    q: params.get("q") ?? undefined,
    minPriceMinor: parseMoneyToMinor(params.get("min_price") ?? ""),
    maxPriceMinor: parseMoneyToMinor(params.get("max_price") ?? ""),
    occupancy: int("occupancy"),
    facilities: params.getAll("facility").filter(Boolean).slice(0, 10),
    onlyAvailable: params.get("available") !== "0",
    sort: sortParam === "price" || sortParam === "newest" ? sortParam : "distance",
    limit: Math.min(Math.max(int("limit") ?? 24, 1), 60),
    offset: Math.max(int("offset") ?? 0, 0),
  });

  return NextResponse.json({ hostels });
}
