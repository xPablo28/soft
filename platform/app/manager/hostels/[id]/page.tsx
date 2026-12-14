import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { categoriesFor, photosFor } from "@/lib/hostel-detail";
import { PageHeader, Badge, Breadcrumbs } from "@/components/ui";
import { HostelForm } from "@/components/HostelForm";
import { PhotoManager } from "@/components/PhotoManager";
import { SubmitListingButton } from "@/components/SubmitListingButton";
import { formatDate, ui } from "@/lib/ui";
import { ArchiveDemoListingButton } from "@/components/ArchiveDemoListingButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit listing" };

export default async function EditHostelPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(["manager"]);
  const { id } = await params;

  const hostel = await queryOne<{
    id: string; name: string; slug: string; description: string | null; address: string | null; area: string;
    city: string; campus_id: string | null; latitude: string | null; longitude: string | null;
    distance_from_campus_km: string | null; security_information: string | null; facilities: string[];
    house_rules: string | null; check_in_information: string | null; status: string; verification_notes: string | null;
    reviewed_at: string | null; created_at: string; is_demo: boolean; archived_at: string | null;
  }>(
    `select id, name, slug, description, address, area, city, campus_id, latitude::text, longitude::text,
            distance_from_campus_km::text, security_information, facilities, house_rules, check_in_information,
            status, verification_notes, reviewed_at, created_at, is_demo, archived_at::text
       from hostels where id = $1 and manager_id = $2`,
    [id, user.id],
  );
  if (!hostel) notFound();

  const [campuses, photos, categories] = await Promise.all([
    query<{ id: string; name: string; university_name: string }>(
      `select c.id, c.name, u.name as university_name from campuses c join universities u on u.id = c.university_id
        where c.is_active order by u.name, c.name`,
    ),
    photosFor(hostel.id),
    categoriesFor(hostel.id, true),
  ]);

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ href: "/manager", label: "Dashboard" }, { href: "/manager/hostels", label: "Hostels" }, { label: hostel.name }]} />
      <PageHeader
        eyebrow={`Listing · ${hostel.status}`}
        title={hostel.name}
        description={`Created ${formatDate(hostel.created_at)}${hostel.reviewed_at ? ` · last reviewed ${formatDate(hostel.reviewed_at)}` : ""}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={`/manager/hostels/${hostel.id}/rooms`} className={ui.btnSecondary}>Rooms ({categories.length})</Link>
            <Link href={`/hostels/${hostel.slug}`} className={ui.btnSecondary}>Preview</Link>
            <SubmitListingButton hostelId={hostel.id} status={hostel.status} hasPhoto={photos.length > 0} hasRooms={categories.some((c) => c.available_rooms > 0)} />
            {hostel.is_demo && !hostel.archived_at && (
              <ArchiveDemoListingButton hostelId={hostel.id} hostelName={hostel.name} />
            )}
          </div>
        }
      />

      {hostel.is_demo && (
        <div role="note" className="border-2 border-amber-ink/30 bg-amber-bg px-4 py-3 text-sm leading-relaxed text-amber-ink">
          <strong>PRESENTATION DEMO.</strong> This sample listing and its bundled photographs are illustrative only.
          {hostel.archived_at
            ? " It is archived and hidden from public search. Existing transaction and booking history has been preserved."
            : " Its simulated checkout never charges money or creates manager payouts."}
        </div>
      )}

      {hostel.verification_notes && (
        <div className="border border-amber-bg bg-amber-bg px-4 py-3 text-sm text-amber-ink">
          <span className="font-semibold">Reviewer note:</span> {hostel.verification_notes}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section>
          <h2 className={ui.h2}>Listing details</h2>
          <div className="mt-3">
            <HostelForm
              campuses={campuses}
              values={{
                id: hostel.id,
                name: hostel.name,
                description: hostel.description ?? "",
                address: hostel.address ?? "",
                area: hostel.area,
                city: hostel.city,
                campus_id: hostel.campus_id,
                latitude: hostel.latitude,
                longitude: hostel.longitude,
                distance_from_campus_km: hostel.distance_from_campus_km,
                security_information: hostel.security_information ?? "",
                facilities: hostel.facilities,
                house_rules: hostel.house_rules ?? "",
                check_in_information: hostel.check_in_information ?? "",
                status: hostel.status,
              }}
            />
          </div>
        </section>
        <aside className="space-y-6">
          <PhotoManager hostelId={hostel.id} photos={photos} />
          <section className={ui.card}>
            <h2 className={ui.h3}>Verification</h2>
            <div className="mt-2 flex items-center gap-2">
              <Badge status={hostel.status} label={hostel.status} />
            </div>
            <p className={`${ui.body} mt-2`}>
              Submitting sends the listing to platform staff. They check the photographs, description, room
              categories and prices, then approve or return it with a note.
            </p>
            <ul className="mt-2 space-y-1 text-xs text-ink-600">
              <li>{photos.length > 0 ? "✓" : "•"} At least one photograph</li>
              <li>{categories.some((c) => c.available_rooms > 0) ? "✓" : "•"} One room category with an available room</li>
              <li>• Description, facilities and security information</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
