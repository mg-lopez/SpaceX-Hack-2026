import type { Metadata } from "next";

import { PRODUCT_NAME } from "@/lib/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: `${PRODUCT_NAME} — Direct seller negotiation`,
  description:
    "English buyer meets Spanish manufacturer. An AI facilitator sees the quote, catches mismatches, and drafts clear terms.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
