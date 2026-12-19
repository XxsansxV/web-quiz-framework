import { existsSync, readFileSync } from "node:fs";
import { basename, extname, resolve } from "node:path";
import type { Diagnostic } from "../parsers/diagnostics";
import { issueToDiagnostic } from "../parsers/schema-diagnostics";
import {
  FONT_ROLES,
  SITE_CONFIG_FIELDS,
  SiteConfigSchema,
  type FontRole,
  type SiteConfig,
} from "../schema";
import type { CssSource } from "./external";
import { toPathList } from "./paths";

/** Reads and validates `quiz.config.json` (defaults when it is absent). */
export function loadConfig(
  configPath: string | undefined,
  cwd: string,
  diagnostics: Diagnostic[],
): SiteConfig {
  const resolved = resolve(cwd, configPath ?? "quiz.config.json");
  let raw: unknown = {};
  if (existsSync(resolved)) {
    try {
      raw = JSON.parse(readFileSync(resolved, "utf8")) as unknown;
    } catch (error) {
      diagnostics.push({
        severity: "error",
        code: "E_CONFIG_SYNTAX",
        message: `Invalid JSON in config: ${error instanceof Error ? error.message : String(error)}`,
        file: resolved,
      });
      return SiteConfigSchema.parse({});
    }
  } else if (configPath !== undefined) {
    diagnostics.push({
      severity: "error",
      code: "E_CONFIG_NOT_FOUND",
      message: `Config file not found: ${resolved}`,
      file: resolved,
    });
    return SiteConfigSchema.parse({});
  }

  warnUnknownConfigKeys(raw, resolved, diagnostics);
  const parsed = SiteConfigSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      diagnostics.push(issueToDiagnostic(issue, { file: resolved }));
    }
    return SiteConfigSchema.parse({});
  }
  return parsed.data;
}

/**
 * Unknown top-level keys are dropped, so a typo (`"themeseed"`) would do
 * nothing. Warn instead of failing, so a config written for a newer version
 * still builds with an older CLI.
 */
function warnUnknownConfigKeys(raw: unknown, file: string, diagnostics: Diagnostic[]): void {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return;
  }
  const known = new Set(SITE_CONFIG_FIELDS);
  for (const key of Object.keys(raw)) {
    if (known.has(key)) {
      continue;
    }
    const suggestion = SITE_CONFIG_FIELDS.find(
      (field) => field.toLowerCase() === key.toLowerCase(),
    );
    diagnostics.push({
      severity: "warning",
      code: "W_CONFIG_UNKNOWN_KEY",
      message: `Unknown config field "${key}" is ignored${suggestion === undefined ? "" : ` (did you mean "${suggestion}"?)`}`,
      file,
      path: key,
    });
  }
}

export interface SiteFile {
  content: Buffer;
  extension: string;
}

export type FontFormat = "woff2" | "woff";

export interface SiteFontFile {
  content: Buffer;
  /** File name without its extension, used for the hashed copy. */
  name: string;
  format: FontFormat;
  /** CSS `font-weight` (a number or a variable-font range). */
  weight?: string;
  style: "normal" | "italic";
  unicodeRange?: string;
}

export interface SiteFont {
  family: string;
  files: SiteFontFile[];
  /** A remote stylesheet with the family's `@font-face` rules. */
  stylesheet?: string;
}

export interface SiteFiles {
  /** Every site-level `customCss` file, in order. */
  customCss: CssSource[];
  favicon?: SiteFile;
  logo?: SiteFile;
  socialImage?: SiteFile;
  /** The config's `fonts`, with their files read. */
  fonts: Partial<Record<FontRole, SiteFont>>;
}

/** The first four bytes of each accepted font format. */
const FONT_SIGNATURES: Record<FontFormat, string> = { woff2: "wOF2", woff: "wOFF" };

function readFontFiles(
  config: SiteConfig,
  configDir: string,
  diagnostics: Diagnostic[],
): Partial<Record<FontRole, SiteFont>> {
  const fonts: Partial<Record<FontRole, SiteFont>> = {};
  for (const role of FONT_ROLES) {
    const font = config.fonts[role];
    if (font === undefined) {
      continue;
    }
    const files: SiteFontFile[] = [];
    for (const file of font.files) {
      const fontPath = resolve(configDir, file.path);
      const extension = extname(fontPath).toLowerCase();
      const format = extension === ".woff2" ? "woff2" : extension === ".woff" ? "woff" : undefined;
      if (format === undefined) {
        diagnostics.push({
          severity: "error",
          code: "E_FONT_TYPE",
          message: `Font files must be .woff2 or .woff: ${fontPath}`,
          file: fontPath,
        });
        continue;
      }
      if (!existsSync(fontPath)) {
        diagnostics.push({
          severity: "error",
          code: "E_FONT_NOT_FOUND",
          message: `Font file not found: ${fontPath}`,
          file: fontPath,
        });
        continue;
      }
      let content: Buffer;
      try {
        content = readFileSync(fontPath);
      } catch (error) {
        diagnostics.push({
          severity: "error",
          code: "E_FONT_READ",
          message: `Could not read font file: ${error instanceof Error ? error.message : String(error)}`,
          file: fontPath,
        });
        continue;
      }
      if (content.subarray(0, 4).toString("latin1") !== FONT_SIGNATURES[format]) {
        diagnostics.push({
          severity: "error",
          code: "E_FONT_TYPE",
          message: `${fontPath} is not a ${format.toUpperCase()} font (convert TTF/OTF files to WOFF2 first)`,
          file: fontPath,
        });
        continue;
      }
      files.push({
        content,
        name: basename(fontPath, extname(fontPath)),
        format,
        ...(file.weight === undefined ? {} : { weight: String(file.weight) }),
        style: file.style,
        ...(file.unicodeRange === undefined ? {} : { unicodeRange: file.unicodeRange }),
      });
    }
    fonts[role] = {
      family: font.family,
      files,
      ...(font.stylesheet === undefined ? {} : { stylesheet: font.stylesheet }),
    };
  }
  return fonts;
}

