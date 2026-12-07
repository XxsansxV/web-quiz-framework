export { buildSite, normalizeBasePath } from "./build";
export type { BuildOptions, BuildResult } from "./build";

export { startDevServer } from "./dev";
export type { DevOptions, DevServerHandle } from "./dev";

export { embedJson, escapeHtml, renderCatalogPage, renderQuizPage } from "./templates";
export type {
  CatalogData,
  CatalogPageOptions,
  CatalogQuizEntry,
  PageAssets,
  QuizPageOptions,
} from "./templates";
