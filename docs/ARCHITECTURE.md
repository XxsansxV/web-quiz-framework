# Architecture Specification

`web-quiz-framework` (`wqf`) is a **Static Site Generator (SSG) + CLI + pre-built client-side quiz runtime**. It transforms schema-validated `.json` and `.md` quiz definitions into a self-contained static web application (multi-quiz catalog + individual quiz runner pages + compiled rich content + themeable CSS) with zero backend dependencies.

---

## 1. End-to-End Pipeline

```
Source Files (.json / .md) + Local Media Assets
        │
        ▼
┌───────────────────┐
│   src/parsers/    │  JSON parser & unified/remark AST Markdown parser
└────────┬──────────┘  Emits source-mapped ParseDiagnostics (file, line, col)
         │
         ▼
┌───────────────────┐
│   src/schema/     │  Zod validation -> canonical QuizDocument (schemaVersion: "1.0")
└────────┬──────────┘
         │
         ▼
┌───────────────────┐
│   src/content/    │  Build-time rich content compiler:
│                   │  remark-gfm + remark-math + rehype-katex + @shikijs/rehype
│                   │  + rehype-sanitize + relative media asset resolver
└────────┬──────────┘
         │
         ▼
   CompiledQuiz IR     (Pre-rendered, sanitized HTML fragments + answer keys)
         │
         ▼
┌───────────────────┐
│  src/generator/   │  Emits static HTML shells, JSON quiz payloads,
│                   │  copied media, bundled Preact client & theme CSS -> dist/
└────────┬──────────┘
         │
         ▼
┌──────────────────────────────────────────────────────────┐
│ Browser Runtime (100% Static / Client-Side)              │
│  ├── src/engine/  (pure TS state, PRNG shuffle, grading) │
│  ├── src/client/  (Preact UI, question types, catalog) │
│  └── localStorage (`wqf:progress:v1:<quizSlug>`)         │
└──────────────────────────────────────────────────────────┘
```

---

## 2. Module Responsibilities & Boundaries

All source code lives in a single ESM TypeScript package under `src/` with strict dependency boundaries (see [AGENTS.md](../AGENTS.md) for the import matrix).

### `src/schema/` — Canonical Schema & Types
- Defines the canonical `QuizDocument` (`schemaVersion: "1.0"`), `QuizSettings`, and discriminated union schemas for every question type (`single-choice`, `multi-select`, `true-false`, `short-answer`, `long-answer`, `ordering`, `matching`, `terminal-output`, `cloze`) using **Zod**.
- Defines `SiteConfig` for `quiz.config.json`.
- Exports inferred TypeScript types (`QuizDocument`, `Question`, `CompiledQuiz`, etc.).
- `index.ts` is the internal barrel the rest of `src/` imports (Zod schemas included). The package entry `web-quiz-framework/schema` is `public.ts`: types, value lists, `parseSiteConfig`, and `validateQuiz` (`validate.ts`, which also maps schema issues to the `E_*` codes the parsers report). No Zod schema object is public, so a Zod major upgrade isn't a breaking change of this package.
- `constants.ts` holds the plain runtime values (`SCHEMA_VERSION`, `QUESTION_TYPES`, `FEEDBACK_MODES`, `resolveQuizSlug`, ...) with no Zod import. The engine and client import runtime values only from it, so Zod never reaches the browser bundle (enforced by ESLint and `tests/client/bundle.test.ts`).
- Includes a build/maintenance script to export `schemas/quiz.schema.json` and `schemas/config.schema.json` (JSON Schema) so JSON authors and site owners get native IDE autocomplete and hover docs.

### `src/parsers/` — Dual Format Input & Diagnostics
- `json.ts`: Parses `.json` files, tracks source location on syntax/schema errors, and validates via `src/schema/`.
- `markdown.ts`: Uses `unified`, `remark-parse`, `remark-frontmatter`, `remark-gfm`, and `remark-directive` to parse `.md` quiz files into the exact same `QuizDocument` shape. Never uses brittle regex splitting across the document body.
- `serializer.ts`: Supports `wqf convert` (`.md` -> `.json` and `.json` -> `.md`).
- `import.ts`: Imports CSV or Anki text-export Q/A rows as `short-answer` questions.
- `diagnostics.ts`: Standardized `Diagnostic` structure (`severity`, `code`, `message`, `file`, `line`, `column`, `path`) shared across `validate`, `convert`, `build`, and `dev`.
- `schema-diagnostics.ts`: Maps Zod issues (including custom refinement codes) onto `Diagnostic`s for every parser.

