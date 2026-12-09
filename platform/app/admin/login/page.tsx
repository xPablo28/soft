import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, isStaff } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";
import { BrandMark } from "@/components/Brand";
import { getBrand } from "@/lib/settings";
import { ui } from "@/lib/ui";

export const metadata = { title: "Administrator sign-in", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await currentUser();
  if (user && isStaff(user)) redirect("/admin");
  const { next } = await searchParams;
  const brand = await getBrand();

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-ink-950 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-5 flex items-center gap-2.5">
          <BrandMark short={brand.short} size={34} />
          <div className="leading-tight">
            <p className="text-sm font-semibold text-white">{brand.name}</p>
            <p className="text-[11px] text-white/60">Operations console</p>
          </div>
        </div>
        <div className="border border-ink-800 bg-surface p-6">
          <h1 className="text-xl font-semibold text-ink-950">Staff sign-in</h1>
          <p className={`${ui.body} mt-1`}>
            Administrators and support staff only. All actions in the console are recorded in the audit log.
          </p>
          <div className="mt-6">
            <LoginForm staff next={next ?? null} />
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between text-xs text-white/60">
          <Link href="/" className="hover:text-white">
            Back to the public site
          </Link>
          <span>Students and managers sign in from the main site.</span>
        </div>
      </div>
    </div>
  );
}
