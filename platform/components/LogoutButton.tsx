"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function LogoutButton({ staff = false, className }: { staff?: boolean; className?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    await fetch(`/api/auth/logout${staff ? "?staff=1" : ""}`, { method: "POST" });
    router.replace(staff ? "/admin-login" : "/");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={pending}
      className={className ?? "text-sm text-ink-600 hover:text-ink-900 disabled:opacity-60"}
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
