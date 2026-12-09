import { AmbassadorShell } from "@/components/AmbassadorShell";

export const metadata = { title: "Ambassador programme" };

export default function AmbassadorLayout({ children }: { children: React.ReactNode }) {
  return <AmbassadorShell>{children}</AmbassadorShell>;
}
