import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk, Red_Hat_Mono } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-space-grotesk", display: "swap" });
const redHatMono = Red_Hat_Mono({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-red-hat-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "Poolnote", template: "%s — Poolnote" },
  description: "Track group outing funds — shared pot, contributions, and fair settlements.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${spaceGrotesk.variable} ${redHatMono.variable}`}>
      <body className="bg-canvas text-on-surface font-body antialiased">
        {children}
        <Toaster position="bottom-center" richColors={false} toastOptions={{ style: { fontFamily: "var(--font-inter), sans-serif" } }} />
      </body>
    </html>
  );
}
