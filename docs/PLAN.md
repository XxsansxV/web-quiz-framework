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
**Status:** Complete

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
**Status:** Complete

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
**Status:** Complete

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
**Status:** Complete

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
**Status:** Complete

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
**Status:** Complete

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
- **LMS Integration / Tracking**: Basic QTI 2.1 and SCORM 1.2 content packages can be exported, but LMS completion tracking, xAPI, and server-side grading are not included.
- **Adaptive / Branching Personality Quizzes**: v1 targets graded assessments only.

---

## Post-v1 Backlog (Reference)

Tracked after the v1 phases completed; nothing here is committed to a release.

### Documentation Improvements

1. **Content accuracy** - sync `docs/ARCHITECTURE.md`'s module tree with the current source tree (e.g. `useQuiz`, `QuizProvider`, `i18n`, `srs`, `share`, `FlashcardApp`, `SharedResultView`, `generator/export`, `parsers/import`, `scripts/`, `.github/`) and refresh `docs/DESIGN.md` sections that predate question pools, exam timers, flashcards, print mode, and the source viewer.
2. **Docs site UX** - heading anchors, a per-page table of contents, previous/next links, search, and copy buttons on code blocks.
3. **Authoring/tutorial content** - a from-zero tutorial, an FAQ, and more worked examples.
4. **API reference** - a generated reference for the client, engine, and schema exports.
5. **Docs navigation cleanup**:
   - The sidebar uses short explicit labels via a `NAV_LABELS` map in `scripts/build-docs.ts` (`Home`, `Tutorial`, `Guide`, `LLM prompting`, `FAQ`, `Schema`, `Design`, `Architecture`, `Plan`, `Agents`, `Contributing`); the full H1 stays on the page and as a link tooltip.
   - Pages are grouped under curated, non-collapsible category headings: *Getting started* (Home, Tutorial), *Authoring* (Guide, LLM prompting, FAQ, Schema), *Internals* (Architecture, Design), *Project* (Plan, Agents, Contributing). Unlisted docs fall into an *Other* group.
   - Active-page highlighting, global search, and the mobile layout are unchanged.

### Site Polish

- **Footer customization** (implemented): the default footer reads `Built with web-quiz-framework <version>` and links to the repository. `footerLink: false` drops the link, `footerText` replaces the sentence, and `footerLinks` adds text/icon links (`icon`: `github`, `npm`, or `link`). The footer is pinned to the bottom of the viewport on short pages.

### Embedding API

1. **`getResult()` / `hasResult()`** (implemented): `getResult(id)` is `undefined` until a question is checked; `hasResult(id)` and `isLocked(id)` expose that state explicitly. `score.results` is the aggregate that always includes every presented question. Covered by unit tests and the packed-package fixture.
2. **Per-instance storage** (implemented): `useQuiz` accepts a `storageKey` so multiple instances of the same quiz can persist independently. `persist` still defaults to `true`; pass `false` for stateless embeds.
3. **Batteries-included player** (implemented): `QuizPlayer` renders a compact one-question-at-a-time player with feedback, navigation, retry, and `onComplete`; `QuestionView` and the rest remain exported for custom UIs.
4. **Embed coverage in `test:package`** (implemented): the packed tarball is installed in a consumer, `QuizProvider` + `QuestionView` are server-rendered, `styles.css` is checked, and `isLocked`/`getResult`/`hasResult` semantics are asserted.

### Accessibility

5. **Cloze accessible names** (implemented): each blank input is labelled `Blank N: <blank id>` (e.g. "Blank 1: stdout"), so screen-reader users hear the semantic id rather than just a number.
6. **Resume labeling** (implemented): when saved progress exists, the intro offers **Resume test** plus a **Start over** action instead of silently resuming behind a "Start test" button.

### Authoring / DX

7. **`wqf init` scaffold** (implemented): also generates a `package.json` with a pinned `web-quiz-framework` devDependency, `dev`/`build`/`validate` scripts, and a `.gitignore` for `dist/`.
8. **Per-quiz `customCss` scope** (documented): it styles the quiz page, not the quiz's catalog card.
9. **Per-quiz `colorScheme`** (implemented): `settings.colorScheme` overrides the site scheme for one quiz.
10. **Multiple `customCss` files** (implemented): the site and per-quiz `customCss` accept a string or an ordered array, concatenated in order inside `@layer wqf-overrides`.

### Mobile

Priority: quiz framework first, docs site last.

**Quiz framework**
- **Hover rules**: wrap `:hover` styles in `@media (hover: hover) and (pointer: fine)`; keep and strengthen `:active` and `:focus-visible` feedback for touch.
- **Scroll on question change**: scroll the newly shown question card into view (`scrollIntoView` + `scroll-margin-top`) for previous/next, navigator jumps, and layout switches (option 3C).
- **Ordering drag on touch**: replace HTML5 drag-and-drop with pointer-events dragging (mouse/touch/pen), keeping the up/down buttons for accessibility (option 4A).
- **Matching on mobile**: switch to an accordion - one left item at a time with its right-side options directly underneath (option 5A).
- **Settings**: convert the popover into a native `<dialog>` modal (bottom sheet on mobile) with a backdrop and scrollable sections (option 6B); include confirmed "Clear this quiz's data" and "Clear all local data" actions.
- **Flashcards entry**: keep on the intro and results screens; remove it from the answering sidebar.

**Docs site**
- **Mobile nav**: sticky top bar with a hamburger toggling a slide-down disclosure containing search, the grouped page nav, and the ToC (option 1A).
- **Desktop sidebar**: add a collapse toggle, expanded by default on first visit, with the collapsed state persisted in `localStorage`.
