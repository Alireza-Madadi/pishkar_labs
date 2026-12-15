export const supportedLocales = ["en"] as const;
export type Locale = (typeof supportedLocales)[number];

export function matchLocale<T extends string>(preferences: readonly string[], supported: readonly T[]): T | undefined {
  for (const preference of preferences) {
    const normalized = preference.trim().toLowerCase();
    if (!normalized) continue;
    const base = normalized.split(/[-_]/)[0];
    const exact = supported.find(locale => locale.toLowerCase() === normalized);
    if (exact) return exact;
    const fallback = supported.find(locale => locale.toLowerCase() === base);
    if (fallback) return fallback;
  }
  return;
}

export function detectLocale(preferences?: readonly string[]): Locale {
  const list = preferences ?? (typeof navigator === "undefined"
    ? []
    : navigator.languages?.length ? navigator.languages : [navigator.language].filter(Boolean));
  return matchLocale(list, supportedLocales) ?? supportedLocales[0];
}

export function applyLocale(chosen: Locale = detectLocale()) {
  if (typeof document !== "undefined") {
    document.documentElement.lang = chosen;
    document.documentElement.dir = "ltr";
  }
  return chosen;
}

export const locale = applyLocale();
