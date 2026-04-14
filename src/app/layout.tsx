import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorkerBoot } from "@/components/ServiceWorkerBoot";

export const metadata: Metadata = {
  title: "Voice Task Scheduler",
  description: "Speak tasks. Claude schedules them. Your phone pings you.",
  manifest: "/manifest.webmanifest",
  applicationName: "Voice Task Scheduler",
  icons: [{ rel: "icon", url: "/icons/icon-192.png" }],
  appleWebApp: { capable: true, title: "Tasks", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0b0d12",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ServiceWorkerBoot />
        <main className="min-h-dvh max-w-2xl mx-auto px-5 py-6">{children}</main>
      </body>
    </html>
  );
}
