import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { getStudentProfile, studentUniversities } from "@/lib/student";
import { PageHeader } from "@/components/ui";
import { AcademicProfileForm } from "@/components/AcademicProfileForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Academic profile" };

export default async function ProfilePage() {
  const user = await requireUser(["student"]);
  const [profile, universities, selected] = await Promise.all([
    getStudentProfile(user.id),
    query<{ id: string; name: string; short_name: string | null }>(
      "select id, name, short_name from universities where is_active order by name",
    ),
    studentUniversities(user.id),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Student profile"
        title="Academic profile"
        description="This tells us which campus to show you first and what stage of admission you are at. You can update it at any time, and we never ask for an admission letter."
      />
      <AcademicProfileForm
        profile={profile}
        universities={universities}
        selected={selected.map((item) => ({ id: item.university_id, isPreferred: item.is_preferred }))}
      />
    </div>
  );
}
