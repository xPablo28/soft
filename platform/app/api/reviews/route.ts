import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { queryOne, query } from "@/lib/db";
import { screenContactDetails } from "@/lib/contact-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Verified reviews only: the booking must be the student's, paid, and started. */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to write a review." }, { status: 401 });
  if (user.role !== "student") return NextResponse.json({ error: "Students only." }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const bookingId = String(body.booking_id ?? "");
  const booking = await queryOne<{
    id: string;
    hostel_id: string;
    status: string;
    accommodation_start: string;
  }>("select id, hostel_id, status, accommodation_start::text from bookings where id = $1 and student_id = $2", [
    bookingId,
    user.id,
  ]);
  if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  if (!["checked_in", "completed"].includes(booking.status)) {
    return NextResponse.json(
      { error: "Reviews open once your stay has started and the booking is confirmed." },
      { status: 409 },
    );
  }
  if (new Date(booking.accommodation_start) > new Date()) {
    return NextResponse.json({ error: "You can review after your move-in date." }, { status: 409 });
  }
  const existing = await queryOne("select 1 from reviews where booking_id = $1", [booking.id]);
  if (existing) return NextResponse.json({ error: "You have already reviewed this stay." }, { status: 409 });

  const rating = (value: unknown): number | null => {
    const n = Number(value);
    return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
  };
  const overall = rating(body.overall_rating);
  if (!overall) return NextResponse.json({ error: "Choose an overall rating." }, { status: 400 });

  const comment = typeof body.comment === "string" ? body.comment.trim().slice(0, 1500) : "";
  if (comment.length < 20) {
    return NextResponse.json({ error: "Write at least a sentence about your stay." }, { status: 400 });
  }

  const contact = screenContactDetails(comment);
  if (contact) return NextResponse.json({ error: contact.error, code: "contact_details" }, { status: 422 });

  await query(
    `insert into reviews (hostel_id, booking_id, student_id, overall_rating, cleanliness_rating,
                          security_rating, location_rating, facilities_rating, comment, status)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'published')`,
    [
      booking.hostel_id,
      booking.id,
      user.id,
      overall,
      rating(body.cleanliness_rating),
      rating(body.security_rating),
      rating(body.location_rating),
      rating(body.facilities_rating),
      comment,
    ],
  );

  return NextResponse.json({ ok: true });
}
