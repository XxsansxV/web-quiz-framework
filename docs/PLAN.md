# Implementation Plan & Roadmap

This roadmap breaks `web-quiz-framework` v1 into 7 sequential phases (Phases 0–6). Each phase has concrete deliverables and an explicit verification gate so contributors can validate progress incrementally without drifting from [ARCHITECTURE.md](./ARCHITECTURE.md), [SCHEMA.md](./SCHEMA.md), or [DESIGN.md](./DESIGN.md).

---

## Phase 0: Project Scaffolding & Tooling
**Status:** Complete

### Deliverables
- `package.json` (`"type": "module"`, Node `>= 20`, CLI binary entry `wqf` / `web-quiz`, scripts: `build`, `dev`, `typecheck`, `test`, `lint`).
- `tsconfig.json` (`strict: true`, `noUncheckedIndexedAccess: true`, ESM resolution).
- `vitest.config.ts` and formatter/linter setup.
- `src/schema/config.ts`: `SiteConfig` Zod schema for `quiz.config.json` (`title`, `description`, `quizzesDir`, `outDir`, `basePath`, `theme`, `colorScheme`, `customCss`).
- `.gitignore` ignoring `node_modules/`, `dist/`, coverage, and local build artifacts.

### Verification Gate
- `npm run typecheck` passes cleanly on the empty/scaffolded modules.
- `npm test` runs Vitest with zero configuration errors.

---

## Phase 1: Canonical Schema & Validator CLI
**Status:** Not Started

### Deliverables
- `src/schema/`:
  - `QuizDocument` (`schemaVersion: "1.0"`), `QuizSettings`, `BaseQuestion`, and all 7 question schemas (`single-choice`, `multi-select`, `true-false`, `short-answer`, `long-answer`, `ordering`, `matching`) with `.superRefine()` cross-field checks.
  - `export-json-schema.ts` generating `schemas/quiz.schema.json`.
- `src/parsers/diagnostics.ts` and `src/parsers/json.ts` (JSON parsing with file/path/line diagnostics).
- `src/cli/index.ts` and `src/cli/commands/validate.ts` (`wqf validate <paths...> [--format text|json]`).
- Unit tests in `tests/schema/` and `tests/parsers/json.test.ts` covering valid and invalid payloads for all 7 question types (including variable option counts 2, 3, 4, 5+ for `single-choice` and `multi-select`).

### Verification Gate
- `wqf validate` exits `0` on valid sample JSON quizzes and exits `1` with actionable error diagnostics on invalid fixtures.
- `schemas/quiz.schema.json` regenerates deterministically and matches `src/schema/`.
- `npm test` passes all schema & JSON parser tests.

---

## Phase 2: Markdown Quiz Parser & Converter
**Status:** Not Started

### Deliverables
- `src/parsers/markdown.ts`: `unified` + `remark-parse` + `remark-frontmatter` + `remark-gfm` + `remark-directive` AST parser supporting:
  - YAML frontmatter + optional `intro` Markdown
  - `## Title {#id type=...}` heading attributes
  - Container directives: `:::options`, `:::answers`, `:::sample-answer`, `:::rubric`, `:::keywords`, `:::order`, `:::pairs`, `:::distractors`, `:::hint`, `:::explanation`
  - Line/column diagnostics for malformed frontmatter, missing IDs, unknown types, or invalid directives.
- `src/parsers/serializer.ts`: Bidirectional serialization (`QuizDocument` <-> `.md` / `.json`).
- `src/cli/commands/convert.ts`: `wqf convert <input> --to json|md [-o <output>]`.
- `wqf validate` updated to support `.md` files natively.
- Parity tests in `tests/parsers/markdown.test.ts`.

### Verification Gate
- Equivalent `.md` and `.json` quizzes covering all 7 question types parse to **deeply equal** `QuizDocument` objects.
- `wqf convert` round-trips `.md -> .json -> .md` cleanly and passes `wqf validate` at every step.

---

## Phase 3: Pure Quiz Engine & Grading Logic
**Status:** Not Started

### Deliverables
- `src/engine/shuffle.ts`: Seeded deterministic PRNG (`shuffleQuestions`, `shuffleOptions`, `ordering` non-solution guarantee when `items.length >= 2`, `matching` right-side + distractor shuffle).
- `src/engine/grading/`: Pure grading implementations for all 7 types:
  - `single-choice`, `true-false` (exact match)
  - `multi-select` (`exact` and `partial` formula)
  - `short-answer` (`acceptedAnswers`, `regexPattern`, `caseSensitive`, `trimWhitespace`, `normalizeWhitespace`)
  - `long-answer` (`self-assessment` with `rubric` or 3-tier self-rating, `keyword` weighted matching, word count checks)
  - `ordering` (`exact` and `partial` index matching)
  - `matching` (`exact` and `partial` pair matching with distractors)
