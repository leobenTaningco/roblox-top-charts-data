import type { Metadata } from "next";
import { Archivo, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";

const sans = Archivo({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

// Numerals and stamps only: the mono register is the analytical voice of the
// dashboard — counts, deltas, timestamps. Prose stays in Archivo.
const mono = IBM_Plex_Mono({
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Roblox Analytics — the numbers behind the charts",
    template: "%s · Roblox Analytics",
  },
  description:
    "Historical Roblox chart data: player counts, votes, and movement across Top Trending, Up and Coming, Top Playing Now, and Top Earning — tracked every 2 hours.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-screen">
        <SiteHeader />
        <main>{children}</main>
        <footer className="border-t-hairline border-rule py-6 text-center text-data text-ink-faint">
          Data scraped from Roblox charts every 2 hours · public archive · not affiliated with
          Roblox Corporation
        </footer>
      </body>
    </html>
  );
}
