import { ManagerShell } from "@/components/ManagerShell";

export const dynamic = "force-dynamic";

export default function ManagerLayout({ children }: { children: React.ReactNode }) {
  return <ManagerShell>{children}</ManagerShell>;
}
