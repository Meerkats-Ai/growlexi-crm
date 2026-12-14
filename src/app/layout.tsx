import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import "./globals.css";

// GrowLexi brand type (growlexi.com): Poppins for everything — 400 body,
// 500 labels, 600 headings and KPI numbers.
const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "GrowLexi CRM",
  description: "Clients, campaigns and pipeline for the GrowLexi team — powered by Meerkats.ai",
  appleWebApp: { capable: true, title: "GrowLexi CRM", statusBarStyle: "default" },
  // favicon.ico, icon.png and apple-icon.png in this folder are picked up by Next (file conventions)
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      className={`${poppins.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
