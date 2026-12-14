import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { Badge, Breadcrumbs, PageHeader } from "@/components/ui";
import { HostelModeration } from "@/components/HostelModeration";
import { formatDate, ui } from "@/lib/ui";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "Review listing" };

export default async function AdminHostelPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  const hostel = await queryOne<{
    id: string; name: string; slug: string; description: string | null; address: string | null; area: string;
    city: string; status: string; verification_notes: string | null; created_at: string; reviewed_at: string | null;
    manager_name: string; manager_email: string; manager_phone: string | null; manager_ref: string | null;
    university_name: string | null; campus_name: string | null; distance: string | null; security: string | null;
    house_rules: string | null; check_in: string | null; facilities: string[]; latitude: string | null; longitude: string | null;
  }>(
    `select h.id, h.name, h.slug, h.description, h.address, h.area, h.city, h.status, h.verification_notes,
            h.created_at, h.reviewed_at, u.full_name as manager_name, u.email as manager_email, u.phone as manager_phone,
            hm.manager_ref, uni.name as university_name, c.name as campus_name, h.distance_from_campus_km::text as distance,
            h.security_information as security, h.house_rules, h.check_in_information as check_in, h.facilities,
            h.latitude::text, h.longitude::text
       from hostels h
       join users u on u.id = h.manager_id
       left join hostel_managers hm on hm.user_id = h.manager_id
       left join campuses c on c.id = h.campus_id
       left join universities uni on uni.id = c.university_id
      where h.id = $1`,
    [id],
  );
  if (!hostel) notFound();

  const [photos, categories] = await Promise.all([
    query<{ id: string; caption: string | null }>(
      "select id, caption from hostel_photos where hostel_id = $1 order by sort_order, created_at",
      [hostel.id],
    ),
    query<{ id: string; name: string; occupancy: number; price_minor: string; billing_period: string; total_rooms: number; available_rooms: number; reservation_slots: number; is_active: boolean }>(
      "select id, name, occupancy, price_minor::text, billing_period, total_rooms, available_rooms, reservation_slots, is_active from room_categories where hostel_id = $1 order by created_at",
      [hostel.id],
    ),
  ]);

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ href: "/admin", label: "Overview" }, { href: "/admin/hostels", label: "Hostels" }, { label: hostel.name }]} />
      <PageHeader
        eyebrow="Verification"
        title={hostel.name}
        description={`${hostel.area}, ${hostel.city}${hostel.university_name ? ` · near ${hostel.university_name} (${hostel.campus_name})` : ""}`}
        actions={<Badge status={hostel.status} label={hostel.status} />}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className={ui.card}>
            <h2 className={ui.h2}>What students will see</h2>
            <p className={`${ui.body} mt-2 whitespace-pre-line`}>{hostel.description ?? "No description."}</p>
            <dl className="mt-4 grid gap-2 sm:grid-cols-2">
              <Row label="Address" value={hostel.address ?? "Not given"} />
              <Row label="Distance from campus" value={hostel.distance ? `${hostel.distance} km` : "Not given"} />
              <Row label="Coordinates" value={hostel.latitude ? `${hostel.latitude}, ${hostel.longitude}` : "Not given"} />
              <Row label="Facilities" value={hostel.facilities.length > 0 ? hostel.facilities.join(", ") : "None listed"} />
              <Row label="Security" value={hostel.security ?? "Not given"} />
              <Row label="House rules" value={hostel.house_rules ?? "Not given"} />
              <Row label="Check-in" value={hostel.check_in ?? "Not given"} />
              <Row label="Created" value={formatDate(hostel.created_at)} />
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={`/hostels/${hostel.slug}`} className={ui.btnSmall}>Public page</Link>
              <Link href={`/admin/managers?q=${encodeURIComponent(hostel.manager_email)}`} className={ui.btnSmall}>Manager account</Link>
            </div>
          </section>

          <section className={ui.card}>
            <h2 className={ui.h2}>Photographs ({photos.length})</h2>
            {photos.length === 0 ? (
              <p className={`${ui.body} mt-2`}>No photographs uploaded.</p>
            ) : (
              <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {photos.map((photo) => (
                  <li key={photo.id} className="border border-line">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/hostels/photo/${photo.id}?v=2`} alt={photo.caption ?? ""} className="aspect-[4/3] w-full object-cover" />
                    {photo.caption && <p className="px-1.5 py-1 text-[11px] text-ink-500">{photo.caption}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={ui.card}>
            <h2 className={ui.h2}>Room categories</h2>
            {categories.length === 0 ? (
              <p className={`${ui.body} mt-2`}>No room categories yet.</p>
            ) : (
              <table className={`${ui.table} mt-3`}>
                <thead>
                  <tr>
                    <th className={ui.th}>Category</th>
                    <th className={ui.th}>Sleeps</th>
                    <th className={ui.th}>Price</th>
                    <th className={ui.th}>Rooms</th>
                    <th className={ui.th}>Available</th>
                    <th className={ui.th}>Reservation slots</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((category) => (
                    <tr key={category.id}>
                      <td className={ui.td}>{category.name}{!category.is_active && <span className="ml-1 text-[11px] text-ink-400">(inactive)</span>}</td>
                      <td className={ui.td}>{category.occupancy}</td>
                      <td className={ui.td}>{formatMoney(Number(category.price_minor))} / {category.billing_period}</td>
                      <td className={ui.td}>{category.total_rooms}</td>
                      <td className={ui.td}>{category.available_rooms}</td>
                      <td className={ui.td}>{category.reservation_slots}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <HostelModeration hostelId={hostel.id} status={hostel.status} notes={hostel.verification_notes} />
          <section className={ui.card}>
            <h2 className={ui.h3}>Manager</h2>
            <dl className="mt-2 space-y-1.5 text-sm">
              <div><dt className="text-xs text-ink-500">Name</dt><dd>{hostel.manager_name}</dd></div>
              <div><dt className="text-xs text-ink-500">Email</dt><dd className="break-all">{hostel.manager_email}</dd></div>
              <div><dt className="text-xs text-ink-500">Phone</dt><dd>{hostel.manager_phone ?? "Not given"}</dd></div>
              <div><dt className="text-xs text-ink-500">Manager reference</dt><dd className="font-mono text-xs">{hostel.manager_ref ?? "—"}</dd></div>
            </dl>
            {hostel.reviewed_at && <p className="mt-2 text-[11px] text-ink-500">Last reviewed {formatDate(hostel.reviewed_at)}</p>}
          </section>
        </aside>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="text-sm text-ink-800">{value}</dd>
    </div>
  );
}
