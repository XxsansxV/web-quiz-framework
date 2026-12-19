import { z } from "zod";
import { isLanguageTag, LANGUAGE_TAG_PATTERN } from "./constants";
import { CatalogFiltersSchema } from "./filters";

/**
 * A URL path for `basePath`: optional slashes around segments of letters,
 * digits, `-`, `_`, `.`, and `~`. No full URLs, `.` or `..` segments, empty
 * segments (`//`), spaces, `?`, or `#`.
 */
export const BASE_PATH_PATTERN =
  /^\/?(?:(?!\.{1,2}(?:\/|$))[A-Za-z0-9._~-]+\/)*(?:(?!\.{1,2}$)[A-Za-z0-9._~-]+)?$/;

export const BASE_PATH_MESSAGE =
  'basePath must be a URL path such as "/" or "/my-repo/": letters, digits, "-", "_", ".", and "~" between slashes, without a domain, "..", "?", or "#"';

const LOCALE_MESSAGE = 'locale must be a language tag such as "en", "ar", or "pt-BR"';

/** Built-in theme presets (see docs/DESIGN.md §3.3). */
export const THEME_NAMES = ["default", "minimal", "vibrant", "classic"] as const;
export type ThemeName = (typeof THEME_NAMES)[number];

/** What counts toward the catalog progress bar: quizzes finished at least once, or passed. */
export const CATALOG_PROGRESS_MODES = ["completed", "passed"] as const;
export type CatalogProgressMode = (typeof CATALOG_PROGRESS_MODES)[number];

/** 6-digit hex color used as a Material Design 3 seed (`#RRGGBB`). */
export const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

/** Color-scheme preference; `"auto"` follows the OS setting. */
export const COLOR_SCHEMES = ["auto", "light", "dark"] as const;
export type ColorScheme = (typeof COLOR_SCHEMES)[number];

/** Footer links may be http(s), mailto, or relative URLs (no `javascript:` etc.). */
const SAFE_LINK = /^(?:https?:|mailto:|(?![a-zA-Z][a-zA-Z0-9+.-]*:))/;

/** An http(s) origin with nothing after it: `https://images.example.com`. */
const OriginSchema = z.string().refine(
  (value) => {
    try {
      const url = new URL(value);
      return (
        (url.protocol === "https:" || url.protocol === "http:") &&
        value.replace(/\/$/, "") === url.origin
      );
    } catch {
      return false;
    }
  },
  { message: 'An origin looks like "https://images.example.com" (scheme and host, no path)' },
);

/** One stylesheet path or an ordered list of them. */
export const StylesheetPathsSchema = z.union([
  z.string().min(1),
  z.array(z.string().min(1)).min(1),
]);

/** Which font token a `fonts` entry sets: `--wqf-font-sans`, `-heading`, or `-mono`. */
export const FONT_ROLES = ["sans", "heading", "mono"] as const;
export type FontRole = (typeof FONT_ROLES)[number];

/** Family names are written into CSS, so only plain names are accepted. */
const FONT_FAMILY = /^[\p{L}\p{N}][\p{L}\p{N} _.-]*$/u;
/** A weight or a variable-font range: `400`, `"700"`, `"100 900"`. */
const FONT_WEIGHT = /^\d{1,4}(?: \d{1,4})?$/;
const UNICODE_RANGE_PART = "U\\+[0-9A-F?]{1,6}(?:-[0-9A-F]{1,6})?";
const UNICODE_RANGE = new RegExp(`^${UNICODE_RANGE_PART}(?:\\s*,\\s*${UNICODE_RANGE_PART})*$`, "i");

/** One self-hosted font file (`.woff2` or `.woff`), path relative to the config. */
export const FontFileSchema = z
  .object({
    path: z.string().min(1),
    weight: z
      .union([
        z.number().int().min(1).max(1000),
        z
          .string()
          .regex(
            FONT_WEIGHT,
            'Font weight must be a number such as 400 or a range such as "100 900"',
          ),
      ])
      .optional(),
    style: z.enum(["normal", "italic"]).default("normal"),
    /** CSS `unicode-range`, e.g. `"U+0600-06FF, U+0750-077F"`. */
    unicodeRange: z
      .string()
      .regex(UNICODE_RANGE, 'unicodeRange must be a CSS unicode-range such as "U+0000-00FF"')
      .optional(),
  })
  .strict();

