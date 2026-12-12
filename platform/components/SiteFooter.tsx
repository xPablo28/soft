import Link from "next/link";
import { getBrand } from "@/lib/settings";
import { SUPPORT_LINE } from "@/lib/chat";

const LEGAL = [
  { href: "/legal/terms", label: "Terms and Conditions" },
  { href: "/legal/privacy", label: "Privacy Policy" },
  { href: "/legal/reservation-policy", label: "Reservation Policy" },
  { href: "/legal/refunds", label: "Cancellation and Refunds" },
  { href: "/legal/hostel-manager-agreement", label: "Hostel Manager Agreement" },
  { href: "/legal/ambassador-agreement", label: "Ambassador Agreement" },
];

export async function SiteFooter() {
  const brand = await getBrand();
  return (
    <footer className="mt-16 border-t border-line bg-surface">
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-sm font-semibold text-ink-950">{brand.name}</p>
            <p className="mt-2 text-xs leading-relaxed text-ink-500">
              Student accommodation around universities in Ghana. Hostels are listed by their managers and
              verified by the platform before they appear in search.
            </p>
            <p className="mt-3 text-xs text-ink-500">{brand.support_email}</p>
            <p className="mt-1 text-xs text-ink-600">
              Support line{" "}
              <a href={`tel:${SUPPORT_LINE.phone}`} className="font-semibold text-ink-900 hover:text-teal-700">
                {SUPPORT_LINE.phone.replace(/(\d{3})(\d{3})(\d{4})/, "$1 $2 $3")}
              </a>
              <span className="mt-0.5 block text-[11px] text-ink-500">{SUPPORT_LINE.hours}</span>
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Students</p>
            <ul className="mt-3 space-y-2 text-sm text-ink-700">
              <li><Link href="/hostels" className="hover:text-teal-700">Find a hostel</Link></li>
              <li><Link href="/reserve" className="hover:text-teal-700">Reserving before admission</Link></li>
              <li><Link href="/register?role=student" className="hover:text-teal-700">Create an account</Link></li>
              <li><Link href="/support" className="hover:text-teal-700">Support centre</Link></li>
              <li>
                <a href={`tel:${SUPPORT_LINE.phone}`} className="hover:text-teal-700">
                  Call the support line
                </a>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Hostels and ambassadors</p>
            <ul className="mt-3 space-y-2 text-sm text-ink-700">
              <li><Link href="/register?role=manager" className="hover:text-teal-700">List your hostel</Link></li>
              <li><Link href="/manager" className="hover:text-teal-700">Manager dashboard</Link></li>
              <li><Link href="/ambassador" className="hover:text-teal-700">Campus ambassadors</Link></li>
              <li><Link href="/admin-login" className="hover:text-teal-700">Administrator sign-in</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Policies</p>
            <ul className="mt-3 space-y-2 text-xs text-ink-600">
              {LEGAL.slice(0, 4).map((item) => (
                <li key={item.href}><Link href={item.href} className="hover:text-teal-700">{item.label}</Link></li>
              ))}
              <li><Link href="/legal" className="hover:text-teal-700">All policies</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-8 border-t border-line pt-5 text-xs leading-relaxed text-ink-500">
          <p>
            Payments are processed by Paystack. Accommodation money is held and settled to hostel managers
            separately from platform revenue.
          </p>
          <p className="mt-1.5">
            © {new Date().getFullYear()} {brand.name}. Legal documents are drafts and must be reviewed for
            Ghanaian legal and regulatory compliance before launch.
          </p>
        </div>
      </div>
    </footer>
  );
}
