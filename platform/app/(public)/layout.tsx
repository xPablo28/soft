import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SupportChat } from "@/components/SupportChat";
import { SUPPORT_LINE } from "@/lib/chat";
import { currentUser, pendingPasswordChangeUser } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [user, pendingPasswordChange] = await Promise.all([currentUser(), pendingPasswordChangeUser()]);
  if (pendingPasswordChange) redirect("/change-password");
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
      <SupportChat
        signedInName={user?.role === "student" || user?.role === "manager" ? user.full_name : null}
        line={{ phone: SUPPORT_LINE.phone, hours: SUPPORT_LINE.hours, whatsapp: SUPPORT_LINE.whatsapp }}
      />
    </div>
  );
}