### `src/content/` — Build-Time Rich Content Compiler
- Compiles rich-text fields (`intro`, `prompt`, `options[].text`, `items[].text`, `pairs[].left/right`, `distractors[]`, `blank` segments, `sampleAnswer`, `hint`, `explanation`, `rubric[].criterion`) from Markdown to safe HTML fragments at build time.
- Pipeline:
  1. `remark-parse` + `remark-gfm` (tables, strikethrough, task lists, autolinks)
  2. `remark-math` -> `rehype-katex` (inline `$...$` and block `$$...$$` LaTeX math)
  3. `@shikijs/rehype` (syntax-highlighted code blocks using CSS-variable dual light/dark themes—zero runtime JS required). Unknown fence languages render as plain text with a `W_UNKNOWN_CODE_LANGUAGE` warning. Cloze prompts also pass through a small remark plugin that turns `{{id}}` markers in text into `<span data-wqf-blank>` placeholders, where the client mounts the inputs.
  4. Relative asset pass: locates local media references in `<img>`, `<audio>`, `<video>`, `<source>`, validates that files exist, records copies for the generator, and rewrites URLs to hashed/relative paths. Paths are URL-decoded and must be relative, resolve (after following symlinks) inside the quizzes directory, and have a media extension; anything else fails the build (`E_MEDIA_OUTSIDE_ROOT`, `E_MEDIA_TYPE`), as do missing files (`E_MEDIA_NOT_FOUND`). SVG files containing active content are rejected (`E_MEDIA_UNSAFE_SVG`).
  5. Table wrapper (`tables.ts`): wraps every `<table>` in `<div class="wqf-table-scroll">` so wide tables scroll inside their own box.
  6. `rehype-sanitize`: Enforces a strict HTML allowlist (preserving KaTeX spans/MathML, Shiki `pre`/`code`/`span` style/class attributes, GFM tables, and safe media elements while stripping `<script>`, event handlers, `javascript:` URIs, `<iframe>`, etc.).
- Outputs `CompiledQuiz` objects ready for static serialization.
- Also exports `compileRichText()` for rendering arbitrary Markdown (the docs site) through the same sanitized pipeline.

### `src/engine/` — Pure Quiz State & Grading Engine
- **Zero DOM, zero Preact, zero Node `fs` imports.**
- `index.ts` is the internal barrel; the package entry `web-quiz-framework/engine` is `public.ts` (sessions, `gradeQuestion`, the answer-key split, integrity). Per-type graders, the registries, and the shuffle helpers stay internal.
- Deterministic seeded PRNG (`mulberry32` / FNV-1a seed) for reproducible question/option/item/pair shuffling (`shuffleQuestions`, `shuffleOptions`).
  - For `ordering`, shuffling guarantees the initial presented sequence differs from `correctOrder` whenever `items.length >= 2`.
  - `selectPoolQuestionIds` draws `k of n` from named question pools per attempt.
- Pure grading functions for each question type (formulas specified in [SCHEMA.md](./SCHEMA.md)), dispatched through typed registries: `QUESTION_GRADERS` and `ANSWER_VALIDATORS` (`grading/answers.ts`, which checks untrusted answers from saved progress or, in v2, a grading request). A missing entry for a type is a compile error.
- `answer-key.ts`: `splitCompiledQuiz` / `joinCompiledQuiz` (see "Public data and answer key" below).
- `integrity.ts`: integrity-mode rules (`recordIntegrityEvent` counts leaves and decides warn or submit; `parseIntegrityLog` restores the stored log).
- Session state machine supporting:
  - `immediate` mode (per-question check/grade + instant explanation)
  - `deferred` mode (answer collection + full grading upon final submit)
  - Non-destructive mid-quiz mode toggling (preserves user draft answers and already-checked results)
  - Attempt-scoped question sets (pools), exam deadlines (`setDeadline` / `remainingSeconds`), score aggregation, percentage calculation, and pass/fail evaluation (`passingScore`).
