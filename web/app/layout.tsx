import type { Metadata } from "next";
import { Fraunces, Manrope } from "next/font/google";

import { PRODUCT_NAME } from "@/lib/brand";
import "./globals.css";

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
});

const body = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
});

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
      <body className={`${display.variable} ${body.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}
