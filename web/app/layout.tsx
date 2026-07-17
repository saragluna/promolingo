import type { Metadata } from "next";
import { defaultLocale, getHtmlLang, getTextDirection, supportedLocales } from "./i18n-config";
import "./globals.css";

const localeBootstrapScript = `
  (function () {
    try {
      var supportedLocales = ${JSON.stringify(supportedLocales)};
      var defaultLocale = ${JSON.stringify(defaultLocale)};
      var primaryLocale = navigator.language;
      if (!primaryLocale && navigator.languages && navigator.languages.length) {
        primaryLocale = navigator.languages[0];
      }
      if (!primaryLocale && window.Intl) {
        primaryLocale = Intl.DateTimeFormat().resolvedOptions().locale || Intl.NumberFormat().resolvedOptions().locale;
      }
      var normalizedLocale = typeof primaryLocale === "string" ? primaryLocale.toLowerCase() : "";
      var locale = supportedLocales.find(function (supportedLocale) {
        return supportedLocale.toLowerCase() === normalizedLocale;
      });
      if (!locale) {
        var languageCode = normalizedLocale.split("-")[0];
        locale = supportedLocales.find(function (supportedLocale) {
          return supportedLocale.toLowerCase().split("-")[0] === languageCode;
        });
      }
      locale = locale || defaultLocale;
      document.documentElement.lang = locale;
      document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
      document.documentElement.dataset.promolingoLocale = locale;
    } catch (error) {
      document.documentElement.lang = ${JSON.stringify(getHtmlLang(defaultLocale))};
      document.documentElement.dir = ${JSON.stringify(getTextDirection(defaultLocale))};
      document.documentElement.dataset.promolingoLocale = ${JSON.stringify(defaultLocale)};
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
    <html lang={getHtmlLang(defaultLocale)} dir={getTextDirection(defaultLocale)} suppressHydrationWarning>
      <body>
        <script id="promolingo-locale-bootstrap" dangerouslySetInnerHTML={{ __html: localeBootstrapScript }} />
        {children}
      </body>
    </html>
  );
}