- Serializable session snapshot interface so `src/client/` can persist and restore progress cleanly in `localStorage`. `restoreSession` treats a snapshot as untrusted: it keeps only well-formed answers for known questions, and keeps the stored question selection only when it equals the one the stored seed produces (the pool draw and shuffle are pure functions of the seed); anything else is rebuilt from the seed.
- Grades are stored in the session as they arrive (`results`), from this engine or any other grader: `recordResult` (one checked question), `recordSubmission` (the whole attempt), and `sessionScore` (adds up stored grades using public data only). `checkQuestion` and `completeSession` are the local shortcuts built on them.

#### Public data and answer key
A `CompiledQuiz` is split into a `PublicQuiz` (what a learner may see before answering: prompts, options, hints, scrambled ordering items, matching choices) and an `AnswerKey` (correct options, accepted answers, regexes, rubrics, keywords, sample answers, explanations, solution orders, matching pairs). Static quiz pages embed both (`wqf-quiz-data`, `wqf-quiz-key`) and join them at start-up; a protected build (v2 Roadmap, Phase 10) will ship only the public part. `tests/engine/answer-key.test.ts` checks that a joined quiz grades every answer like the original and that no answer-key field reaches the public part.

### `src/client/` — Preact Runtime UI
- Lightweight Preact + TSX UI compiled via Vite into static browser bundles:
  - **Catalog / Index App**: Search, a combined filter menu with removable chips, a settings dialog (appearance, default feedback mode, clear all local data), logo/footer support, and quiz cards with progress, best-score, review badges, and an expandable source viewer.
  - **Quiz Runner App**: Focused workspace with intro page, sticky side navigator, a top bar with exit and a settings dialog (appearance, feedback mode, print, clear data), exam countdown, immediate/deferred feedback, paginated or scroll layouts, hints, print mode, per-question checking, self-assessment review, and results/review.
  - **Question Components**: Dedicated, keyboard-accessible components for every type.
  - **Flashcard App**: Spaced-repetition study mode backed by `src/client/srs.ts`, launched from the intro and results screens.
- Reads pre-compiled `CompiledQuiz` JSON embedded in `<script type="application/json" id="wqf-quiz-data">` (or fetched from sibling JSON) so each quiz page loads instantaneously with no runtime Markdown/KaTeX/Shiki compilation.
- **Grading goes through `QuizGrader`** (`grader.ts`: `check` one question, `submit` the attempt, both async). `createLocalGrader(quiz)` wraps the engine; `useQuiz({ grader })` accepts any other. ESLint forbids `src/client/components/` from importing grading functions, so screens only ever see stored grades. Which essays need self-review is decided from public data (`needsSelfReview`).
- **Attempt events** (`events.ts`): `useQuiz({ onEvent })` reports `attempt-start`, `answer-checked`, `attempt-finish`, and `integrity`; quiz pages re-dispatch them on `document` as `wqf:*` `CustomEvent`s with a versioned `detail`.
- **Integrity mode** (`hooks/useIntegrityMonitor.ts` plus `components/quiz/IntegrityNotice`, `IntegrityWarning`, and `components/results/IntegrityLog`): listens for `visibilitychange`, window `blur` (ignoring focus moving into an iframe, and counting a tab switch once), `fullscreenchange`, and `copy` on question text; the engine decides the response.
- Question components are registered in `QUESTION_COMPONENTS` (`components/questions/index.tsx`), typed so a missing type is a compile error.
- Supporting client modules: `i18n.tsx` (English message catalogue + overrides), `storage.ts` (`localStorage` contracts and progress backup/restore), `offline.ts` (registers or removes the service worker), `srs.ts`, `share.ts`, `format.ts` (numbers and dates in the page language), and `useColorScheme.ts`. Both page entries start with `entries/bootstrap.ts`, which reads the embedded UI config, scopes storage, and syncs the service worker.
- `components/quiz/` holds the quiz runner's parts (`IntroStage`, `SelfReviewStage`, `QuestionCard`, `QuestionPanel`, `QuizTopbar`, `Pagination`, `FinishDialog`, `useExamTimer`, `usePrintMode`, keyboard handling); `QuizApp.tsx` keeps state, focus, and the stage switch. `components/results/` holds the results parts (summary, review list, answer summaries, tag performance, history).
- Also ships an embeddable API: `QuizPlayer` (a compact batteries-included player), `useQuiz`, `QuizProvider`, `useQuizContext`, and the UI components are exported from the package (`web-quiz-framework`, plus `./engine` and `./schema` subpaths) so other Preact/React sites can reuse the client and pure engine.

