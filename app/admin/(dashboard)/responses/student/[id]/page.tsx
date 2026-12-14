import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "@/lib/db";
import { evaluateStoredResponse } from "@/lib/validation";
import { STUDENT_SECTIONS } from "@/lib/study";
import { answersFromRow, type StudentResponse } from "@/lib/responses";
import { ResponseDetail } from "@/components/ResponseDetail";

export const dynamic = "force-dynamic";
export const metadata = { title: "Student response" };

export default async function StudentResponsePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const rows = await sql<StudentResponse>("select * from student_responses where id = $1", [id]);
  const record = rows[0];
  if (!record) notFound();
  const integrity = evaluateStoredResponse("student", answersFromRow("student", record));

  return (
    <div>
      <div className="mb-4">
        <Link href="/admin/responses/student" className="text-xs font-medium text-ink-500 hover:text-ink-900">
          ← Student responses
        </Link>
        <h1 className="mt-1 text-xl font-semibold text-ink-950">Student response</h1>
      </div>
      <ResponseDetail
        type="student"
        sections={STUDENT_SECTIONS}
        record={record as unknown as Record<string, unknown>}
        reference={record.respondent_reference}
        location={record.location}
        createdAt={new Date(record.created_at)}
        integrity={integrity}
      />
    </div>
  );
}
