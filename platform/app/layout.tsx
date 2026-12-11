import type { Metadata, Viewport } from "next";
import { Motion } from "@/components/Motion";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Hostel Ghana — student accommodation around Ghanaian universities",
    template: "%s | Hostel Ghana",
  },
  description:
    "Find verified student hostels around universities in Ghana. Book a room instantly or reserve accommodation in advance while you wait for admission.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f7f8f6",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">
        <Motion />
        {children}
      </body>
    </html>
  );
}
