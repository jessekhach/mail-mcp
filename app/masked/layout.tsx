import type { Metadata, Viewport } from "next";

export const metadata: Metadata = { title: "Masked email", icons: { icon: "/favicon.ico", apple: "/icon.png" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
