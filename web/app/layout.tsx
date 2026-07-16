import type { Metadata } from "next";
import "./globals.css";

const localeBootstrapScript = `
  (function () {
    try {
      var signals = [];
      if (navigator.languages && navigator.languages.length) {
        signals = signals.concat(Array.prototype.slice.call(navigator.languages));
      }
      if (navigator.language) {
        signals.push(navigator.language);
      }
      if (window.Intl) {
        signals.push(Intl.DateTimeFormat().resolvedOptions().locale);
        signals.push(Intl.NumberFormat().resolvedOptions().locale);
      }
      var locale = signals.some(function (value) {
        return typeof value === "string" && value.toLowerCase().indexOf("zh") === 0;
      }) ? "zh" : "en";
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
