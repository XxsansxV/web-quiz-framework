/** Locale used for number formatting: the page's `lang`, else the browser default. */
function pageLocale(): string | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }
  const lang = document.documentElement.lang;
  return lang === "" ? undefined : lang;
}

/** Formats points and scores with at most two decimals (`0.6667` → `0.67`). */
export function formatNumber(value: number): string {
  try {
    return new Intl.NumberFormat(pageLocale(), { maximumFractionDigits: 2 }).format(value);
  } catch {
    return String(Math.round(value * 100) / 100);
  }
}

/** Capitalizes the first letter of a metadata value (`beginner` → `Beginner`). */
export function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
