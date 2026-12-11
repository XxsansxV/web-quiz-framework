import { z } from "zod";

/** Built-in theme presets (see docs/DESIGN.md §3.3). */
export const THEME_NAMES = ["default", "minimal", "vibrant"] as const;
export type ThemeName = (typeof THEME_NAMES)[number];

/** Color-scheme preference; `"auto"` follows the OS setting. */
export const COLOR_SCHEMES = ["auto", "light", "dark"] as const;
export type ColorScheme = (typeof COLOR_SCHEMES)[number];

/** Footer links may be http(s), mailto, or relative URLs (no `javascript:` etc.). */
const SAFE_LINK = /^(?:https?:|mailto:|(?![a-zA-Z][a-zA-Z0-9+.-]*:))/;

/** One stylesheet path or an ordered list of them. */
export const StylesheetPathsSchema = z.union([
  z.string().min(1),
  z.array(z.string().min(1)).min(1),
]);

/**
 * `quiz.config.json` at the site root. Every field has a default except
 * `customCss`, so an empty object is a valid configuration.
 */
export const SiteConfigSchema = z.object({
  title: z.string().min(1).default("Web Quiz Framework"),
  description: z.string().default(""),
  quizzesDir: z.string().min(1).default("./quizzes"),
  outDir: z.string().min(1).default("./dist"),
  basePath: z.string().default("/"),
  theme: z.enum(THEME_NAMES).default("default"),
  colorScheme: z.enum(COLOR_SCHEMES).default("auto"),
  customCss: StylesheetPathsSchema.optional(),
  favicon: z.string().min(1).optional(),
  logo: z.string().min(1).optional(),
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
  /** BCP-47 language tag used for `<html lang>` and the UI. */
  locale: z.string().min(1).default("en"),
  /** Overrides for framework UI strings (see docs/GUIDE.md). */
  messages: z.record(z.string(), z.string()).default({}),
  /** Embed each quiz's source file in the catalog for an interactive source viewer. */
  includeSources: z.boolean().default(false),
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
