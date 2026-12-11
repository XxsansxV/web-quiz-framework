# Implementation Plan & Roadmap

This roadmap breaks `web-quiz-framework` v1 into seven sequential phases (Phases 0–6). Each phase has concrete deliverables and an explicit verification gate so contributors can validate progress incrementally without drifting from [ARCHITECTURE.md](./ARCHITECTURE.md), [SCHEMA.md](./SCHEMA.md), or [DESIGN.md](./DESIGN.md).

Legend: `- [x]` finished · `- [ ]` unfinished or intentionally not planned.

---

## v1 Phases

### Phase 0: Project Scaffolding & Tooling

- [x] **Package & tooling** - `package.json` (`"type": "module"`, Node `>= 20`, `wqf` / `web-quiz` bins, `build`/`dev`/`typecheck`/`test`/`lint` scripts), `tsconfig.json` (`strict`, `noUncheckedIndexedAccess`, ESM), `vitest.config.ts`, ESLint + Prettier.
- [x] **Site config schema** - `src/schema/config.ts` with the Zod `SiteConfig` for `quiz.config.json`.
- [x] **Repo hygiene** - `.gitignore` for `node_modules/`, `dist/`, coverage, and local build artifacts.
- [x] **Verification gate** - `npm run typecheck` passes on the scaffolded modules and `npm test` runs Vitest with zero configuration errors.

### Phase 1: Canonical Schema & Validator CLI

- [x] **Canonical schema** - `QuizDocument`, `QuizSettings`, `BaseQuestion`, and every question schema with `.superRefine()` cross-field checks in `src/schema/`.
- [x] **JSON Schema export** - `src/schema/export-json-schema.ts` generating `schemas/quiz.schema.json`.
- [x] **Diagnostics & JSON parser** - `src/parsers/diagnostics.ts` and `src/parsers/json.ts` with file/path/line reporting.
- [x] **Validator CLI** - `wqf validate <paths...> [--format text|json]`.
- [x] **Tests** - valid/invalid payloads for every question type, including variable option counts (2, 3, 4, 5+) for `single-choice` and `multi-select`.
- [x] **Verification gate** - `wqf validate` exits `0`/`1` correctly, the JSON Schema regenerates deterministically, and all schema/parser tests pass.

### Phase 2: Markdown Quiz Parser & Converter

- [x] **Markdown parser** - `unified` + `remark-parse` + `remark-frontmatter` + `remark-gfm` + `remark-directive`, covering frontmatter, intro, `## Title {#id type=...}` headings, container directives, and line/column diagnostics.
- [x] **Serializer** - bidirectional `QuizDocument` <-> `.md` / `.json`.
- [x] **Converter CLI** - `wqf convert <input> --to json|md [-o <output>]`.
- [x] **Markdown validation** - `wqf validate` handles `.md` natively.
- [x] **Parity tests** - equivalent `.md` and `.json` quizzes parse to deeply equal documents.
- [x] **Verification gate** - `wqf convert` round-trips cleanly and every intermediate output passes `wqf validate`.

### Phase 3: Pure Quiz Engine & Grading Logic

- [x] **Shuffle & PRNG** - seeded FNV-1a/mulberry32, question/option shuffling, ordering guaranteed not to present the solution, matching right-side shuffling.
- [x] **Grading** - pure graders for every question type.
- [x] **Session state machine** - immediate and deferred modes, non-destructive mid-quiz mode toggling, score aggregation, pass/fail, and snapshot serialization.
- [x] **Exhaustive tests** - grading edge cases and session transitions in `tests/engine/`.
- [x] **Verification gate** - all engine tests pass and a static check confirms zero DOM, Preact, or Node built-in imports inside `src/engine/`.

### Phase 4: Rich Content Compiler & Static Site Generator

- [x] **Rich content compiler** - `remark-gfm` + `remark-math` + `rehype-katex` + `@shikijs/rehype` + `rehype-sanitize` at build time.
- [x] **Sanitization** - strict allowlist preserving KaTeX, Shiki, GFM tables, and safe media while stripping scripts, handlers, and unsafe URLs.
- [x] **Media resolver** - discovers, validates, hashes, and rewrites relative assets.
- [x] **Static generator** - catalog and quiz page templates, `catalog.json`, KaTeX assets, copied media, `basePath` support, duplicate-slug checks.
- [x] **Dev server** - Vite-backed preview with rebuilds and live reload.
- [x] **CLI** - `wqf build`, `wqf dev`, `wqf init`.
- [x] **Integration & security tests** - `tests/content/` and `tests/generator/`.
- [x] **Verification gate** - XSS fixtures are neutralized and `wqf build` produces a valid static `dist/`.

### Phase 5: Client Runtime UI, Question Components & Multi-Quiz Index

- [x] **Persistence** - `localStorage` under `wqf:progress:v1:<quizSlug>` with `contentHash` validation.
- [x] **Catalog app** - search, filters, progress and best-score badges.
- [x] **Quiz runner** - paginated and scroll layouts, progress, navigator, hint toggle, live feedback-mode switching, per-question feedback, results and review, retry.
- [x] **Question components** - all question types, including keyboard-accessible ordering controls and the self-assessment rubric UI.
- [x] **Rich content rendering** - sanitized HTML plus the code copy-button enhancement.
- [x] **Verification gate** - every question type works in both feedback modes, mid-quiz switching and reload persistence work, and keyboard-only navigation is covered.

### Phase 6: Theming, Presets, Examples & E2E Polish

