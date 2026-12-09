import "server-only";
import { parseCoordinates } from "./hostel-write";

/** Listing input validation, shared by create and edit so both agree. */
const MAX_FACILITIES = 20;

export function parseHostelBody(body: Record<string, unknown>) {
  const name = String(body.name ?? "").trim();
  const description = String(body.description ?? "").trim();
  const area = String(body.area ?? "").trim();
  const city = String(body.city ?? "").trim() || "Accra";
  if (name.length < 3) return { error: "Enter the hostel name." as const };
  if (description.length < 40) {
    return { error: "Describe the hostel in at least a couple of sentences so students know what they are booking." as const };
  }
  if (area.length < 2) return { error: "Enter the area or neighbourhood." as const };

  const facilities = Array.isArray(body.facilities)
    ? body.facilities.filter((item): item is string => typeof item === "string").slice(0, MAX_FACILITIES)
    : [];
  const coordinates = parseCoordinates(body.latitude, body.longitude);
  const rawDistance = body.distance_from_campus_km;
  const distance =
    rawDistance === null || rawDistance === undefined || rawDistance === ""
      ? null
      : Number(rawDistance);
  if (distance !== null && (!Number.isFinite(distance) || distance < 0 || distance > 100)) {
    return { error: "Enter a valid distance from campus in kilometres." as const };
  }

  return {
    value: {
      name: name.slice(0, 120),
      description: description.slice(0, 3000),
      area: area.slice(0, 80),
      city: city.slice(0, 80),
      address: String(body.address ?? "").trim().slice(0, 200) || null,
      campus_id: typeof body.campus_id === "string" && body.campus_id ? body.campus_id : null,
      latitude: coordinates.lat,
      longitude: coordinates.lng,
      distance_from_campus_km: distance === null ? null : distance.toFixed(2),
      security_information: String(body.security_information ?? "").trim().slice(0, 1500) || null,
      house_rules: String(body.house_rules ?? "").trim().slice(0, 1500) || null,
      check_in_information: String(body.check_in_information ?? "").trim().slice(0, 1500) || null,
      facilities,
    },
  };
}

