import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "@/lib/db";
import { evaluateStoredResponse } from "@/lib/validation";
import { MANAGER_SECTIONS } from "@/lib/study";
import { answersFromRow, type ManagerResponse } from "@/lib/responses";
import { ResponseDetail } from "@/components/ResponseDetail";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hostel manager response" };

export default async function ManagerResponsePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const rows = await sql<ManagerResponse>("select * from hostel_manager_responses where id = $1", [id]);
  const record = rows[0];
  if (!record) notFound();
  const integrity = evaluateStoredResponse("manager", answersFromRow("manager", record));

  return (
    <div>
      <div className="mb-4">
        <Link href="/admin/responses/manager" className="text-xs font-medium text-ink-500 hover:text-ink-900">
          ← Hostel manager responses
        </Link>
        <h1 className="mt-1 text-xl font-semibold text-ink-950">Hostel manager response</h1>
      </div>
      <ResponseDetail
        type="manager"
        sections={MANAGER_SECTIONS}
        record={record as unknown as Record<string, unknown>}
        reference={record.respondent_reference}
        location={record.location}
        createdAt={new Date(record.created_at)}
        integrity={integrity}
      />
    </div>
  );
}
