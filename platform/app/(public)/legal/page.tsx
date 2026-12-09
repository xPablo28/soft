import Link from "next/link";
import { LEGAL_DOCS } from "@/lib/legal";
import { PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Policies" };

export default function LegalIndex() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <PageHeader
        eyebrow="Policies"
        title="Terms and policies"
        description="The documents governing use of the platform. They are drafts pending legal review for compliance in Ghana."
      />
      <ul className="mt-6 divide-y divide-line border border-line bg-surface">
        {LEGAL_DOCS.map((doc) => (
          <li key={doc.slug}>
            <Link href={`/legal/${doc.slug}`} className="block p-4 hover:bg-paper">
              <p className="text-sm font-semibold text-ink-950">{doc.title}</p>
              <p className="mt-0.5 text-sm text-ink-600">{doc.summary}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
