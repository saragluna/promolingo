import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PromoLingo",
  description: "Menu translation and restaurant poster generation workspace"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
