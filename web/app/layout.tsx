import type { Metadata } from "next";
import "./globals.css";

const localeBootstrapScript = `
  (function () {
    try {
      var primaryLocale = navigator.language;
      if (!primaryLocale && navigator.languages && navigator.languages.length) {
        primaryLocale = navigator.languages[0];
      }
      if (!primaryLocale && window.Intl) {
        primaryLocale = Intl.DateTimeFormat().resolvedOptions().locale || Intl.NumberFormat().resolvedOptions().locale;
      }
      var locale = typeof primaryLocale === "string" && primaryLocale.toLowerCase().indexOf("zh") === 0 ? "zh" : "en";
      document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
      document.documentElement.dataset.promolingoLocale = locale;
    } catch (error) {
      document.documentElement.dataset.promolingoLocale = "en";
    }
  })();
`;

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
      <body>
        <script id="promolingo-locale-bootstrap" dangerouslySetInnerHTML={{ __html: localeBootstrapScript }} />
        {children}
      </body>
    </html>
  );
}