- [x] **Styles & themes** - the `@layer` cascade, `--wqf-*` tokens, light/dark support, `default`/`minimal`/`vibrant` presets, and `customCss` override injection.
- [x] **Examples** - showcase quizzes in `.json` and `.md` covering every question type, code, math, tables, and media.
- [x] **End-to-end suite** - Playwright coverage of catalog filtering, both feedback modes, mode switching, self-assessment, theming, and keyboard accessibility.
- [x] **Docs sync** - README, AGENTS, and `docs/*` kept aligned with the implementation.
- [x] **Verification gate** - `typecheck`, unit, and E2E suites are green and the examples build into a deployable static site.

---

## Explicit v1 Non-Goals

Intentionally out of scope, kept here as unchecked items for reference (not pending work):

- [ ] **Backend / server-side grading** - no accounts, auth, server databases, hidden answer keys, or global leaderboards.
- [ ] **Plugin runtime API** - no third-party question-type or theme loader.
- [ ] **Visual / WYSIWYG editor** - authoring stays file-based with CLI validation.
- [ ] **LMS integration / tracking** - QTI 2.1 and SCORM 1.2 packages can be exported, but xAPI, completion reporting, and server-side grading are not included.
- [ ] **Adaptive / branching quizzes** - the framework targets graded assessments.

---

## Post-v1 Work (Reference)

Tracked after the v1 phases completed. Every item recorded below is complete unless noted otherwise.

### Documentation Improvements

- [x] **Content accuracy** - `ARCHITECTURE.md`'s module tree matches the source tree and `DESIGN.md` covers pools, exam timers, flashcards, print mode, and the source viewer.
- [x] **Docs site UX** - heading anchors, a per-page table of contents, previous/next links, search, and code copy buttons.
- [x] **Authoring/tutorial content** - `TUTORIAL.md`, `FAQ.md`, and worked examples.
- [x] **API reference** - generated TypeDoc reference for the client, engine, and schema entry points (`npm run build:api`).
- [x] **Docs consistency pass** - README, AGENTS, CONTRIBUTING, and `docs/*` re-checked against the source (settings dialog, flashcard entry points, all 9 types in Markdown docs, file tree, diagnostics format, Markdown-only field limits).
- [x] **Docs navigation cleanup** - short labels via `NAV_LABELS` (`Home`, `Tutorial`, `Guide`, `LLM prompting`, `FAQ`, `Schema`, `Design`, `Architecture`, `Plan`, `Agents`, `Contributing`) grouped under *Getting started*, *Authoring*, *Internals*, and *Project*; active highlighting, global search, and the mobile layout still work.

### Site Polish

- [x] **Footer customization** - the default footer reads `Built with web-quiz-framework <version>` and links to the repository. `footerLink: false` drops the link, `footerText` replaces the sentence, and `footerLinks` adds text/icon links (`icon`: `github`, `npm`, or `link`). The footer is pinned to the bottom of short pages.

### Embedding API

- [x] **`getResult()` / `hasResult()`** - `getResult(id)` is `undefined` until a question is checked; `hasResult(id)` and `isLocked(id)` expose that state. `score.results` is the aggregate that always includes every presented question.
- [x] **Per-instance storage** - `useQuiz` accepts a `storageKey` so multiple instances of one quiz persist independently; `persist` still defaults to `true`.
- [x] **Batteries-included player** - `QuizPlayer` renders a compact one-question-at-a-time player with feedback, navigation, retry, and `onComplete`, while `QuestionView` and friends stay available for custom UIs.
- [x] **Embed coverage in `test:package`** - the packed tarball is installed in a consumer, `QuizProvider` + `QuestionView` are server-rendered, `styles.css` is checked, and the result semantics are asserted.

### Accessibility

- [x] **Cloze accessible names** - each blank input is labelled `Blank N: <blank id>`.
- [x] **Resume labeling** - saved progress shows **Resume test** plus **Start over** instead of silently resuming.

### Authoring / DX

- [x] **`wqf init` scaffold** - generates a `package.json` with a pinned devDependency, `dev`/`build`/`validate` scripts, and a `.gitignore` for `dist/`.
- [x] **Per-quiz `customCss` scope** - documented as applying to the quiz page, not the catalog card.
- [x] **Per-quiz `colorScheme`** - `settings.colorScheme` overrides the site scheme for one quiz.
- [x] **Multiple `customCss` files** - site and per-quiz `customCss` accept a string or an ordered array concatenated inside `@layer wqf-overrides`.

### Mobile

Quiz framework first, docs site last.

- [x] **Hover rules** - `:hover` styles gated behind `@media (hover: hover) and (pointer: fine)`; `:active`/`:focus-visible` feedback kept for touch.
- [x] **Scroll on question change** - the newly shown card scrolls into view for previous/next, navigator jumps, and layout switches.
- [x] **Ordering drag on touch** - pointer-events dragging for mouse/touch/pen, with the up/down buttons kept for accessibility.
- [x] **Matching on mobile** - an accordion showing one left item at a time with its right-side options underneath.
- [x] **Settings** - a native `<dialog>` modal (bottom sheet on mobile) with confirmed “Clear this quiz's data” and “Clear all local data” actions.
- [x] **Flashcards entry** - available on the intro and results screens, removed from the answering sidebar.
- [x] **Docs mobile nav** - sticky top bar with a hamburger disclosure for search, grouped nav, and the ToC.
- [x] **Docs desktop sidebar** - collapse toggle, expanded on first visit, state persisted in `localStorage`.
