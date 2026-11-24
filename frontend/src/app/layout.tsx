import type { Metadata, Viewport } from "next";
import { Source_Serif_4, Inter } from "next/font/google";
import "./globals.css";
import "@/components/layout/site.css";
import Footer from "@/components/layout/Footer";

const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  weight: ["600"],
  variable: "--font-serif",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#172541",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "SettleMate — Find your people. Find your place.",
  description:
    "Location-first roommate matching and shared living in Delhi NCR and Indian growth cities.",
  icons: {
    icon: "/logo -bg.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${sourceSerif.variable} ${inter.variable}`}>
      <body>
        {children}
        <Footer />
      </body>
    </html>
  );
}
