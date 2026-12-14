import { currentUser, isStaff } from "@/lib/auth";
import { queryOne } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function notFound() {
  return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}

/**
 * Hostel photographs are stored in the database and streamed from here, so no
 * public storage bucket is needed. Only photographs of approved hostels (or of
 * the requesting manager's own hostels) are served.
 */
export async function GET(request: Request, context: { params: Promise<{ photoId: string }> }) {
  const { photoId } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(photoId)) return notFound();

  const photo = await queryOne<{
    mime_type: string;
    data: Buffer;
    status: string;
    manager_id: string;
  }>(
    `select hp.mime_type, hp.data, h.status, h.manager_id
       from hostel_photos hp join hostels h on h.id = hp.hostel_id
      where hp.id = $1`,
    [photoId],
  );
  if (!photo) return notFound();

  const isPublic = photo.status === "approved";
  if (!isPublic) {
    const user = await currentUser();
    const canReview = isStaff(user);
    const ownsListing = user?.role === "manager" && user.id === photo.manager_id;
    if (!canReview && !ownsListing) return notFound();
  }

  return new Response(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": photo.mime_type,
      // Do not let a shared cache retain a draft image after a manager or staff
      // member viewed it. Approved listing photos can be shared publicly.
      "Cache-Control": isPublic ? "public, max-age=3600, must-revalidate" : "private, no-store",
      "Content-Disposition": "inline",
    },
  });
}