/** Reads the config's `customCss`, `favicon`, `logo`, and font files (paths relative to the config). */
export function readSiteFiles(
  config: SiteConfig,
  configDir: string,
  diagnostics: Diagnostic[],
): SiteFiles {
  const files: SiteFiles = { customCss: [], fonts: readFontFiles(config, configDir, diagnostics) };
  for (const customCssFile of toPathList(config.customCss)) {
    const customCssPath = resolve(configDir, customCssFile);
    if (extname(customCssPath).toLowerCase() !== ".css") {
      diagnostics.push({
        severity: "error",
        code: "E_CUSTOM_CSS_TYPE",
        message: `customCss must be a .css file: ${customCssPath}`,
        file: customCssPath,
      });
      continue;
    }
    if (!existsSync(customCssPath)) {
      diagnostics.push({
        severity: "error",
        code: "E_CUSTOM_CSS_NOT_FOUND",
        message: `customCss file not found: ${customCssPath}`,
        file: customCssPath,
      });
      continue;
    }
    try {
      files.customCss.push({ path: customCssPath, content: readFileSync(customCssPath, "utf8") });
    } catch (error) {
      diagnostics.push({
        severity: "error",
        code: "E_CUSTOM_CSS_READ",
        message: `Could not read customCss: ${error instanceof Error ? error.message : String(error)}`,
        file: customCssPath,
      });
    }
  }

  if (config.favicon !== undefined) {
    const faviconPath = resolve(configDir, config.favicon);
    if (!existsSync(faviconPath)) {
      diagnostics.push({
        severity: "error",
        code: "E_FAVICON_NOT_FOUND",
        message: `favicon file not found: ${faviconPath}`,
        file: faviconPath,
      });
    } else {
      try {
        files.favicon = { content: readFileSync(faviconPath), extension: extname(faviconPath) };
      } catch (error) {
        diagnostics.push({
          severity: "error",
          code: "E_FAVICON_READ",
          message: `Could not read favicon: ${error instanceof Error ? error.message : String(error)}`,
          file: faviconPath,
        });
      }
    }
  }

  if (config.logo !== undefined) {
    const logoPath = resolve(configDir, config.logo);
    if (!existsSync(logoPath)) {
      diagnostics.push({
        severity: "error",
        code: "E_LOGO_NOT_FOUND",
        message: `logo file not found: ${logoPath}`,
        file: logoPath,
      });
    } else {
      try {
        files.logo = { content: readFileSync(logoPath), extension: extname(logoPath) };
      } catch (error) {
        diagnostics.push({
          severity: "error",
          code: "E_LOGO_READ",
          message: `Could not read logo: ${error instanceof Error ? error.message : String(error)}`,
          file: logoPath,
        });
      }
    }
  }

  if (config.socialImage !== undefined) {
    const imagePath = resolve(configDir, config.socialImage);
    if (!/^\.(?:png|jpe?g|webp)$/i.test(extname(imagePath))) {
      diagnostics.push({
        severity: "error",
        code: "E_SOCIAL_IMAGE_TYPE",
        message: `socialImage must be a .png, .jpg, or .webp file: ${imagePath}`,
        file: imagePath,
      });
    } else if (!existsSync(imagePath)) {
      diagnostics.push({
        severity: "error",
        code: "E_SOCIAL_IMAGE_NOT_FOUND",
        message: `socialImage file not found: ${imagePath}`,
        file: imagePath,
      });
    } else {
      try {
        files.socialImage = { content: readFileSync(imagePath), extension: extname(imagePath) };
      } catch (error) {
        diagnostics.push({
          severity: "error",
          code: "E_SOCIAL_IMAGE_READ",
          message: `Could not read socialImage: ${error instanceof Error ? error.message : String(error)}`,
          file: imagePath,
        });
      }
    }
  }

  return files;
}
