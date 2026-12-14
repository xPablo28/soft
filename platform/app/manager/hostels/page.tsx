import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { PageHeader, EmptyState, Badge } from "@/components/ui";
import { formatDate, ui } from "@/lib/ui";
import { ArchiveDemoListingButton } from "@/components/ArchiveDemoListingButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "My hostels" };

export default async function ManagerHostelsPage() {
  const user = await requireUser(["manager"]);
  const hostels = await query<{
    id: string;
    name: string;
    slug: string;
    area: string;
    status: string;
    is_demo: boolean;
    archived_at: string | null;
    verification_notes: string | null;
    created_at: string;
    categories: string;
    rooms: string;
    available: string;
    photo_id: string | null;
  }>(
    `select h.id, h.name, h.slug, h.area, h.status, h.is_demo, h.archived_at::text, h.verification_notes, h.created_at,
            (select count(*) from room_categories rc where rc.hostel_id = h.id)::text as categories,
            coalesce((select sum(rc.total_rooms) from room_categories rc where rc.hostel_id = h.id), 0)::text as rooms,
            coalesce((select sum(rc.available_rooms) from room_categories rc where rc.hostel_id = h.id), 0)::text as available,
            (select hp.id from hostel_photos hp where hp.hostel_id = h.id order by hp.sort_order limit 1) as photo_id
       from hostels h where h.manager_id = $1 order by h.created_at desc`,
    [user.id],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Listings"
        title="My hostels"
        description="A listing becomes visible to students after our team approves it. Keep photographs, prices and availability accurate; students rely on them."
        actions={<Link href="/manager/hostels/new" className={ui.btn}>Add a hostel</Link>}
      />
      {hostels.length === 0 ? (
        <EmptyState
          title="No hostels yet"
          description="Add your hostel with photographs, room categories and prices, then submit it for verification."
          action={{ href: "/manager/hostels/new", label: "Add your first hostel" }}
        />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {hostels.map((hostel) => (
            <li key={hostel.id} className="border border-line bg-surface">
              <div className="flex gap-4 p-4">
                <div className="h-24 w-32 shrink-0 overflow-hidden border border-line bg-paper">
                  {hostel.photo_id ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/hostels/photo/${hostel.photo_id}?v=2`} alt={hostel.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[11px] text-ink-400">No photograph</div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-ink-950">{hostel.name}</p>
                    <div className="flex flex-wrap justify-end gap-1">
                      {hostel.is_demo && <Badge status="draft" label="demo" />}
                      <Badge status={hostel.archived_at ? "suspended" : hostel.status} label={hostel.archived_at ? "archived" : hostel.status} />
                    </div>
                  </div>
                  {hostel.is_demo && <p className="mt-1 text-[11px] font-medium text-amber-ink">Presentation fixture · illustrative details and photos</p>}
                  <p className="mt-0.5 text-xs text-ink-500">
                    {hostel.area} · {hostel.categories} categories · {hostel.available} of {hostel.rooms} rooms free
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-400">Created {formatDate(hostel.created_at)}</p>
                  {hostel.verification_notes && (
                    <p className="mt-1.5 border-l-2 border-amber-ink/40 pl-2 text-xs text-ink-600">
                      Reviewer note: {hostel.verification_notes}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-line p-3">
                <Link href={`/manager/hostels/${hostel.id}`} className={ui.btnSmall}>Edit listing</Link>
                <Link href={`/manager/hostels/${hostel.id}/rooms`} className={ui.btnSmall}>Rooms and availability</Link>
                <Link href={`/hostels/${hostel.slug}`} className={ui.btnSmall}>Preview</Link>
                {hostel.is_demo && !hostel.archived_at && (
                  <ArchiveDemoListingButton hostelId={hostel.id} hostelName={hostel.name} />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
