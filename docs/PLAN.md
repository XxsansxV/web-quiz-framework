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

---

## Audit Findings (2026-12-11)

Found in a full review of the code at `783529f`. Each item lists where the problem is, what goes wrong, and a suggested fix. They are ordered by severity within each group. Items marked _confirmed_ were reproduced; _suspected_ ones still need a repro. Tick an item once it is fixed, tested, and documented.

### Security

- [x] **S1. Media paths can publish any file on the build machine** (high, _confirmed_) - `src/content/assets.ts:37` resolves `src` with `path.resolve()` and copies whatever it points at. `![x](/etc/passwd)`, `![x](../../../.ssh/id_rsa)` or `<img src="/home/me/.env">` in a quiz copies that file into `dist/assets/media/` and publishes it. Quizzes may come from LLMs or outside contributors, so this is the most serious finding. **Fix:** URL-decode the path, resolve it, then reject it unless `relative(root, absolute)` stays inside the quiz's directory (or `quizzesDir`) and doesn't start with `..` or an absolute path. Treat a leading `/` as an error instead of a filesystem path. Allow only media extensions (`png jpg jpeg gif webp avif svg mp3 ogg wav m4a mp4 webm`). Report a new `E_MEDIA_OUTSIDE_ROOT` diagnostic, with traversal tests.
- [x] **S2. Building can delete the project** (high, data loss, _confirmed by reading_) - `src/generator/build.ts:535` runs `rmSync(outDir, { recursive: true, force: true })` with no checks. `wqf build -o .`, `-o ..`, `"outDir": "./"`, or an `outDir` set to the home directory deletes the quizzes, config and anything else there. **Fix:** refuse (`E_UNSAFE_OUT_DIR`) when `outDir` is the filesystem root or home directory, or when it equals or contains `cwd`, the config directory, or `quizzesDir`. Also write a `.wqf-build` marker into `outDir`, and only delete a non-empty `outDir` that already has the marker.
- [x] **S3. Per-quiz `customCss` can publish files outside the quiz folder** (medium) - `src/generator/build.ts:504` resolves the quiz's `customCss` against the quiz file and inlines any file it can read into a public stylesheet (for example `customCss: ../../.env`). **Fix:** apply the S1 rule (the path must stay inside the quiz's directory or `quizzesDir`) and require a `.css` extension. Site-level `customCss` comes from the trusted config, but the `.css` check is cheap there too.
- [x] **S4. Quiz content can use any inline style** (medium-low) - `SAFE_STYLE` in `src/content/sanitize.ts:9` allows any CSS property in `style` on `span`/`pre`/`code`. Content can therefore use `position:fixed; inset:0; z-index:...` to cover the page with a fake UI, such as a fake "correct" banner or a misleading link. **Fix:** allow only the properties KaTeX and Shiki actually emit: `--shiki-*` variables, `color`, `background-color`, `height`, `width`, `vertical-align`, `margin-*`, `top`, `left`, `border-*`, `min-width`, and `position` only when its value is `relative`. Check them per declaration, not with one regex.
- [x] **S5. Shared result links can be forged, and a broken link crashes the page** (low) - `src/client/share.ts:42` checks the top-level fields but not each entry in `results`. Anyone can write a link that shows "100%, Passed" on the site's own domain, and a link with `results: [null]` throws during rendering, leaving a blank page. Without a backend these links can't be verified (expected in v1), but the UI presents them as fact. **Fix:** check every entry (`id` is a string, `status` is a valid grade status, the numbers are finite) and fall back to the normal quiz on failure. Label the shared view "Unverified result: anyone with a link can create one."
- [x] **S6. Footer config is inserted unescaped** (low) - `src/generator/templates.ts:169` inserts `footerText` as raw HTML although the docs call it a "sentence", and `footerLinks[].href` accepts `javascript:`. Only the site owner controls these, so it isn't exploitable by learners, but it is surprising. **Fix:** escape `footerText` (or document that it accepts HTML, as `analyticsSnippet` does), and limit `href` to `http(s):`, `mailto:` and relative URLs in the Zod config schema.
- [x] **S7. CSV exports allow formula injection** (low) - `csvField` in `src/generator/export.ts:23` and `src/client/storage.ts:290` doesn't neutralize cells that start with `=`, `+`, `-` or `@`, and doesn't quote `\r`. A spreadsheet can run a prompt such as `=HYPERLINK(...)` when the file is opened. **Fix:** prefix those cells with `'`, quote any field containing `\r`, and share one helper between the two exports.
- [x] **S8. Vulnerable dependencies** (low) - `npm audit`: `katex` < 0.19 ([GHSA-238p-pmpm-9mq7](https://github.com/advisories/GHSA-238p-pmpm-9mq7), via `rehype-katex`/`remark-math`; it runs only at build time and needs an existing prototype-pollution bug), plus `typedoc`'s `minimatch` (dev-only, moderate). **Fix:** try `katex@0.19` with the math fixtures and the visual e2e tests, then upgrade `typedoc`. **Done (2026-12-11):** `katex` is now `^0.19.1`, with an npm `overrides` entry so `rehype-katex` and `remark-math` use it too (unit, build, and visual e2e tests pass). **Still open:** `typedoc` 0.28.20 (latest) needs `minimatch` 10, and forcing 11 breaks it (`mini.matchOne is not a function`). It's dev-only and only reads globs from `typedoc.json`, so wait for a typedoc release.
- [x] **S9. Release workflow hardening** (low) - `.github/workflows/release.yml` pins actions by tag rather than commit SHA, and dependency install scripts in `npm ci` run with `contents: write` and `id-token: write`. **Fix:** pin action SHAs (Dependabot already updates actions), run `npm ci --ignore-scripts` where possible, and narrow write permissions to the publish and release steps.

### Bugs

- [x] **B13. KaTeX's SVG drawings are stripped** (medium, _confirmed_; found while fixing S4) - the sanitizer didn't allow `svg`, so square-root signs, wide accents (`\widehat`), and stretchy arrows (`\xrightarrow`) were missing from rendered math. **Fix:** allow `svg`, `path`, and `line` with geometry attributes only (`width`, `height`, `viewBox`, `preserveAspectRatio`, `d`, `x1`-`y2`, `stroke-width`).

- [x] **B1. A code fence with an unknown language breaks the build** (medium, _confirmed_) - `collectCodeLanguages` (`src/content/compiler.ts:94`) passes every fence language to Shiki, which throws `Language "foo" is not included`. `wqf build` then fails with `E_RICH_CONTENT` even though `wqf validate` passes. **Fix:** filter languages against Shiki's `bundledLanguages` and aliases, and render unknown ones as `text` with a warning (`W_UNKNOWN_CODE_LANGUAGE`).
- [x] **B2. Cloze prompts are split before Markdown is compiled** (medium, _confirmed_) - `src/content/compiler.ts:229` splits the prompt on `{{id}}` and compiles each piece separately. Formatting that spans a blank breaks (`**The {{x}} port**` renders literal `**`), a `{{x}}` inside code is still treated as a blank, and multi-paragraph prompts collapse onto one line. **Fix:** compile the whole prompt once. A small remark plugin should replace markers in text nodes only (skipping `code`/`inlineCode`) with a placeholder element such as `<span data-wqf-blank="x">`, allowed through sanitizing. The client then renders inputs at those placeholders. Validation should find markers the same way.
- [x] **B3. Media files with spaces in their names aren't found** (medium, _confirmed_) - Markdown encodes `![x](<./my image.png>)` as `./my%20image.png`, and `src/content/assets.ts` looks for that encoded path on disk, so the build fails with `E_MEDIA_NOT_FOUND`. **Fix:** `decodeURIComponent` the path before resolving it (part of S1).
- [x] **B4. Running `wqf dev` leaves a dev-only script in `dist/`** (medium) - `wqf dev` builds into the same `outDir` as `wqf build`, with the live-reload script added. Deploying `dist/` after a dev session publishes pages that keep retrying `/__wqf_reload`. **Fix:** build dev output into a separate directory (e.g. `node_modules/.wqf/dev` or a temp folder), so `dist/` only ever contains production builds.
- [x] **B5. `wqf dev` with a non-root `basePath` probably 404s** (medium, _suspected_; fixed without a repro, now covered by a test) - pages request `/<basePath>/assets/...`, but the Vite preview server in `src/generator/dev.ts` serves from `/` without a `base`. **Fix:** force `basePath: "/"` for dev builds (dev output is local only), or pass the same `base` to `vite.preview`. Add an e2e test.
- [x] **B6. Site data collides between sites on the same origin** (medium) - `localStorage` keys (`src/client/storage.ts:12`) are only `wqf:...:<slug>`. Two wqf sites on one origin (e.g. `user.github.io/site-a/` and `/site-b/`) share progress for quizzes with the same slug, and **Clear all local data** on one site wipes the other. **Fix:** add a site namespace (from `basePath`, or a hash of title and base) to the key prefix, and migrate existing un-namespaced keys on first load.
- [x] **B7. Edits made during a dev rebuild are lost** (low, _confirmed by reading_) - `src/generator/dev.ts:69` returns early while a build is running, so a save that lands mid-build never triggers a rebuild. **Fix:** set a `pending` flag and run one more build after the current one finishes.
- [x] **B8. The dev watcher misses media and out-of-tree quizzes** (low) - the watcher (`src/generator/dev.ts:92`) only rebuilds for `json|md|css|tsx?|html` changes under `cwd`. Editing an image, or a quiz whose `quizzesDir` sits outside `cwd`, doesn't reload. **Fix:** add the media extensions, and watch the config directory and `quizzesDir` explicitly.
- [x] **B9. Markdown regex flags are silently dropped** (low, _confirmed by reading_) - `src/parsers/markdown.ts:355` accepts `/pattern/flags` but keeps only the pattern, so `/^abc$/m` quietly loses `m`. **Fix:** report `E_UNSUPPORTED_REGEX_FLAGS` for anything except `i` (which `caseSensitive` already covers), and document that flags aren't supported.
- [x] **B10. Short-answer regexes match anywhere in the answer** (low, spec pitfall) - grading uses `RegExp.test`, so the pattern `443` also accepts `14435`. The spec describes this behavior, but authors (and LLMs) usually expect a full match. **Fix:** don't change behavior. Show `^...$` in SCHEMA.md and LLM.md examples, and have `wqf validate` warn (`W_UNANCHORED_REGEX`) when a pattern lacks `^` or `$`.
- [x] **B11. Separator characters in Markdown lists break round-trips** (low) - cloze answers containing `,` are split, matching pairs containing `::` are split, and a keyword that ends in parentheses (`f(x)`) is read as settings. `wqf convert --to md` writes these values as-is, so converting back changes the quiz. **Fix:** support escapes (`\,` and `\::`) in the parser, have the serializer write them, and treat a keyword's trailing group as settings only when it contains known keys (as cloze blanks already do).
- [x] **B12. QTI export loses data** (low) - `src/generator/export.ts:88` always writes `shuffle="false"`, ignoring `shuffleOptions`. Identifiers can be invalid QTI names (question ids starting with a digit, arbitrary option ids). Prompts are exported as raw Markdown, and short-answer regexes, cloze and matching become ungraded free-text items. **Fix:** pass the quiz settings into `renderQtiItem`, prefix identifiers (`Q_`, `O_`) with a reverse map, export compiled HTML for prompts, and document what can't be converted in GUIDE.md.
