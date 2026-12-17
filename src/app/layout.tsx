import type { Metadata, Viewport } from "next";
import "@fontsource/graduate/latin-400.css";
import "@fontsource-variable/archivo/wght.css";
import "./globals.css";

const host = process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
const description = "One field goal a day. Make it and tomorrow's is a yard longer. Miss and you're back to 20.";

export const metadata: Metadata = {
  metadataBase: new URL(host),
  title: "One Kick, the daily field goal",
  description,
  openGraph: { title: "One Kick", description, type: "website", siteName: "One Kick" },
  twitter: { card: "summary_large_image", title: "One Kick", description },
  appleWebApp: { title: "One Kick", capable: true, statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = { themeColor: "#141c56", viewportFit: "cover", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
