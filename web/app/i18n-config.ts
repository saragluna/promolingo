export const defaultLocale = "en";

export const supportedLocales = [
  "en",
  "zh-CN",
  "ja",
  "ko",
  "es",
  "fr",
  "de",
  "it",
  "pt",
  "ar"
] as const;

export type Locale = (typeof supportedLocales)[number];

const localeByLowercaseTag = new Map(supportedLocales.map((locale) => [locale.toLowerCase(), locale]));

export function resolveLocale(locale: string | undefined): Locale {
  if (!locale) {
    return defaultLocale;
  }

  const normalizedLocale = locale.toLowerCase();
  const exactLocale = localeByLowercaseTag.get(normalizedLocale);

  if (exactLocale) {
    return exactLocale;
  }

  const languageCode = normalizedLocale.split("-")[0];
  const languageLocale = supportedLocales.find((supportedLocale) => supportedLocale.toLowerCase().split("-")[0] === languageCode);

  return languageLocale ?? defaultLocale;
}

export function isSupportedLocale(locale: string | undefined): locale is Locale {
  return supportedLocales.includes(locale as Locale);
}

export function getHtmlLang(locale: Locale) {
  return locale;
}

export function getTextDirection(locale: Locale) {
  return locale === "ar" ? "rtl" : "ltr";
}

export function getLocaleLanguageCode(locale: Locale) {
  return locale.toLowerCase().split("-")[0];
}
