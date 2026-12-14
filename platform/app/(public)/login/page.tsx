import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, dashboardPath } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";
import { ui } from "@/lib/ui";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await currentUser();
  if (user) redirect(dashboardPath(user.role));
  const { next } = await searchParams;

  return (
    <div className="mx-auto w-full max-w-md px-4 py-12 sm:px-6">
      <div className={ui.card}>
        <h1 className="text-xl font-semibold text-ink-950">Sign in</h1>
        <p className={`${ui.body} mt-1`}>
          Access your reservations, bookings and notifications.
        </p>
        <div className="mt-6">
          <LoginForm next={next ?? null} />
        </div>
        <p className="mt-5 border-t border-line pt-4 text-sm text-ink-600">
          New to the platform?{" "}
          <Link href="/register" className="font-medium text-flame-700 hover:underline">
            Create an account
          </Link>
        </p>
      </div>
      <p className="mt-4 text-center text-xs text-ink-500">
        Staff:{" "}
        <Link href="/admin-login" className="underline underline-offset-2 hover:text-flame-700">
          administrator and support sign-in
        </Link>
      </p>
    </div>
  );
}
