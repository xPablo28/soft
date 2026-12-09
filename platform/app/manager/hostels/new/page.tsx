import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { HostelForm } from "@/components/HostelForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add a hostel" };

export default async function NewHostelPage() {
  await requireUser(["manager"]);
  const campuses = await query<{ id: string; name: string; university_name: string }>(
    `select c.id, c.name, u.name as university_name from campuses c join universities u on u.id = c.university_id
      where c.is_active and u.is_active order by u.name, c.name`,
  );
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="New listing" title="Add a hostel" description="Give students complete, accurate information. You can add photographs and room categories after saving." />
      <HostelForm campuses={campuses} />
    </div>
  );
}
