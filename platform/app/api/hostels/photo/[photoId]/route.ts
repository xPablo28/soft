import { queryOne } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Hostel photographs are stored in the database and streamed from here, so no
 * public storage bucket is needed. Only photographs of approved hostels (or of
 * the requesting manager's own hostels) are served.
 */
export async function GET(request: Request, context: { params: Promise<{ photoId: string }> }) {
  const { photoId } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(photoId)) return new Response("Not found", { status: 404 });

  const photo = await queryOne<{ mime_type: string; data: Buffer; status: string }>(
    `select hp.mime_type, hp.data, h.status
       from hostel_photos hp join hostels h on h.id = hp.hostel_id
      where hp.id = $1`,
    [photoId],
  );
  if (!photo) return new Response("Not found", { status: 404 });
  if (photo.status !== "approved") return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": photo.mime_type,
      "Cache-Control": "public, max-age=3600, must-revalidate",
      "Content-Disposition": "inline",
    },
  });
}
