import { currentUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { formatDateTime } from "@/lib/ui";
import { formatMoney } from "@/lib/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Printable receipt (HTML, A4 print styles). Only the student who owns the
 * booking, the hostel manager, or staff can download it. The internal revenue
 * split is never included.
 */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return new Response("Sign in to view this receipt.", { status: 401 });

  const { id } = await context.params;
  const row = await queryOne<{
    booking_ref: string;
    total_minor: string;
    accommodation_start: string;
    accommodation_end: string;
    category_name: string;
    hostel_name: string;
    hostel_area: string;
    student_name: string;
    student_id: string;
    manager_id: string;
    transaction_ref: string | null;
    paid_at: string | null;
    channel: string | null;
    confirmed_at: string | null;
  }>(
    `select b.booking_ref, b.total_minor::text, b.accommodation_start::text, b.accommodation_end::text,
            rc.name as category_name, h.name as hostel_name, h.area as hostel_area, h.manager_id,
            u.full_name as student_name, b.student_id,
            p.transaction_ref, p.paid_at, p.channel, b.confirmed_at
       from bookings b
       join hostels h on h.id = b.hostel_id
       join room_categories rc on rc.id = b.room_category_id
       join users u on u.id = b.student_id
       left join payments p on p.id = b.payment_id
      where b.id = $1`,
    [id],
  );
  if (!row) return new Response("Receipt not found.", { status: 404 });

  const allowed = user.id === row.student_id || user.id === row.manager_id || user.role === "admin" || user.role === "support";
  if (!allowed) return new Response("Receipt not found.", { status: 404 });
  if (!row.transaction_ref || !row.paid_at) return new Response("This booking has no confirmed payment.", { status: 409 });

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" />
<title>Receipt ${row.booking_ref}</title>
<style>
  body{font-family:ui-sans-serif,system-ui,sans-serif;color:#0f1b2d;margin:0;padding:40px;background:#fff;font-size:14px}
  .sheet{max-width:640px;margin:0 auto;border:1px solid #e2e6ea;padding:32px}
  h1{font-size:20px;margin:0 0 4px}
  .muted{color:#66748a;font-size:12px}
  table{width:100%;border-collapse:collapse;margin-top:20px}
  td{padding:8px 0;border-bottom:1px solid #e2e6ea;vertical-align:top}
  td:last-child{text-align:right}
  .total{font-size:18px;font-weight:600}
  @media print{body{padding:0}.sheet{border:0}}
</style></head>
<body><div class="sheet">
  <p class="muted">Hostel Ghana — payment receipt</p>
  <h1>${escapeHtml(row.hostel_name)}</h1>
  <p class="muted">${escapeHtml(row.hostel_area)} · Booking ${escapeHtml(row.booking_ref)}</p>
  <table>
    <tr><td>Student</td><td>${escapeHtml(row.student_name)}</td></tr>
    <tr><td>Room category</td><td>${escapeHtml(row.category_name)}</td></tr>
    <tr><td>Accommodation period</td><td>${escapeHtml(row.accommodation_start)} to ${escapeHtml(row.accommodation_end)}</td></tr>
    <tr><td>Transaction reference</td><td>${escapeHtml(row.transaction_ref)}</td></tr>
    <tr><td>Payment method</td><td>${escapeHtml((row.channel ?? "").replace(/_/g, " "))}</td></tr>
    <tr><td>Paid on</td><td>${escapeHtml(formatDateTime(row.paid_at))}</td></tr>
    <tr><td>Booking confirmed</td><td>${escapeHtml(row.confirmed_at ? formatDateTime(row.confirmed_at) : "—")}</td></tr>
    <tr><td class="total">Total paid</td><td class="total">${escapeHtml(formatMoney(Number(row.total_minor)))}</td></tr>
  </table>
  <p class="muted" style="margin-top:24px">This receipt covers the accommodation payment only. Keep it for your records. Questions: use the support centre in your dashboard.</p>
</div></body></html>`;

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" },
  });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}
