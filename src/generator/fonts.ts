import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { FONT_ROLES, type FontRole } from "../schema";
import { withBase } from "./paths";
import type { SiteFont, SiteFontFile } from "./site-config";

/**
 * What each token falls back to after the configured family. These repeat the
 * defaults in `src/client/styles/tokens.css`, so a missing glyph (or a font
 * that fails to load) shows the same text as a site without `fonts`.
 */
const FALLBACKS: Record<FontRole, string> = {
  sans: "system-ui, -apple-system, sans-serif",
  heading: "var(--wqf-font-sans)",
  mono: "ui-monospace, SFMono-Regular, monospace",
};

const LATIN_RANGE =
  "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";
const LATIN_EXT_RANGE =
  "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF";

/**
 * The variable fonts the default and vibrant themes name in `tokens.css`
 * (`--wqf-font-brand` for headings, `--wqf-font-sans` for text), shipped from
 * the `@fontsource-variable` packages. Latin and Latin Extended only; other
 * scripts use the system fonts later in the token.
 */
const THEME_FONTS: Record<
  "heading" | "sans",
  { pkg: string; family: string; weight: string; prefix: string }
> = {
  heading: {
    pkg: "@fontsource-variable/google-sans-flex",
    family: "Google Sans Flex Variable",
    weight: "1 1000",
    prefix: "google-sans-flex",
  },
  sans: {
    pkg: "@fontsource-variable/roboto-flex",
    family: "Roboto Flex Variable",
    weight: "100 1000",
    prefix: "roboto-flex",
  },
};

export type ThemeFontRole = keyof typeof THEME_FONTS;

/** The theme fonts a site still needs: those its `fonts` config does not replace. */
export function themeFontRoles(fonts: Partial<Record<FontRole, SiteFont>>): ThemeFontRole[] {
  return (["heading", "sans"] as const).filter((role) => fonts[role] === undefined);
}

function readThemeFont(role: ThemeFontRole): SiteFont {
  const font = THEME_FONTS[role];
  const require = createRequire(import.meta.url);
  const dir = join(dirname(require.resolve(`${font.pkg}/package.json`)), "files");
  return {
    family: font.family,
    files: (
      [
        ["latin-ext", LATIN_EXT_RANGE],
        ["latin", LATIN_RANGE],
      ] as const
    ).map(([subset, unicodeRange]) => {
      const name = `${font.prefix}-${subset}-wght-normal`;
      return {
        content: readFileSync(join(dir, `${name}.woff2`)),
        name,
        format: "woff2",
        weight: font.weight,
        style: "normal",
        unicodeRange,
      };
    }),
  };
}

/** Roles whose first file is preloaded: the fonts every page shows straight away. */
const PRELOADED_ROLES: ReadonlySet<FontRole> = new Set(["sans", "heading"]);

export interface FontAssets {
  /** Remote font stylesheets (`fonts.*.stylesheet`), linked before {@link stylesheet}. */
  remoteStylesheets: string[];
  /** URL of the generated `@font-face` stylesheet, if any font is configured. */
  stylesheet?: string;
  /** Font file URLs for `<link rel="preload" as="font">`. */
  preloads: string[];
}

function fontFace(family: string, file: SiteFontFile, url: string): string {
  const lines = [
    `  font-family: "${family}";`,
    `  src: url("${url}") format("${file.format}");`,
    ...(file.weight === undefined ? [] : [`  font-weight: ${file.weight};`]),
    `  font-style: ${file.style};`,
    "  font-display: swap;",
    ...(file.unicodeRange === undefined ? [] : [`  unicode-range: ${file.unicodeRange};`]),
  ];
  return `@font-face {\n${lines.join("\n")}\n}`;
}

/**
 * Copies the configured font files to `assets/fonts/` with a content hash in
 * their names and writes one stylesheet with their `@font-face` rules and the
 * `--wqf-font-*` tokens. The tokens go in `wqf-overrides`, and the stylesheet
 * is linked before `customCss`, so custom CSS can still change them.
 */
export function emitFonts(
  outDir: string,
  basePath: string,
  fonts: Partial<Record<FontRole, SiteFont>>,
  themeFonts: readonly ThemeFontRole[] = [],
): FontAssets {
  const faces: string[] = [];
  const writeFont = (file: SiteFontFile): string => {
    const hash = createHash("sha256").update(file.content).digest("hex").slice(0, 8);
    const fileName = `${file.name.replace(/[^\w.-]+/g, "-")}-${hash}.${file.format}`;
    mkdirSync(join(outDir, "assets", "fonts"), { recursive: true });
    writeFileSync(join(outDir, "assets", "fonts", fileName), file.content);
    return fileName;
  };
  // Only the @font-face rules: the theme's own tokens already name these families.
  for (const role of themeFonts) {
    const font = readThemeFont(role);
    for (const file of font.files) {
      faces.push(fontFace(font.family, file, `fonts/${writeFont(file)}`));
    }
  }
  const tokens: string[] = [];
  const preloads: string[] = [];
  const remoteStylesheets: string[] = [];
  for (const role of FONT_ROLES) {
    const font = fonts[role];
    if (font === undefined) {
      continue;
    }
    if (font.stylesheet !== undefined && !remoteStylesheets.includes(font.stylesheet)) {
      remoteStylesheets.push(font.stylesheet);
    }
    tokens.push(`    --wqf-font-${role}: "${font.family}", ${FALLBACKS[role]};`);
    font.files.forEach((file, index) => {
      const fileName = writeFont(file);
      // The stylesheet sits in assets/, so the relative URL works under any base path.
      faces.push(fontFace(font.family, file, `fonts/${fileName}`));
      if (index === 0 && PRELOADED_ROLES.has(role) && file.unicodeRange === undefined) {
        const href = withBase(basePath, `assets/fonts/${fileName}`);
        if (!preloads.includes(href)) {
          preloads.push(href);
        }
      }
    });
  }
  if (faces.length === 0 && tokens.length === 0) {
    return { remoteStylesheets, preloads: [] };
  }

  const tokenRules =
    tokens.length === 0 ? "" : `@layer wqf-overrides {\n  :root {\n${tokens.join("\n")}\n  }\n}\n`;
  const css = `${faces.join("\n\n")}${faces.length > 0 && tokenRules !== "" ? "\n\n" : faces.length > 0 ? "\n" : ""}${tokenRules}`;
  const hash = createHash("sha256").update(css).digest("hex").slice(0, 8);
  const fileName = `wqf-fonts-${hash}.css`;
  writeFileSync(join(outDir, "assets", fileName), css);
  return { remoteStylesheets, stylesheet: withBase(basePath, `assets/${fileName}`), preloads };
}
