import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { languageDirection } from "../schema/constants";
import { FRAMEWORK_ROOT } from "./client-assets";

/** Folder of bundled UI translations, one `<language>.json` per language. */
export const LOCALES_DIR = join(FRAMEWORK_ROOT, "locales");

/** Text direction for a BCP-47 tag: `rtl` for Arabic, Hebrew, Persian, etc. */
export function localeDirection(locale: string): "ltr" | "rtl" {
  return languageDirection(locale);
}

/**
 * Bundled messages for a locale: the exact tag first (`pt-br.json`), then its
 * language (`pt.json`). English, or a language with no bundled file, returns
 * `{}` and the UI keeps its built-in English strings.
 */
export function bundledMessages(locale: string, dir = LOCALES_DIR): Record<string, string> {
  const tag = locale.toLowerCase().replace(/_/g, "-");
  const candidates = [tag, tag.split("-")[0] ?? tag];
  for (const name of candidates) {
    if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(name)) {
      continue;
    }
    const file = join(dir, `${name}.json`);
    if (existsSync(file)) {
      const parsed = JSON.parse(readFileSync(file, "utf8")) as unknown;
      if (parsed !== null && typeof parsed === "object") {
        return Object.fromEntries(
          Object.entries(parsed).filter(
            (entry): entry is [string, string] => typeof entry[1] === "string",
          ),
        );
      }
    }
  }
  return {};
}

/** Site messages: the bundled translation for `locale`, with `overrides` on top. */
export function resolveMessages(
  locale: string,
  overrides: Record<string, string>,
): Record<string, string> {
  return { ...bundledMessages(locale), ...overrides };
}
