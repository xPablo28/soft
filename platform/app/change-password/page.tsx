import { redirect } from "next/navigation";
import { currentUser, dashboardPath, pendingPasswordChangeUser } from "@/lib/auth";
import { getBrand } from "@/lib/settings";
import { BrandMark } from "@/components/Brand";
import { LogoutButton } from "@/components/LogoutButton";
import { PasswordChangeForm } from "@/components/PasswordChangeForm";
import { ui } from "@/lib/ui";

export const metadata = {
  title: "Choose a new password",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const [user, signedInUser, brand] = await Promise.all([
    pendingPasswordChangeUser(),
    currentUser(),
    getBrand(),
  ]);

  if (!user) {
    if (signedInUser) redirect(dashboardPath(signedInUser.role));
    redirect("/admin/login");
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-ink-950 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-5 flex items-center gap-3">
          <BrandMark short={brand.short} size={38} />
          <div className="leading-tight">
            <p className="text-sm font-semibold text-white">{brand.name}</p>
            <p className="text-[11px] text-white/60">Secure account setup</p>
          </div>
        </div>
        <section className="border border-ink-800 bg-surface p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-flame-800">
            One-time setup
          </p>
          <h1 className="mt-2 text-xl font-semibold text-ink-950">Choose a new password</h1>
          <p className={`${ui.body} mt-2`}>
            {user.full_name}, your temporary password worked. Set a private password to unlock your {user.role === "manager" ? "manager" : "administrator"} account.
          </p>
          <p className="mt-3 break-all text-sm text-ink-500">{user.email}</p>
          <div className="mt-6">
            <PasswordChangeForm />
          </div>
        </section>
        <div className="mt-4 flex justify-end text-xs text-white/70">
          <LogoutButton className="hover:text-white disabled:opacity-60" />
        </div>
      </div>
    </main>
  );
}
