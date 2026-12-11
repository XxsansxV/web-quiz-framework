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
- Includes a build/maintenance script to export `schemas/quiz.schema.json` (JSON Schema) so JSON authors get native IDE autocomplete and hover docs.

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
  4. Relative asset pass: locates local media references in `<img>`, `<audio>`, `<video>`, `<source>`, validates that files exist, records copies for the generator, and rewrites URLs to hashed/relative paths. Paths are URL-decoded and must be relative, resolve (after following symlinks) inside the quizzes directory, and have a media extension; anything else fails the build (`E_MEDIA_OUTSIDE_ROOT`, `E_MEDIA_TYPE`), as do missing files (`E_MEDIA_NOT_FOUND`).
  5. Table wrapper (`tables.ts`): wraps every `<table>` in `<div class="wqf-table-scroll">` so wide tables scroll inside their own box.
  6. `rehype-sanitize`: Enforces a strict HTML allowlist (preserving KaTeX spans/MathML, Shiki `pre`/`code`/`span` style/class attributes, GFM tables, and safe media elements while stripping `<script>`, event handlers, `javascript:` URIs, `<iframe>`, etc.).
- Outputs `CompiledQuiz` objects ready for static serialization.
- Also exports `compileRichText()` for rendering arbitrary Markdown (the docs site) through the same sanitized pipeline.

### `src/engine/` — Pure Quiz State & Grading Engine
- **Zero DOM, zero Preact, zero Node `fs` imports.**
- Deterministic seeded PRNG (`mulberry32` / FNV-1a seed) for reproducible question/option/item/pair shuffling (`shuffleQuestions`, `shuffleOptions`).
  - For `ordering`, shuffling guarantees the initial presented sequence differs from `correctOrder` whenever `items.length >= 2`.
  - `selectPoolQuestionIds` draws `k of n` from named question pools per attempt.
- Pure grading functions for each question type (formulas specified in [SCHEMA.md](./SCHEMA.md)).
- Session state machine supporting:
  - `immediate` mode (per-question check/grade + instant explanation)
  - `deferred` mode (answer collection + full grading upon final submit)
  - Non-destructive mid-quiz mode toggling (preserves user draft answers and already-checked results)
  - Attempt-scoped question sets (pools), exam deadlines (`setDeadline` / `remainingSeconds`), score aggregation, percentage calculation, and pass/fail evaluation (`passingScore`).
- Serializable session snapshot interface so `src/client/` can persist and restore progress cleanly in `localStorage`.

### `src/client/` — Preact Runtime UI
- Lightweight Preact + TSX UI compiled via Vite into static browser bundles:
  - **Catalog / Index App**: Search, a combined filter menu with removable chips, a settings dialog (appearance, default feedback mode, clear all local data), logo/footer support, and quiz cards with progress, best-score, review badges, and an expandable source viewer.
  - **Quiz Runner App**: Focused workspace with intro page, sticky side navigator, a top bar with exit and a settings dialog (appearance, feedback mode, print, clear data), exam countdown, immediate/deferred feedback, paginated or scroll layouts, hints, print mode, per-question checking, self-assessment review, and results/review.
  - **Question Components**: Dedicated, keyboard-accessible components for every type.
  - **Flashcard App**: Spaced-repetition study mode backed by `src/client/srs.ts`, launched from the intro and results screens.
- Reads pre-compiled `CompiledQuiz` JSON embedded in `<script type="application/json" id="wqf-quiz-data">` (or fetched from sibling JSON) so each quiz page loads instantaneously with no runtime Markdown/KaTeX/Shiki compilation.
- Supporting client modules: `i18n.tsx` (message catalogue + overrides), `storage.ts` (`localStorage` contracts), `srs.ts`, `share.ts`, and `useColorScheme.ts`.
- Also ships an embeddable API: `QuizPlayer` (a compact batteries-included player), `useQuiz`, `QuizProvider`, `useQuizContext`, and the UI components are exported from the package (`web-quiz-framework`, plus `./engine` and `./schema` subpaths) so other Preact/React sites can reuse the client and pure engine.

### `src/generator/` — Static Site Generator, Exporters & Dev Server
- Loads `quiz.config.json` (defaults applied if omitted; paths resolve relative to the config file).
- Discovers all `.json` and `.md` quiz files in the configured `quizzesDir` (ignoring files prefixed with `_` or inside `assets/`).
- Runs `parsers` -> `schema` -> `content` pipeline for every quiz and generates unique `slug` routes (failing on duplicate slugs).
- Uses the prebuilt client assets shipped in the package (or builds `src/client/` with Vite in a source checkout), including KaTeX CSS/fonts only when math was compiled, plus site-level and per-quiz `customCss`.
- Emits static HTML entry points (`index.html` + `quizzes/<slug>/index.html`, each starting with a **Skip to content** link to `#wqf-main`), media assets, favicon/logo, and manifest data into `outDir` (`dist/`).
- Supports `basePath` (e.g., `/my-repo/` for GitHub Pages project sites), `includeSources`, and analytics/footer configuration.
- `export.ts` writes CSV question tables and SCORM 1.2 content packages; `qti.ts` writes QTI 2.1 packages from the compiled quiz (prompts as XHTML via `content`'s `toQtiXhtml`, with response processing matching the engine's scoring). See GUIDE.md for what QTI can't represent.
- Provides `dev` mode backed by a Vite preview server with file watching, rebuilds, and SSE live reload. Dev builds go to a temporary directory (removed on exit, never the production `outDir`) and always use base path `/`. The watcher covers the working, config, and quizzes directories, including media files, and a change made during a rebuild queues one more rebuild.

