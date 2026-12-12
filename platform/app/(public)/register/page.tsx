import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, dashboardPath } from "@/lib/auth";
import { RegisterForm } from "@/components/RegisterForm";
import { ui } from "@/lib/ui";

export const metadata = { title: "Create an account" };
export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; ref?: string }>;
}) {
  const user = await currentUser();
  if (user) redirect(dashboardPath(user.role));
  const { role, ref } = await searchParams;
  const initialRole = role === "manager" ? "manager" : "student";

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-10 sm:px-6">
      <h1 className={ui.h1}>Create your account</h1>
      <p className={`${ui.body} mt-2`}>
        One account for bookings, reservations and support. Registering does not commit you to anything.
      </p>
      <div className={`${ui.card} mt-6`}>
        <RegisterForm initialRole={initialRole} referralCode={ref ?? ""} />
      </div>
      <p className="mt-4 text-center text-sm text-ink-600">
        Already registered?{" "}
        <Link href="/login" className="font-medium text-flame-700 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
