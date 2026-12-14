import { NextResponse } from "next/server";
import { createHash, randomInt } from "node:crypto";
import { getDb } from "@/lib/db";
import { validateSubmission } from "@/lib/validation";
import { answersHash } from "@/lib/responses";
import type { SurveyType } from "@/lib/study";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REFERENCE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function makeReference(type: SurveyType): string {
  const prefix = type === "student" ? "STU" : "MGR";
  let suffix = "";
  for (let i = 0; i < 6; i += 1) suffix += REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)];
  return `${prefix}-${new Date().getFullYear()}-${suffix}`;
}

function clientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return request.headers.get("x-real-ip") ?? "local";
}

/** Salted hash of the request origin, so raw addresses are never stored. */
function throttleKey(request: Request): string {
  const salt = process.env.THROTTLE_SALT ?? "hostel-research-throttle";
  return createHash("sha256").update(`${salt}|${clientAddress(request)}`).digest("hex").slice(0, 40);
}

const WINDOW_MINUTES = 10;
const MAX_PER_WINDOW = Number(process.env.SURVEY_RATE_LIMIT ?? 60);

/** Generous limit: field researchers may submit many interviews from one phone. */
async function withinRateLimit(key: string): Promise<boolean> {
  const db = await getDb();
  const result = await db.query<{ attempts: number; window_start: Date }>(
    `insert into request_throttle (bucket, attempts, window_start)
     values ($1, 1, now())
     on conflict (bucket) do update set
       attempts = case
         when request_throttle.window_start < now() - ($2 || ' minutes')::interval then 1
         else request_throttle.attempts + 1
       end,
       window_start = case
         when request_throttle.window_start < now() - ($2 || ' minutes')::interval then now()
         else request_throttle.window_start
       end
     returning attempts`,
    [key, String(WINDOW_MINUTES)],
  );
  const attempts = result.rows[0]?.attempts ?? 0;
  return attempts <= MAX_PER_WINDOW;
}

type InsertPayload = Record<string, unknown>;

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "The submission could not be read." }, { status: 400 });
  }

  const body = raw as Record<string, unknown>;
  const clientToken =
    typeof body.clientToken === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(body.clientToken)
      ? body.clientToken
      : null;

  try {
    if (!(await withinRateLimit(throttleKey(request)))) {
      return NextResponse.json(
        { ok: false, error: "Too many submissions from this connection. Wait a few minutes and try again." },
        { status: 429 },
      );
    }

    const parsed = validateSubmission(body);
    if (!parsed.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.general ?? "Some answers are missing or invalid. Review the highlighted questions.",
          errors: parsed.errors,
        },
        { status: 422 },
      );
    }

    const { type, location, answers } = parsed.value;
    const db = await getDb();
    const table = type === "student" ? "student_responses" : "hostel_manager_responses";
    const hash = answersHash(type, answers);
    const token = clientToken ?? `srv-${createHash("sha256").update(hash).digest("hex").slice(0, 40)}`;

    if (clientToken) {
      const duplicateToken = await db.query(
        `select respondent_reference from ${table} where client_token = $1 limit 1`,
        [clientToken],
      );
      if (duplicateToken.rows.length > 0) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "This questionnaire was already submitted from this device. Open the survey link again to start a new response.",
          },
          { status: 409 },
        );
      }
    }

    const duplicateAnswers = await db.query(
      `select respondent_reference from ${table} where answers_hash = $1 and created_at > now() - interval '24 hours' limit 1`,
      [hash],
    );
    if (duplicateAnswers.rows.length > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "These exact answers were submitted in the last 24 hours, so this response was not stored again.",
        },
        { status: 409 },
      );
    }

    const attempts = 4;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const reference = makeReference(type);
      try {
        if (type === "student") {
          const payload: InsertPayload = {
            respondent_reference: reference,
            location,
            client_token: token,
            answers_hash: hash,
            ...answers,
            additional_features: (answers.additional_features as string | undefined) ?? null,
          };
          await insertStudent(db, payload);
        } else {
          const payload: InsertPayload = {
            respondent_reference: reference,
            location,
            client_token: token,
            answers_hash: hash,
            ...answers,
            additional_concerns: (answers.additional_concerns as string | undefined) ?? null,
          };
          await insertManager(db, payload);
        }
        return NextResponse.json({ ok: true, reference }, { status: 201 });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (message.includes("respondent_reference") && message.includes("unique") && attempt < attempts - 1) {
          continue;
        }
        throw error;
      }
    }
    return NextResponse.json({ ok: false, error: "The response could not be stored. Please try again." }, { status: 500 });
  } catch (error) {
    console.error("[survey] submission failed", error);
    return NextResponse.json(
      { ok: false, error: "The response could not be stored because of a server error. Please try again." },
      { status: 500 },
    );
  }
}

const STUDENT_COLUMNS = [
  "respondent_reference",
  "location",
  "client_token",
  "answers_hash",
  "institution",
  "educational_status",
  "universities_applied_to",
  "universities_applied_to_other",
  "programme",
  "accommodation_secured",
  "accommodation_search_method",
  "accommodation_search_method_other",
  "accommodation_challenges",
  "prior_accommodation_difficulty",
  "travelled_without_accommodation",
  "hostel_selection_priorities",
  "platform_interest",
  "pre_admission_reservation_interest",
  "expected_hostel_information",
  "expected_hostel_information_other",
  "confidence_in_verified_information",
  "platform_communication_preference",
  "preferred_package",
  "price_affordability",
  "willingness_to_pay",
  "maximum_monthly_reservation_price",
  "trust_requirements",
  "distrust_concerns",
  "receipt_expectation",
  "reminder_preference",
  "extension_interest",
  "additional_features",
] as const;

const MANAGER_COLUMNS = [
  "respondent_reference",
  "location",
  "client_token",
  "answers_hash",
  "hostel_name",
  "hostel_location",
  "student_population_served",
  "number_of_rooms",
  "room_categories",
  "accommodation_prices",
  "rooms_available",
  "student_discovery_methods",
  "enquiry_period",
  "pre_admission_enquiries",
  "operational_challenges",
  "failed_enquiries",
  "platform_interest",
  "pre_admission_reservation_willingness",
  "maximum_commitment_period",
  "willingness_to_accept_140",
  "compensation_adequacy",
  "reservation_slots",
  "allocation_preference",
  "commitment_conditions",
  "dashboard_interest",
  "notification_preference",
  "reservation_honouring_agreement",
  "accommodation_commission_willingness",
  "additional_concerns",
] as const;

async function insertStudent(db: Awaited<ReturnType<typeof getDb>>, payload: InsertPayload) {
  const values = STUDENT_COLUMNS.map((column) => {
    const value = payload[column];
    return value === undefined ? null : value;
  });
  const placeholders = STUDENT_COLUMNS.map((_, index) => `$${index + 1}`).join(", ");
  await db.query(
    `insert into student_responses (${STUDENT_COLUMNS.join(", ")})
     values (${placeholders})`,
    values,
  );
}

async function insertManager(db: Awaited<ReturnType<typeof getDb>>, payload: InsertPayload) {
  const values = MANAGER_COLUMNS.map((column) => (payload[column] === undefined ? null : payload[column]));
  const placeholders = MANAGER_COLUMNS.map((_, index) => `$${index + 1}`).join(", ");
  await db.query(
    `insert into hostel_manager_responses (${MANAGER_COLUMNS.join(", ")})
     values (${placeholders})`,
    values,
  );
}
