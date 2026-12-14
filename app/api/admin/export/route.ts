import { NextResponse, type NextRequest } from "next/server";
import { getSession, audit } from "@/lib/auth";
import { parseFilters } from "@/lib/filters";
import { applyFilters, getResearchRows } from "@/lib/responses";
import { buildCombinedCsv, buildCsv } from "@/lib/csv";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function stamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}`;
}

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Administrator sign-in required." }, { status: 401 });
  }

  const dataset = request.nextUrl.searchParams.get("dataset") ?? "students";
  if (!["students", "managers", "combined"].includes(dataset)) {
    return NextResponse.json({ ok: false, error: "Unknown dataset." }, { status: 400 });
  }

  const filters = parseFilters(request.nextUrl.searchParams);
  try {
    const [students, managers] = await Promise.all([getResearchRows("student"), getResearchRows("manager")]);
    let csv: string;
    let filename: string;
    if (dataset === "students") {
      const rows = applyFilters("student", students, filters);
      csv = buildCsv("student", rows);
      filename = `student-survey-responses-${stamp()}.csv`;
    } else if (dataset === "managers") {
      const rows = applyFilters("manager", managers, filters);
      csv = buildCsv("manager", rows);
      filename = `hostel-manager-responses-${stamp()}.csv`;
    } else {
      csv = buildCombinedCsv(students, managers);
      filename = `combined-research-dataset-${stamp()}.csv`;
    }

    await audit(session.user.id, session.user.email, "export.download", {
      dataset,
      filters,
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[export] failed", error);
    return NextResponse.json({ ok: false, error: "The export could not be generated." }, { status: 500 });
  }
}