/** A font family for one role, with its files (none: a font installed on the device). */
export const FontSchema = z
  .object({
    family: z
      .string()
      .max(100)
      .regex(FONT_FAMILY, "Font family must be a plain name (letters, digits, spaces, _ . -)"),
    files: z.array(FontFileSchema).default([]),
    /**
     * A remote stylesheet with the `@font-face` rules (Google Fonts and
     * similar). Its origin must be allowed by `externalResources`.
     */
    stylesheet: z
      .string()
      .regex(/^https:\/\//, "A font stylesheet must be an https:// URL")
      .pipe(z.url())
      .optional(),
  })
  .strict();

export type FontFileConfig = z.infer<typeof FontFileSchema>;
export type FontConfig = z.infer<typeof FontSchema>;

/**
 * `quiz.config.json` at the site root. Every field has a default except
 * `customCss`, so an empty object is a valid configuration.
 */
export const SiteConfigSchema = z.object({
  /** Optional JSON Schema reference for editor autocomplete (`schemas/config.schema.json`). */
  $schema: z.string().min(1).optional(),
  title: z.string().min(1).default("Web Quiz Framework"),
  description: z.string().default(""),
  quizzesDir: z.string().min(1).default("./quizzes"),
  outDir: z.string().min(1).default("./dist"),
  /** URL path the site is served under, e.g. `/my-repo/` (see BASE_PATH_PATTERN). */
  basePath: z.string().regex(BASE_PATH_PATTERN, BASE_PATH_MESSAGE).default("/"),
  theme: z.enum(THEME_NAMES).default("default"),
  /** Optional 6-digit hex seed color (`#RRGGBB`) for generating Material Design 3 tokens. */
  themeSeed: z
    .string()
    .regex(HEX_COLOR_PATTERN, "themeSeed must be a 6-digit hex color like #6750A4")
    .optional(),
  colorScheme: z.enum(COLOR_SCHEMES).default("auto"),
  customCss: StylesheetPathsSchema.optional(),
  favicon: z.string().min(1).optional(),
  logo: z.string().min(1).optional(),
  /**
   * The site's public origin, e.g. `https://example.com`. With it the build
   * writes absolute canonical and Open Graph URLs, `hreflang` links,
   * structured data, and `sitemap.xml` (the path comes from `basePath`).
   */
  siteUrl: OriginSchema.optional(),
  /** Image (PNG, JPG, WebP) shown in link previews; needs `siteUrl` to take effect. */
  socialImage: z.string().min(1).optional(),
  /**
   * The same site in other languages, for `hreflang` links and the sitemap.
   * `href` is a relative URL path resolved from this site's base path
   * (`"../fr/"`); the other site must use the same quiz slugs.
   */
  alternates: z
    .array(
      z
        .object({
          locale: z
            .string()
            .regex(LANGUAGE_TAG_PATTERN, { message: LOCALE_MESSAGE, abort: true })
            .refine(isLanguageTag, LOCALE_MESSAGE),
          href: z
            .string()
            .min(1)
            .regex(/^(?![a-zA-Z][a-zA-Z0-9+.-]*:|\/\/|[?#])[^?#\s]*$/, {
              message: 'alternates href must be a relative URL path such as "../fr/"',
            }),
        })
        .strict(),
    )
    .default([]),
  /** Custom footer sentence; defaults to the framework attribution. */
  footerText: z.string().min(1).optional(),
  /** Link the default attribution to the framework repository. */
  footerLink: z.boolean().default(true),
  footerLinks: z
    .array(
      z
        .object({
          label: z.string().min(1),
          href: z
            .string()
            .min(1)
            .regex(SAFE_LINK, "Footer link href must be an http(s), mailto, or relative URL"),
          icon: z.enum(["github", "npm", "link"]).optional(),
        })
        .strict(),
    )
    .default([]),
  /** Trusted owner-provided HTML/JS injected before `</body>` (analytics hook). */
  analyticsSnippet: z.string().min(1).optional(),
  /**
   * BCP 47 language tag used for `<html lang>`, the text direction, the UI
   * language, and number and date formatting, e.g. `en`, `ar`, or `pt-BR`.
   */
  locale: z
    .string()
    .regex(LANGUAGE_TAG_PATTERN, { message: LOCALE_MESSAGE, abort: true })
    .refine(isLanguageTag, LOCALE_MESSAGE)
    .default("en"),
  /** Overrides for framework UI strings (see docs/GUIDE.md). */
  messages: z.record(z.string(), z.string()).default({}),
  /** Embed each quiz's source file in the catalog for an interactive source viewer. */
  includeSources: z.boolean().default(false),
  /**
   * Progress bar under the catalog title counting the learner's quizzes:
   * `"completed"` (finished at least once, the default), `"passed"` (best
   * score passed), or `false` for none.
   */
  catalogProgress: z.union([z.enum(CATALOG_PROGRESS_MODES), z.literal(false)]).default("completed"),
  /**
   * Extra catalog filters beside category, difficulty, and tag, e.g.
   * `[{ "key": "grade", "label": "Grade", "values": ["6", "7", "8"] }]`.
   * Quizzes set their values under `filters`.
   */
  catalogFilters: CatalogFiltersSchema.default([]),
  /**
   * Install a service worker that caches the whole site, so quizzes and
   * flashcards work offline after the first visit (needs HTTPS or localhost).
   */
  offline: z.boolean().default(false),
  /**
   * Whether pages may load files from other sites (remote images, audio,
   * video, CSS imports, font stylesheets): `false` (the default) fails the
   * build on any, `true` allows all, and a list allows those origins only.
   */
  externalResources: z.union([z.boolean(), z.array(OriginSchema).min(1)]).default(false),
  /** Self-hosted (or installed) fonts for the sans, heading, and mono tokens. */
  fonts: z
    .object({
      sans: FontSchema.optional(),
      heading: FontSchema.optional(),
      mono: FontSchema.optional(),
    })
    .strict()
    .default({}),
});

/** Fully-resolved site configuration (all defaults applied). */
export type SiteConfig = z.infer<typeof SiteConfigSchema>;
/** Raw configuration as authored, before defaults are applied. */
export type SiteConfigInput = z.input<typeof SiteConfigSchema>;

/** Validates unknown `quiz.config.json` content and applies defaults. */
export function parseSiteConfig(input: unknown): SiteConfig {
  return SiteConfigSchema.parse(input);
}

/** Defaults used when `quiz.config.json` is omitted entirely. */
export const DEFAULT_SITE_CONFIG: SiteConfig = SiteConfigSchema.parse({});