- `src/engine/session.ts`: Session state machine supporting `immediate` mode, `deferred` mode, non-destructive mid-quiz mode toggling, score aggregation, pass/fail calculation, and JSON snapshot serialization/restoration.
- Exhaustive unit tests in `tests/engine/`.

### Verification Gate
- 100% pass across all grading edge-case and session state-transition tests in `tests/engine/`.
- Static check confirms zero DOM, Preact, or Node built-in imports inside `src/engine/`.

---

## Phase 4: Rich Content Compiler & Static Site Generator
**Status:** Not Started

### Deliverables
- `src/content/`:
  - `compiler.ts`: `remark-parse` + `remark-gfm` + `remark-math` + `rehype-katex` + `@shikijs/rehype` + `rehype-sanitize`.
  - `sanitize.ts`: Strict allowlist preserving KaTeX, Shiki, GFM tables, and `<img>`/`<audio>`/`<video>` while stripping scripts/handlers/unsafe URIs.
  - `assets.ts`: Relative media discovery, missing-file validation, and URL rewriting to `assets/media/<quizSlug>/`.
- `src/generator/`:
  - `templates.ts`: HTML page shells for catalog and individual quiz pages (embedding `CompiledQuiz` JSON).
  - `build.ts`: Vite client build orchestration, KaTeX asset copying, `catalog.json` emission, duplicate slug checks, `basePath` support.
  - `dev.ts`: Vite dev server with live reload on quiz or CSS changes.
- CLI commands: `wqf build`, `wqf dev`, `wqf init`.
- Integration & security tests in `tests/content/` and `tests/generator/`.

### Verification Gate
- XSS payload fixtures (`<script>`, `onerror=`, `javascript:`) are neutralized in `CompiledQuiz` output.
- `wqf build` produces a valid static `dist/` directory with catalog, all quiz pages, KaTeX assets, and copied media files.

---

## Phase 5: Client Runtime UI, 7 Question Components & Multi-Quiz Index
**Status:** Not Started

### Deliverables
- `src/client/storage.ts`: `localStorage` persistence under `wqf:progress:v1:<quizSlug>` with `contentHash` validation.
- `src/client/components/CatalogApp.tsx`: Search, category/difficulty/tag filtering, progress & best-score badges.
- `src/client/components/QuizApp.tsx` & `ResultsView.tsx`:
  - `paginated` and `scroll` layout modes
  - Header progress bar, question navigator, hint toggle
  - Live `Immediate` / `Deferred` feedback mode toggle
  - Per-question feedback & full review screen with retry support
- `src/client/components/questions/`: All 7 accessible question components (`SingleChoice`, `MultiSelect`, `TrueFalse`, `ShortAnswer`, `LongAnswer`, `Ordering`, `Matching`), including keyboard-accessible ordering controls and self-assessment rubric UI.
- `src/client/components/RichContent.tsx`: Sanitized HTML rendering + code block copy button enhancement.

### Verification Gate
- All 7 question types function end-to-end in both `immediate` and `deferred` modes, including mid-quiz mode switching and `localStorage` reload persistence.
- Keyboard-only navigation works across all 7 question components.

---

## Phase 6: Theming, Built-In Presets, Sample Quizzes & E2E Polish
**Status:** Not Started

### Deliverables
- `src/client/styles/`: `@layer` cascade setup, `--wqf-*` tokens, light/dark color-scheme support, 3 built-in themes (`default`, `minimal`, `vibrant`), and `customCss` override injection into `@layer wqf-overrides`.
- `examples/`: Showcase quizzes in both `.json` and `.md` covering all 7 question types, code blocks, LaTeX math, tables, and media.
- `tests/e2e/`: Playwright end-to-end test suite covering catalog filtering, completing a 7-type quiz in immediate and deferred modes, mid-quiz mode toggle, long-answer self-assessment, theme/dark-mode switching, and keyboard accessibility.
- Final pass keeping `README.md`, `AGENTS.md`, and `docs/*` synchronized with implemented CLI flags and behavior.

### Verification Gate
- Full test suite (`npm run typecheck && npm test && npm run test:e2e`) passes green.
- `wqf build` on `examples/` produces a deployable static site verified in a static preview server.

---

## Explicit v1 Non-Goals (Out of Scope)

To keep v1 focused, reliable, and simple, the following are explicitly deferred beyond v1:
- **Backend / Server-Side Grading**: No user accounts, authentication, server databases, answer hiding from DevTools, or global leaderboards.
- **Plugin Runtime API**: No third-party question-type or theme plugin loader in v1.
- **Visual / WYSIWYG Quiz Editor**: Authoring in v1 is file-based (`.json` and `.md`) with CLI validation.
- **LMS / SCORM / xAPI Export**: Not included in v1.
- **Adaptive / Branching Personality Quizzes**: v1 targets graded assessments only.
