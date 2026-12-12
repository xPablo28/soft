import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { categoriesFor } from "@/lib/hostel-detail";
import { PageHeader, Breadcrumbs } from "@/components/ui";
import { RoomManager } from "@/components/RoomManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rooms and availability" };

export default async function RoomsPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(["manager"]);
  const { id } = await params;
  const hostel = await queryOne<{ id: string; name: string; slug: string }>(
    "select id, name, slug from hostels where id = $1 and manager_id = $2",
    [id, user.id],
  );
  if (!hostel) notFound();

  const categories = await categoriesFor(hostel.id, true);
  const inventory = await query<{ id: string; room_category_id: string; room_number: string; status: string }>(
    `select ri.id, ri.room_category_id, ri.room_number, ri.status
       from room_inventory ri join room_categories rc on rc.id = ri.room_category_id
      where rc.hostel_id = $1 order by ri.room_category_id, ri.room_number`,
    [hostel.id],
  );

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ href: "/manager", label: "Dashboard" }, { href: "/manager/hostels", label: "Hostels" }, { href: `/manager/hostels/${hostel.id}`, label: hostel.name }, { label: "Rooms" }]} />
      <PageHeader
        eyebrow="Inventory"
        title="Rooms and availability"
        description="Each room is tracked individually. A room held during checkout, committed to a reservation or occupied by a booking cannot be sold twice."
        actions={<Link href={`/manager/hostels/${hostel.id}`} className="text-sm text-flame-700 hover:underline">Back to listing</Link>}
      />
      <RoomManager
        hostelId={hostel.id}
        categories={categories.map((category) => ({ ...category, price_minor: String(category.price_minor) }))}
        inventory={inventory}
      />
    </div>
  );
}
