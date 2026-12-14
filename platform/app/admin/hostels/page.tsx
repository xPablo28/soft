import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { query } from "@/lib/db";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/ui";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hostels" };

const FILTERS = [
  { value: "submitted", label: "Awaiting verification" },
  { value: "approved", label: "Approved" },
  { value: "draft", label: "Drafts" },
  { value: "rejected", label: "Rejected" },
  { value: "suspended", label: "Suspended" },
];

export default async function AdminHostelsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireStaff();
  const { status } = await searchParams;
  const activeStatus = FILTERS.some((filter) => filter.value === status) ? status : undefined;

  const hostels = await query<{
    id: string; name: string; area: string; status: string; created_at: string; manager_name: string;
    manager_email: string; photo: string | null; categories: string; rooms: string; university: string | null;
  }>(
    `select h.id, h.name, h.area, h.status, h.created_at, u.full_name as manager_name, u.email as manager_email,
            (select hp.id from hostel_photos hp where hp.hostel_id = h.id order by hp.sort_order limit 1) as photo,
            (select count(*) from room_categories rc where rc.hostel_id = h.id)::text as categories,
            coalesce((select sum(rc.total_rooms) from room_categories rc where rc.hostel_id = h.id),0)::text as rooms,
            (select uni.short_name from campuses c join universities uni on uni.id = c.university_id where c.id = h.campus_id) as university
       from hostels h join users u on u.id = h.manager_id
      where ($1::text is null or h.status = $1::text)
      order by case when h.status = 'submitted' then 0 else 1 end, h.created_at desc`,
    [activeStatus ?? null],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Verification"
        title="Hostel listings"
        description="A listing is only visible to students after it has been approved here. Check the photographs, the address, the facilities and whether the prices are realistic for the area."
      />
      <div className="flex flex-wrap gap-2">
        <Link href="/admin/hostels" className={`${ui.btnSmall} ${!activeStatus ? "border-ink-950 bg-ink-950 text-white" : ""}`}>All</Link>
        {FILTERS.map((filter) => (
          <Link key={filter.value} href={`/admin/hostels?status=${filter.value}`} className={`${ui.btnSmall} ${activeStatus === filter.value ? "border-ink-950 bg-ink-950 text-white" : ""}`}>
            {filter.label}
          </Link>
        ))}
      </div>

      {hostels.length === 0 ? (
        <EmptyState title="No listings here" description="Nothing matches this filter yet." />
      ) : (
        <ul className="space-y-3">
          {hostels.map((hostel) => (
            <li key={hostel.id} className="flex flex-col gap-3 border border-line bg-surface p-4 sm:flex-row sm:items-center">
              <div className="h-20 w-28 shrink-0 overflow-hidden border border-line bg-paper">
                {hostel.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/hostels/photo/${hostel.photo}?v=2`} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-[11px] text-ink-400">No photo</div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-ink-950">{hostel.name}</p>
                  <Badge status={hostel.status} label={hostel.status} />
                  {hostel.university && <span className="text-[11px] text-ink-500">near {hostel.university}</span>}
                </div>
                <p className="mt-0.5 text-xs text-ink-500">
                  {hostel.area} · {hostel.categories} categories · {hostel.rooms} rooms · submitted {formatDate(hostel.created_at)}
                </p>
                <p className="text-xs text-ink-500">Manager: {hostel.manager_name} ({hostel.manager_email})</p>
              </div>
              <Link href={`/admin/hostels/${hostel.id}`} className={ui.btnSmall}>Review</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
