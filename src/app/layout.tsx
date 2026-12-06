import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HPIO IT Inspection | Form Inspeksi Lapangan",
  description: "Aplikasi mobile inspeksi rutin IT Datacenter dan Stasiun HPIO dengan sistem anti-cheat QR code.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#0866FF",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className="h-full">
      <body className="min-h-full flex flex-col font-sans bg-[#F0F2F5] text-[#1C1E21] antialiased">
        {children}
      </body>
    </html>
  );
}