### `src/generator/` — Static Site Generator, Exporters & Dev Server
- `build.ts` orchestrates the modules below: `site-config.ts` (config and site files), `discover.ts` (quiz discovery and loading), `compile.ts` (content compilation, with an optional `BuildCache`), `client-assets.ts` (prebuilt or Vite-built client bundles), `emit.ts` (pages, assets, media), `locales.ts` (bundled translations and text direction), `service-worker.ts` (`sw.js` for `offline`), and `paths.ts`.
- Loads `quiz.config.json` (defaults applied if omitted; paths resolve relative to the config file).
- Discovers all `.json` and `.md` quiz files in the configured `quizzesDir` (ignoring files prefixed with `_` or inside `assets/`).
- Runs `parsers` -> `schema` -> `content` pipeline for every quiz and generates unique `slug` routes (failing on duplicate slugs).
- Uses the prebuilt client assets shipped in the package (or builds `src/client/` with Vite in a source checkout), including KaTeX CSS/fonts only when math was compiled, plus site-level and per-quiz `customCss`.
- Emits static HTML entry points (`index.html` + `quizzes/<slug>/index.html`, each starting with a **Skip to content** link to `#wqf-main`), media assets, favicon/logo, self-hosted fonts (`fonts`: hashed copies in `assets/fonts/`, one `wqf-fonts-<hash>.css` with the `@font-face` rules and `--wqf-font-*` tokens in `wqf-overrides`, linked before `customCss`, and `<link rel="preload">` for the first sans and heading file), and manifest data into `outDir` (`dist/`).
- Supports `basePath` (e.g., `/my-repo/` for GitHub Pages project sites), `includeSources`, `catalogProgress` (written to `data/catalog.json` as `progress`, left out when `false`), `catalogFilters` (written as `filters`, each with the values quizzes use in display order; each quiz entry carries its own `filters`), and analytics/footer configuration.
- Merges the bundled translation for `locale` (`locales/<tag>.json`, then `locales/<language>.json`) under the site's `messages`, embeds the result in each page, and sets `<html dir="rtl">` for right-to-left languages. A quiz's `lang` goes into its compiled data and its catalog entry; the client sets `lang` and `dir` on that quiz's text only.
- With `siteUrl`, `seo.ts` adds canonical, `og:locale`, `hreflang`, JSON-LD, and (when an image is set) `og:image`/`twitter:image` tags to every page, and writes `sitemap.xml` (listing `alternates` language versions) plus `robots.txt` when `basePath` is `/`. `socialImage` is the site preview image; a quiz can set its own. `scripts/build-docs.ts` does the same for the docs site (`--site-url`, and `--sitemap` to add its pages to the demo's sitemap).
- With `offline: true`, writes `sw.js` last, precaching every emitted file under a cache name versioned by the site's content hash.
- `export.ts` writes CSV question tables (prompt/answer text HTML-escaped for HTML-rendering importers such as Anki) and SCORM 1.2 content packages; `qti.ts` writes QTI 2.1 packages from the compiled quiz (prompts as XHTML via `content`'s `toQtiXhtml`, with response processing matching the engine's scoring). See GUIDE.md for what QTI can't represent.
- Provides `dev` mode backed by a Vite preview server with file watching, rebuilds, and SSE live reload. Dev builds go to a temporary directory (removed on exit, never the production `outDir`) and always use base path `/`. The watcher covers the working, config, and quizzes directories, including media files, and a change made during a rebuild queues one more rebuild. A `BuildCache` kept for the session recompiles only changed quizzes and rebuilds the client bundle only when framework sources change. Dev builds never write a service worker.

### `src/cli/` — Command-Line Interface (`wqf` / `web-quiz` / `web-quiz-framework`)
Commands:
- `wqf validate [paths...] [--format text|json] [-c <config>] [--allow-external-resources] [--no-color]`: With paths, validates quiz files/directories (syntax, schema, Markdown structure). Without paths, runs `checkSite` from `src/generator/build.ts`, the checks `buildSite` runs before it writes anything (config, quizzes, media, per-quiz CSS, external resources, output folder), and writes nothing. Exits `0` on success, `1` on errors.
- `wqf convert <input> --to <json|md> [-o <output>] [--no-color]`: Converts between `.md` and canonical `.json`, validating before and after conversion.
- `wqf import <file.csv|file.txt> [--to json|md] [-o <output>] [--no-color]`: Imports CSV or Anki text Q/A rows as a quiz.
- `wqf export <quiz> --format <csv|qti|scorm> [-o <path>] [--no-color]`: Exports a question table, a QTI 2.1 package, or a SCORM 1.2 content package.
- `wqf build [-c quiz.config.json] [-o dist] [--base /] [--allow-external-resources] [--no-color]`: Builds the complete static site. `--base` overrides `basePath` and follows the same rule (a URL path such as `/my-repo/`; otherwise `E_INVALID_BASE_PATH` and nothing is written). `--allow-external-resources` allows files from other sites for this build, whatever `externalResources` says.
- `wqf dev [-c quiz.config.json] [--port 4173] [--allow-external-resources] [--no-color]`: Starts local preview with live reload (served from `/`, built into a temporary directory).
- `wqf init [dir]`: Scaffolds a starter workspace (`quiz.config.json`, sample `.json` and `.md` quizzes, optional `styles/custom.css`).

Terminal color:
- `style.ts` is the only place that reads `NO_COLOR`, `FORCE_COLOR`, `TERM`, and `isTTY`. `shouldUseColor` decides (precedence: `--no-color`, `NO_COLOR`, `FORCE_COLOR`, then a TTY that isn't `TERM=dumb`), `createStyler` builds a styler of semantic roles (`error`, `warning`, `path`, `dim`, `success`) on `util.styleText`, and `stylerFor(stream, flag)` ties them to a real stream. With color off, the styler returns text unchanged, so commands never branch on it.
- `format.ts` renders diagnostics (`formatDiagnosticStyled`) and one-line errors (`formatCliError`) with a styler. Its output with codes stripped equals `parsers`' `formatDiagnostic`, which a test enforces; `parsers` itself stays free of terminal concerns.
- Each command takes an optional `style`. Commands that print diagnostics on stderr get a stderr styler; `validate`, which prints its report on stdout, gets a stdout one. Only diagnostics and messages are styled, never content a user may redirect to a file, and `--format json` is never styled.
- `generator` doesn't import from `cli`: `startDevServer` takes a `formatDiagnostic` option that `wqf dev` fills with the styled formatter.

---

## 3. Repository Layout

```text
web-quiz-framework/
├── AGENTS.md
├── CONTRIBUTING.md
├── LICENSE
├── README.md
├── TUTOR_MODE.md
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── playwright.config.ts
├── vite.client.config.ts
├── tsup.config.ts
├── tsup.lib.config.ts
├── eslint.config.js
├── .github/
│   ├── dependabot.yml
│   └── workflows/
│       ├── ci.yml
│       ├── pages.yml
│       └── release.yml
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DESIGN.md
│   ├── FAQ.md
│   ├── GUIDE.md
│   ├── LLM.md
│   ├── PLAN.md
│   ├── SCHEMA.md
│   ├── TUTORIAL.md
│   └── UPGRADING.md
├── schemas/
│   ├── quiz.schema.json          # Generated from the Zod schema
│   └── config.schema.json        # Generated from the Zod schema
├── examples/
│   ├── quiz.config.json
│   ├── quiz.config.fr.json
│   ├── quiz.config.ar.json
│   ├── quizzes/                 # Showcase quizzes (.json + .md) and media
│   └── styles/custom.css
├── scripts/
│   ├── build-docs.ts            # Renders the docs site from Markdown
│   ├── copy-lib-styles.mjs
│   ├── docs-screenshots.ts      # Regenerates README/guide screenshots
│   ├── serve-static.mjs
│   └── test-package.mjs
├── src/
│   ├── cli/
│   │   ├── index.ts
│   │   ├── format.ts            # Styled diagnostics and CLI error lines
│   │   ├── style.ts             # Color detection and the styler
│   │   ├── version.ts
│   │   └── commands/
│   │       ├── build.ts
│   │       ├── convert.ts
│   │       ├── dev.ts
│   │       ├── export.ts
│   │       ├── import.ts
│   │       ├── init.ts
│   │       └── validate.ts
│   ├── schema/
│   │   ├── index.ts             # Internal barrel
│   │   ├── public.ts            # Package entry: web-quiz-framework/schema
│   │   ├── validate.ts          # validateQuiz, issue codes
│   │   ├── constants.ts         # Zod-free constants shared with the browser
│   │   ├── config.ts
│   │   ├── compiled.ts
│   │   ├── filters.ts
│   │   ├── quiz.ts
│   │   ├── questions.ts
│   │   ├── regex-safety.ts
│   │   └── export-json-schema.ts
│   ├── parsers/
│   │   ├── index.ts
│   │   ├── diagnostics.ts
│   │   ├── schema-diagnostics.ts
│   │   ├── json.ts
│   │   ├── markdown.ts
│   │   ├── lint.ts
│   │   ├── import.ts
│   │   └── serializer.ts
│   ├── content/
│   │   ├── index.ts
│   │   ├── compiler.ts
│   │   ├── math.ts
│   │   ├── sanitize.ts
│   │   ├── tables.ts
│   │   ├── assets.ts
│   │   └── qti.ts
│   ├── engine/
│   │   ├── index.ts             # Internal barrel
│   │   ├── public.ts            # Package entry: web-quiz-framework/engine
│   │   ├── answer-key.ts        # PublicQuiz / AnswerKey split
│   │   ├── integrity.ts
│   │   ├── shuffle.ts
│   │   ├── session.ts
│   │   └── grading/
│   │       ├── index.ts
│   │       ├── answers.ts
│   │       ├── common.ts
│   │       ├── single-choice.ts
│   │       ├── multi-select.ts
│   │       ├── true-false.ts
│   │       ├── short-answer.ts
│   │       ├── long-answer.ts
│   │       ├── ordering.ts
│   │       ├── matching.ts
│   │       ├── terminal-output.ts
│   │       └── cloze.ts
│   ├── client/
│   │   ├── index.ts             # Embeddable library entry
│   │   ├── useQuiz.ts
│   │   ├── QuizProvider.tsx
│   │   ├── i18n.tsx
│   │   ├── content-lang.ts
│   │   ├── events.ts
│   │   ├── grader.ts
│   │   ├── srs.ts
│   │   ├── share.ts
│   │   ├── storage.ts
│   │   ├── useColorScheme.ts
│   │   ├── format.ts            # Numbers and dates in the page language
│   │   ├── offline.ts           # Service worker registration (offline: true)
│   │   ├── download.ts
│   │   ├── spring.ts
│   │   ├── hooks/
│   │   │   ├── useIntegrityMonitor.ts
│   │   │   └── useMediaQuery.ts
│   │   ├── entries/
│   │   │   ├── bootstrap.ts     # Shared page set-up (UI config, storage scope, service worker)
│   │   │   ├── catalog.tsx
│   │   │   └── quiz.tsx
│   │   ├── components/
│   │   │   ├── CatalogApp.tsx
│   │   │   ├── QuizApp.tsx
│   │   │   ├── QuizPlayer.tsx
│   │   │   ├── ResultsView.tsx
│   │   │   ├── SharedResultView.tsx
│   │   │   ├── FlashcardApp.tsx
│   │   │   ├── SettingsMenu.tsx
│   │   │   ├── QuestionFeedback.tsx
│   │   │   ├── HintToggle.tsx
│   │   │   ├── RichContent.tsx
│   │   │   ├── ShortcutsDialog.tsx
│   │   │   ├── Modal.tsx            # Native <dialog> wrapper (settings, confirm, source)
│   │   │   ├── Icon.tsx             # Inline SVG icon set
│   │   │   ├── quiz/                # Quiz runner stages, panel, dialogs, timer and print hooks
│   │   │   ├── results/             # Results summary, review list, tag performance, history
│   │   │   └── questions/           # One component per type, plus Frame.tsx and ChoiceOption.tsx
│   │   └── styles/
│   │       ├── index.css            # Entry that imports the layers below
│   │       ├── layers.css
│   │       ├── reset.css
│   │       ├── tokens.css
│   │       ├── base.css
│   │       ├── components/      # controls, shell, question, results, catalog, flashcards, player
│   │       ├── print.css
│   │       └── themes/
│   │           ├── default.css
│   │           ├── minimal.css
│   │           ├── vibrant.css
│   │           └── classic.css
│   └── generator/
│       ├── index.ts
│       ├── build.ts             # Orchestrates the steps below
│       ├── site-config.ts
│       ├── discover.ts
│       ├── compile.ts
│       ├── client-assets.ts
│       ├── emit.ts
│       ├── external.ts          # Remote resource policy checks
│       ├── fonts.ts
│       ├── locales.ts
│       ├── m3-seed.ts           # Build-time Material Design 3 seed palette generator
│       ├── paths.ts
│       ├── seo.ts               # Canonical, OG, JSON-LD, sitemap, robots
│       ├── service-worker.ts
│       ├── templates.ts
│       ├── dev.ts
│       ├── export.ts
│       └── qti.ts
├── locales/                     # Bundled UI translations (es, fr, de, id, ar)
└── tests/
    ├── api/
    ├── cli/
    ├── client/
    ├── content/
    ├── engine/
    ├── e2e/
    ├── fixtures/
    ├── generator/
    ├── parsers/
    └── schema/
```

Build artifacts (`bin/`, `client/`, `lib/`, `dist/`, `docs-site/`, coverage and Playwright reports) are generated and gitignored.

## 4. Build Output Layout (`dist/`)

```text
dist/
├── index.html                    # Multi-quiz catalog page
├── assets/
│   ├── catalog-<hash>.js
│   ├── quiz-<hash>.js
│   ├── styles-<hash>.css
│   ├── wqf-fonts-<hash>.css      # @font-face rules + font tokens (only with fonts)
│   ├── fonts/                    # Hashed copies of the configured font files
│   ├── katex/                    # Self-hosted KaTeX fonts (no external CDN required)
│   └── media/
│       └── <quizSlug>/           # Copied local images, audio, video
├── sw.js                         # Service worker (only with offline: true)
├── sitemap.xml                   # Only with siteUrl
├── robots.txt                    # Only with siteUrl and basePath "/"
├── data/
│   └── catalog.json              # Quiz metadata list for client filtering
└── quizzes/
    └── <quizSlug>/
        └── index.html            # Self-contained quiz page (embeds CompiledQuiz JSON)
```

---

## 5. Technology Choices & Rationale

| Concern | Choice | Why |
| --- | --- | --- |
| Language | TypeScript (strict, ESM) | End-to-end type safety across schema, parser, engine, and Preact UI. |
| Schema | Zod + generated JSON Schema | Single source of truth for runtime validation, TypeScript inference, and IDE autocomplete. |
| Markdown AST | `unified` / `remark-*` | Accurate line/column diagnostics and clean `:::directive` blocks that never collide with prompt Markdown. |
| Rich Content | `remark-math` + `rehype-katex` + `@shikijs/rehype` + `rehype-sanitize` | Zero client-side parsing/highlighting overhead; works offline; strict XSS sanitization at build time. |
| Client UI | Preact (~4KB) | Minimal static bundle footprint with full TypeScript/TSX ergonomics and accessible component state. |
| Styling | Vanilla CSS + `@layer` + `--wqf-*` tokens | Zero CSS runtime, predictable cascade for user overrides, clean light/dark & multi-theme support. |
| Bundler & Test | Vite + Vitest + Playwright | Fast client bundling, built-in `dev` HMR server, unified test tooling. |

---

## 6. Security & Client Persistence Model

### Build-Time XSS Defense
Because quizzes are authored in Markdown/JSON (potentially from external or LLM-generated sources) and rendered as compiled HTML, `src/content/` **always** runs `rehype-sanitize` as the final rehype plugin:
- **Allowed**: Standard semantic text, GFM tables (plus the build's own `div.wqf-table-scroll` wrapper; no other `div` class survives), lists, blockquotes, KaTeX MathML/HTML classes, KaTeX's inline `<svg>`/`<path>`/`<line>` (geometry attributes only), Shiki `<pre>`/`<code>`/`<span>` styling attributes, `<figure>`, `<figcaption>`, `<img>` (plus `loading="lazy"` and `referrerpolicy="no-referrer"`, which the build sets on remote images), `<audio>`, `<video>` (with `poster`), `<source>`, `<track>` (`kind` limited to subtitles, captions, descriptions, chapters) (with `https:`, `http:`, or relative `./`/`../` URLs).
- **Stripped**: `<script>`, `<iframe>`, `<object>`, `<embed>`, `<form>`, inline `on*` event handlers, `javascript:` / `vbscript:` URLs, and arbitrary HTML attributes.
- **Inline styles**: only the declarations KaTeX and Shiki emit are kept (`--shiki-*`, colors, sizes, small offsets, borders, and `position: relative`), so content cannot use `position: fixed`, `z-index`, `transform`, or large offsets to cover the page.

### Build-Time File Safety
Quiz files may come from untrusted sources, so the build never reads or publishes files outside the project:
- Media and per-quiz `customCss` must resolve inside `quizzesDir`; per-quiz and site `customCss` must be `.css` files.
- **Files from other sites** (`src/generator/external.ts`): the content compiler collects remote media URLs (`src`, `poster`) instead of judging them, so cached compiles stay valid when the setting changes; the build checks them, every `url()`/`@import`/`image-set()` URL in site and per-quiz `customCss` (a small scanner that skips comments and strings), and remote font stylesheets against `externalResources` (`false` by default, `true`, or an origin list; `--allow-external-resources` overrides it). Anything not allowed fails with `E_EXTERNAL_RESOURCE`. `analyticsSnippet` is trusted owner code and is not checked.
- `wqf build` deletes and recreates `outDir`. It refuses (`E_UNSAFE_OUT_DIR`) when `outDir` is the filesystem root or home directory, contains the working directory, config directory, or `quizzesDir`, or is a non-empty directory not created by an earlier build. Only the `.wqf-build` marker file counts as proof of an earlier build: `index.html` and `assets/` are in every static site, so they are not enough.

### Client-Side Persistence (`localStorage`)
Progress is stored locally per quiz under `wqf:progress:v1:<quizSlug>`. Every key below uses the `wqf:` prefix on sites served from `/`; sites under a sub-path use `wqf@<basePath>:` instead (e.g. `wqf@/my-repo/:progress:v1:<quizSlug>`), so two sites on one origin keep separate data and **Clear all local data** only clears its own site. The first visit to a sub-path site copies any older unscoped `wqf:` keys into its namespace (copied, not moved).

```json
{
  "version": 1,
  "quizSlug": "intro-to-ts",
  "contentHash": "a1b2c3d4",
  "feedbackMode": "immediate",
  "currentQuestionIndex": 2,
  "status": "in-progress",
  "answers": {
    "q1": { "type": "single-choice", "selectedOptionId": "b" }
  },
  "checkedQuestionIds": ["q1"],
  "seed": "attempt-seed",
  "selectedQuestionIds": ["q1", "q2", "q5"],
  "deadlineAt": 1791393600000,
  "lastAttempt": {
    "score": 8,
    "maxScore": 10,
    "percentage": 80,
    "passed": true,
    "completedAt": "2026-12-07T12:00:00.000Z"
  },
  "bestScore": {
    "score": 9,
    "maxScore": 10,
    "percentage": 90,
    "passed": true,
    "completedAt": "2026-12-07T11:30:00.000Z"
  }
}
```

- `contentHash` allows detecting when a quiz author significantly altered question IDs/types and gracefully resetting incompatible stale drafts while keeping `bestScore` history intact when appropriate.
- `seed` / `selectedQuestionIds` keep the same pool draw for the whole attempt; `deadlineAt` preserves the exam countdown across reloads.
- Other client-side keys:
  - `wqf:color-scheme` and `wqf:feedback-mode` — appearance and default feedback preference.
  - `wqf:missed:v1:<quizSlug>` — missed-question review queue.
  - `wqf:history:v1:<quizSlug>` — capped attempt history (JSON/CSV export).
  - `wqf:srs:v1:<quizSlug>` — flashcard spaced-repetition state.
- **Backup and restore** (Settings → Saved data) export these keys as `{ "format": "wqf-backup", "version": 1, "exportedAt", "entries" }`, with each key stored without its site prefix so a backup restores on any base path. Restore accepts only the key patterns above (with valid slugs) and checks each value (JSON documents, or one of the known preference words) before writing.
- Shared result links (`#wqf-result=...`) are encoded client-side, so they can't be verified; the shared view validates the payload's shape and labels it as unverified.
- Because grading is 100% client-side in static mode, the answer key is embedded in each quiz page (in its own `wqf-quiz-key` block); this is an explicit design choice. Integrity mode records leaving the page but cannot hide answers; the v2 protected mode leaves the key out of the page.
- The session also stores received grades (`results`) and the integrity log (`integrity`, at most 200 events). Restoring validates both: grades must match a known question of the same type.
