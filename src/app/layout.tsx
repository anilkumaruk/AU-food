import type { Metadata, Viewport } from "next";
import { Anton, Plus_Jakarta_Sans } from "next/font/google";
import { MotionProvider } from "@/components/motion";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });
// Tall condensed type for the big dish names on the colour cards.
const anton = Anton({ subsets: ["latin"], weight: "400", variable: "--font-anton", display: "swap" });

export const metadata: Metadata = {
  title: "AU Food",
  description: "Skip the canteen queue at Alliance University. Order ahead, track live and pick up with a QR code.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b1f4b" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${anton.variable}`}>
      <body className="min-h-dvh font-sans antialiased"><MotionProvider>{children}</MotionProvider></body>
    </html>
  );
}
