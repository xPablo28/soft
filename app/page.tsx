import Link from "next/link";
import { ResearchFooter, ResearchHeader } from "@/components/ResearchHeader";
import { isMisconfigured } from "@/lib/db";

export const metadata = { title: "Student Hostel Reservation Study" };
export const dynamic = "force-dynamic";

const purposes = [
  "Test whether students would discover and reserve hostels online before travelling to campus.",
  "Understand the accommodation problems students face before the academic year begins.",
  "Measure how hostel managers respond to advance reservations and reservation fees.",
  "Validate reservation pricing and the conditions under which students would pay.",
];

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <ResearchHeader current="home" />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8 sm:py-12">
        <p className="text-xs font-semibold uppercase tracking-wider text-forest-700">Market research</p>
        <h1 className="mt-2 text-2xl font-semibold leading-tight text-ink-950 sm:text-3xl">
          Student Hostel Reservation Study
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-600 sm:text-base">
          We are researching a proposed service that lets students find and reserve hostel accommodation in Accra
          before travelling to campus. The study is being conducted at Accra Technical University and the University
          of Ghana City Campus.
        </p>

        <section aria-labelledby="purpose" className="mt-8 border border-line bg-surface p-5 sm:p-6">
          <h2 id="purpose" className="text-sm font-semibold text-ink-950">
            Purpose of the research
          </h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-ink-600">
            {purposes.map((item) => (
              <li key={item} className="flex gap-2.5">
                <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-forest-600" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        {isMisconfigured() && (
          <div className="mt-8 border border-line bg-amber-bg px-4 py-3 text-sm leading-relaxed text-amber-ink">
            <p className="font-semibold">Setup required</p>
            <p className="mt-1">
              The research database has not been connected yet, so surveys cannot accept responses. See the{" "}
              <Link href="/setup" className="underline underline-offset-2">
                setup instructions for the research team
              </Link>
              .
            </p>
          </div>
        )}

        <h2 className="mt-8 text-sm font-semibold text-ink-950">Choose how you want to participate</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Link
            href="/survey/student"
            className="group flex flex-col justify-between border border-line bg-surface p-5 transition-colors hover:border-forest-600"
          >
            <span>
              <span className="block text-base font-semibold text-ink-950">Participate as a Student</span>
              <span className="mt-1.5 block text-sm leading-relaxed text-ink-600">
                25 questions on accommodation, trust and reservation pricing. About 8&ndash;10 minutes.
              </span>
            </span>
            <span className="mt-4 text-sm font-medium text-forest-700 group-hover:underline">Start student survey</span>
          </Link>
          <Link
            href="/survey/manager"
            className="group flex flex-col justify-between border border-line bg-surface p-5 transition-colors hover:border-forest-600"
          >
            <span>
              <span className="block text-base font-semibold text-ink-950">Participate as a Hostel Manager</span>
              <span className="mt-1.5 block text-sm leading-relaxed text-ink-600">
                25 questions on hostel operations, reservations and the GH₵140 trial offer. About 7&ndash;9 minutes.
              </span>
            </span>
            <span className="mt-4 text-sm font-medium text-forest-700 group-hover:underline">Start manager survey</span>
          </Link>
        </div>

        <section aria-labelledby="privacy" className="mt-8 border border-line bg-surface p-5 sm:p-6">
          <h2 id="privacy" className="text-sm font-semibold text-ink-950">
            Privacy and participation
          </h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-ink-600">
            <li>You do not need to provide your name, phone number or email address.</li>
            <li>Answers are stored without any identifying information and are accessible only to the research team.</li>
            <li>Participation is voluntary. You can withdraw at any point before you submit.</li>
            <li>
              The information is used for market research only, in line with the Ghana Data Protection Act, 2012 (Act
              843).
            </li>
          </ul>
        </section>

        <p className="mt-8 text-sm text-ink-500">
          Research team contact: <span className="font-medium text-ink-700">hostel.research@proton.me</span>
        </p>
      </main>
      <ResearchFooter />
    </div>
  );
}