### `src/cli/` — Command-Line Interface (`wqf` / `web-quiz` / `web-quiz-framework`)
Commands:
- `wqf validate <paths...> [--format text|json]`: Validates files/directories and exits `0` on success, `1` on validation errors.
- `wqf convert <input> --to <json|md> [-o <output>]`: Converts between `.md` and canonical `.json`, validating before and after conversion.
- `wqf import <file.csv|file.txt> [--to json|md] [-o <output>]`: Imports CSV or Anki text Q/A rows as a quiz.
- `wqf export <quiz> --format <csv|qti|scorm> [-o <path>]`: Exports a question table, a QTI 2.1 package, or a SCORM 1.2 content package.
- `wqf build [-c quiz.config.json] [-o dist] [--base /]`: Builds the complete static site.
- `wqf dev [-c quiz.config.json] [--port 4173]`: Starts local preview with live reload (served from `/`, built into a temporary directory).
- `wqf init [dir]`: Scaffolds a starter workspace (`quiz.config.json`, sample `.json` and `.md` quizzes, optional `styles/custom.css`).

---

## 3. Repository Layout

```text
web-quiz-framework/
├── AGENTS.md
├── CONTRIBUTING.md
├── LICENSE
├── README.md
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
│   └── TUTORIAL.md
├── schemas/
│   └── quiz.schema.json          # Generated from the Zod schema
├── examples/
│   ├── quiz.config.json
│   ├── quizzes/                 # Showcase quizzes (.json + .md) and media
│   └── styles/custom.css
├── scripts/
│   ├── build-docs.ts            # Renders the docs site from Markdown
│   ├── copy-lib-styles.mjs
│   ├── serve-static.mjs
│   └── test-package.mjs
├── src/
│   ├── cli/
│   │   ├── index.ts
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
│   │   ├── index.ts
│   │   ├── config.ts
│   │   ├── compiled.ts
│   │   ├── quiz.ts
│   │   ├── questions.ts
│   │   └── export-json-schema.ts
│   ├── parsers/
│   │   ├── index.ts
│   │   ├── diagnostics.ts
│   │   ├── schema-diagnostics.ts
│   │   ├── json.ts
│   │   ├── markdown.ts
│   │   ├── import.ts
│   │   └── serializer.ts
│   ├── content/
│   │   ├── index.ts
│   │   ├── compiler.ts
│   │   ├── sanitize.ts
│   │   ├── tables.ts
│   │   └── assets.ts
│   ├── engine/
│   │   ├── index.ts
│   │   ├── shuffle.ts
│   │   ├── session.ts
│   │   └── grading/
│   │       ├── index.ts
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
│   │   ├── srs.ts
│   │   ├── share.ts
│   │   ├── storage.ts
│   │   ├── useColorScheme.ts
│   │   ├── format.ts            # Number formatting and capitalization for display
│   │   ├── hooks/
│   │   │   └── useMediaQuery.ts
│   │   ├── entries/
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
│   │   │   ├── Modal.tsx            # Native <dialog> wrapper (settings, confirm, source)
│   │   │   ├── Icon.tsx             # Inline SVG icon set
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
│   │           └── vibrant.css
│   └── generator/
│       ├── index.ts
│       ├── build.ts
│       ├── dev.ts
│       ├── templates.ts
│       └── export.ts
└── tests/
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
│   ├── katex/                    # Self-hosted KaTeX fonts (no external CDN required)
│   └── media/
│       └── <quizSlug>/           # Copied local images, audio, video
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
- **Allowed**: Standard semantic text, GFM tables (plus the build's own `div.wqf-table-scroll` wrapper; no other `div` class survives), lists, blockquotes, KaTeX MathML/HTML classes, KaTeX's inline `<svg>`/`<path>`/`<line>` (geometry attributes only), Shiki `<pre>`/`<code>`/`<span>` styling attributes, `<figure>`, `<figcaption>`, `<img>`, `<audio>`, `<video>`, `<source>` (with `https:`, `http:`, or relative `./`/`../` URLs).
- **Stripped**: `<script>`, `<iframe>`, `<object>`, `<embed>`, `<form>`, inline `on*` event handlers, `javascript:` / `vbscript:` URLs, and arbitrary HTML attributes.
- **Inline styles**: only the declarations KaTeX and Shiki emit are kept (`--shiki-*`, colors, sizes, small offsets, borders, and `position: relative`), so content cannot use `position: fixed`, `z-index`, `transform`, or large offsets to cover the page.

### Build-Time File Safety
Quiz files may come from untrusted sources, so the build never reads or publishes files outside the project:
- Media and per-quiz `customCss` must resolve inside `quizzesDir`; per-quiz and site `customCss` must be `.css` files.
- `wqf build` deletes and recreates `outDir`. It refuses (`E_UNSAFE_OUT_DIR`) when `outDir` is the filesystem root or home directory, contains the working directory, config directory, or `quizzesDir`, or is a non-empty directory not created by an earlier build (marked with a `.wqf-build` file).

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
- Shared result links (`#wqf-result=...`) are encoded client-side, so they can't be verified; the shared view validates the payload's shape and labels it as unverified.
- Because grading is 100% client-side, answer keys are included in the compiled quiz payload; this is an explicit v1 design choice (no server-side anti-cheat).
