import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { ownedHostel, auditHostel } from "@/lib/hostel-write";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

/**
 * Upload a hostel photograph. Files are validated by magic bytes (not only by
 * the declared content type), stored in the database and served through
 * /api/hostels/photo/[id], so no public storage bucket is required.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user || user.role !== "manager") return NextResponse.json({ error: "Manager accounts only." }, { status: 403 });

  const { id } = await context.params;
  const hostel = await ownedHostel(id, user.id);
  if (!hostel) return NextResponse.json({ error: "Hostel not found." }, { status: 404 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("photo");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a photograph to upload." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Photographs must be 4 MB or smaller." }, { status: 400 });
  if (file.size === 0) return NextResponse.json({ error: "That file is empty." }, { status: 400 });

  const buffer = Buffer.from(await file.arrayBuffer());
  const mime = sniffImage(buffer);
  if (!mime || !ALLOWED.has(mime)) {
    return NextResponse.json({ error: "Upload a JPEG, PNG or WebP image." }, { status: 400 });
  }

  const count = await queryOne<{ count: string }>(
    "select count(*)::text as count from hostel_photos where hostel_id = $1",
    [hostel.id],
  );
  if (Number(count?.count ?? 0) >= 8) {
    return NextResponse.json({ error: "A listing can have up to 8 photographs. Remove one to add another." }, { status: 409 });
  }

  const caption = typeof form?.get("caption") === "string" ? String(form.get("caption")).slice(0, 160) : null;
  const inserted = await queryOne<{ id: string }>(
    `insert into hostel_photos (hostel_id, mime_type, data, caption, sort_order, byte_size)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [hostel.id, mime, buffer, caption, Number(count?.count ?? 0), buffer.length],
  );
  await auditHostel("hostel.photo_uploaded", user.id, hostel.id, { photo_id: inserted?.id, bytes: buffer.length });
  return NextResponse.json({ ok: true, photo_id: inserted?.id });
}

/** Replace a manager's image or edit its caption; replacements get a new ID to invalidate cached URLs. */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user || user.role !== "manager") return NextResponse.json({ error: "Manager accounts only." }, { status: 403 });

  const { id } = await context.params;
  const hostel = await ownedHostel(id, user.id);
  if (!hostel) return NextResponse.json({ error: "Hostel not found." }, { status: 404 });

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Invalid photograph update." }, { status: 400 });

  const photoId = new URL(request.url).searchParams.get("photo") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(photoId)) return NextResponse.json({ error: "Photograph not found." }, { status: 404 });

  const photoValue = form.get("photo");
  const file = photoValue instanceof File && photoValue.name ? photoValue : null;
  const captionValue = form.get("caption");
  const hasCaption = typeof captionValue === "string";
  if (!file && !hasCaption) {
    return NextResponse.json({ error: "Choose a replacement image or edit the caption." }, { status: 400 });
  }

  let mime: string | null = null;
  let buffer: Buffer | null = null;
  if (file) {
    if (file.size > MAX_BYTES) return NextResponse.json({ error: "Photographs must be 4 MB or smaller." }, { status: 400 });
    if (file.size === 0) return NextResponse.json({ error: "That file is empty." }, { status: 400 });
    buffer = Buffer.from(await file.arrayBuffer());
    mime = sniffImage(buffer);
    if (!mime || !ALLOWED.has(mime)) {
      return NextResponse.json({ error: "Upload a JPEG, PNG or WebP image." }, { status: 400 });
    }
  }

  const caption = hasCaption ? String(captionValue).trim().slice(0, 160) || null : undefined;
  let updated: { id: string } | null;
  if (buffer && mime && hasCaption) {
    updated = await queryOne<{ id: string }>(
      `update hostel_photos set id = gen_random_uuid(), mime_type = $3, data = $4, caption = $5, byte_size = $6
        where id = $1 and hostel_id = $2 returning id`,
      [photoId, hostel.id, mime, buffer, caption, buffer.length],
    );
  } else if (buffer && mime) {
    updated = await queryOne<{ id: string }>(
      `update hostel_photos set id = gen_random_uuid(), mime_type = $3, data = $4, byte_size = $5
        where id = $1 and hostel_id = $2 returning id`,
      [photoId, hostel.id, mime, buffer, buffer.length],
    );
  } else {
    updated = await queryOne<{ id: string }>(
      `update hostel_photos set caption = $3 where id = $1 and hostel_id = $2 returning id`,
      [photoId, hostel.id, caption],
    );
  }

  if (!updated) return NextResponse.json({ error: "Photograph not found." }, { status: 404 });
  await auditHostel(buffer ? "hostel.photo_replaced" : "hostel.photo_caption_updated", user.id, hostel.id, {
    previous_photo_id: photoId,
    photo_id: updated.id,
    ...(buffer ? { bytes: buffer.length } : {}),
  });
  return NextResponse.json({ ok: true, photo_id: updated.id });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user || user.role !== "manager") return NextResponse.json({ error: "Manager accounts only." }, { status: 403 });
  const { id } = await context.params;
  const hostel = await ownedHostel(id, user.id);
  if (!hostel) return NextResponse.json({ error: "Hostel not found." }, { status: 404 });

  const url = new URL(request.url);
  const photoId = url.searchParams.get("photo") ?? "";
  await query("delete from hostel_photos where id = $1 and hostel_id = $2", [photoId, hostel.id]);
  await auditHostel("hostel.photo_removed", user.id, hostel.id, { photo_id: photoId });
  return NextResponse.json({ ok: true });
}

function sniffImage(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return "image/png";
  if (buffer.slice(0, 4).toString("ascii") === "RIFF" && buffer.slice(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }
  return null;
}
