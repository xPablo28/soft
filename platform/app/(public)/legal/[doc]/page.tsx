import { notFound } from "next/navigation";
import { legalDoc, LEGAL_DOCS } from "@/lib/legal";
import { Breadcrumbs, PageHeader } from "@/components/ui";
import { ui } from "@/lib/ui";

// The public layout reads the brand and the signed-in user, so these pages are
// rendered per request. Prerendering them at build time would need a database
// at build, which serverless deployments do not have.
export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return LEGAL_DOCS.map((doc) => ({ doc: doc.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  const legal = legalDoc(doc);
  return { title: legal?.title ?? "Policy" };
}

export default async function LegalPage({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  const legal = legalDoc(doc);
  if (!legal) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ href: "/", label: "Home" }, { href: "/legal", label: "Policies" }, { label: legal.title }]} />
      <div className="mt-4">
        <PageHeader eyebrow="Policy" title={legal.title} description={legal.summary} />
      </div>
      <div className="mt-4 border border-amber-bg bg-amber-bg px-4 py-3 text-xs leading-relaxed text-amber-ink">
        This is a draft prepared for the platform build. It is not legal advice and must be reviewed for Ghanaian
        legal and regulatory compliance, including the Data Protection Act, 2012 (Act 843), before launch.
      </div>
      <div className="mt-6 space-y-6">
        {legal.sections.map((section) => (
          <section key={section.heading}>
            <h2 className={ui.h2}>{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph.slice(0, 40)} className={`${ui.body} mt-2`}>
                {paragraph}
              </p>
            ))}
            {section.bullets && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink-600">
                {section.bullets.map((bullet) => (
                  <li key={bullet.slice(0, 40)}>{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
