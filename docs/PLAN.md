# Implementation Plan & Roadmap

This roadmap records `web-quiz-framework` v1 in seven sequential phases (Phases 0–6), followed by post-v1 work, audits, pre-1.0 checklists, and the v2 Roadmap (Phases 7–10). Each phase has concrete deliverables and an explicit verification gate so contributors can validate progress incrementally without drifting from [ARCHITECTURE.md](./ARCHITECTURE.md), [SCHEMA.md](./SCHEMA.md), or [DESIGN.md](./DESIGN.md).

Legend: `- [x]` finished · `- [ ]` unfinished or intentionally not planned.

---

## v1 Phases

### Phase 0: Project Scaffolding & Tooling

- [x] **Package & tooling** - `package.json` (`"type": "module"`, Node `>= 22`, `wqf` / `web-quiz` bins, `build`/`dev`/`typecheck`/`test`/`lint` scripts), `tsconfig.json` (`strict`, `noUncheckedIndexedAccess`, ESM), `vitest.config.ts`, ESLint + Prettier.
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

- [ ] **Backend / server-side grading** - no accounts, auth, server databases, hidden answer keys, or global leaderboards. _Planned for v2 as an optional protected mode with a reference grading server (see the v2 Roadmap, Phase 10); static sites stay server-free._
- [ ] **Plugin runtime API** - no third-party question-type or theme loader. _Planned for v2 as build-time plugins (Phase 9); there will still be no loader in the browser._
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

## UI/UX Review (2026-12-11)

A review of the default UI at `7db429f`, done by building a fixture site and using it in Chromium (Playwright) with screenshots. The fixture site has the two showcase quizzes, four short catalog quizzes, a timed exam (deferred feedback, scroll layout, self-assessed essay), and a 25-question stress quiz (long titles, an image, a wide table, a long code line, unbreakable words). It was checked at 375px, 820px, and 1366px wide, in light and dark, with the `default`, `minimal`, and `vibrant` themes. It covered:

- the catalog (filters, empty search), the intro, and every question type, before and after checking;
- hints, settings, the self-review step, results and review, the shared-result view, and flashcards;
- print and keyboard focus.

The example's `custom.css` was left out so this is the true default look. The stylesheets (`src/client/styles/`) were also read in full.

Findings are grouped in priority order: **layout**, then **usability**, then **visual design**, then **stylesheet architecture**. Severity: high = broken or misleading for many learners, medium = clear friction, low = polish. Each item gives the screen(s), what happens, and a proposed fix. The end of this section has the proposed target layout, the DESIGN.md changes the fixes need, and a suggested order. Tick an item once it is fixed, tested, and documented.

### Layout

- [x] **L1. Rich prompts break out of the question card** (high, _confirmed_) - every question puts its prompt inside a `<fieldset>`'s `<legend>` (`.wqf-question__prompt`). A legend sizes to its content, so images, tables, and code blocks ignore the card width. On the stress quiz the page scrolls sideways by 406px on desktop and 1226px on mobile, and the image, table, and code run past the card edge. Code blocks in normal prompts are also shrink-wrapped to their text instead of filling the prompt width. **Fix:** render the prompt in a normal `<div id=...>` and label the group with `aria-labelledby` on the fieldset (or `role="group"`), keeping a visually hidden legend only if needed. Add an e2e check that `scrollWidth === clientWidth` at 375px for every question of a stress fixture.
- [x] **L2. Long words and URLs overflow** (high, _confirmed_) - an unbroken word in an option runs past its card. Nothing sets `overflow-wrap`. **Fix:** `overflow-wrap: anywhere` on `.wqf-rich`, option labels, card titles, and the top-bar title (it already truncates), and `min-width: 0` on flex children that hold rich text.
- [x] **L3. No way forward on the last question** (high, _confirmed_) - in paginated mode, **Next question** is disabled on the last question and the only way to finish is the sidebar button. On mobile that's below the question, the navigator, and the progress bar. **Fix:** on the last question, the action bar's primary button becomes **Finish** / **Submit** (opening the confirmation from U1). Keep a Finish action in the navigator panel too.
- [x] **L4. Mobile has no progress above the fold** (medium, _confirmed_) - below 900px the sidebar (navigator, progress, Finish) moves under the question, so a phone shows no "question 3 of 9" or progress until you scroll past the card. **Fix:** a compact progress strip in the sticky top bar (`3 / 9` and a thin bar), and the navigator in a **Questions** disclosure or bottom sheet. Keep the sidebar only at ≥ 1100px, where there's room. See the target layout below.
- [x] **L5. Page widths don't line up** (medium) - the catalog is 72rem, the quiz page 64rem, and the intro card and flashcards 42rem. `--wqf-max-width: 48rem` is overridden everywhere, so the token does nothing. The intro sits as a narrow card under a 64rem top bar, and question cards are about 44rem plus a 15rem sidebar. **Fix:** two width tokens (`--wqf-width-page` for page chrome, `--wqf-width-reading` ≈ 44rem for question text), used consistently. The top bar should follow the page width.
- [x] **L6. Scroll layout: question cards touch** (medium, _confirmed_) - `.wqf-question-list` has no gap, so the cards stack edge to edge with a double border. **Fix:** `display: flex; flex-direction: column; gap: 1rem` (as `.wqf-results__review` already does).
- [x] **L7. Self-review nests two cards per question** (medium, _confirmed_) - `QuizApp` wraps each `renderQuestion` (already an `<article class="wqf-question-card">` with its own heading) in a second card and heading. "Question 5" appears twice and the outer heading is hardcoded English. **Fix:** render the question card directly, with no wrapper. Show the textarea as a read-only response (not an editable-looking field) next to the sample answer and rubric.
- [x] **L8. Too much padding on phones** (medium) - the page's 1.5rem padding, the card's 1.25rem padding, and 2px borders leave about 280px of a 375px screen for content. **Fix:** fluid padding (`padding-inline: clamp(0.75rem, 4vw, 1.5rem)`), and below 480px cards use 1rem padding.
- [x] **L9. The code Copy button covers code** (medium, _confirmed_) - the absolutely positioned **Copy** button sits on the first line, so long lines run under it. **Fix:** reserve space (`padding-right` on `pre` when it has a copy button), or put the button in a small header bar above the code with the language name.
- [x] **L10. Tables lose semantics and spacing** (low) - `.wqf-rich table { display: block }` makes the table scrollable, but Safari/VoiceOver then stops announcing it as a table. Tables also have no bottom margin, so the next element touches them (intro screen). **Fix:** wrap each table at compile time in `<div class="wqf-table-scroll">` (rehype step in `src/content`, which needs a sanitize allowlist entry), keep `display: table`, and add `margin: 0 0 0.75em`.
- [x] **L11. Catalog cards vary in height and grow when opened** (medium) - a long description makes one card much taller than its row, and opening **View source** inside a card stretches it. **Fix:** clamp descriptions to three lines (`line-clamp`, full text in the intro), and move **View source** out of the card body (a footer link to the raw file, or a small menu).
- [x] **L12. Catalog header and filters are loose** (low) - the logo is stacked above the title, the settings gear floats alone at the far right, and the search sits in a big bordered panel with filters hidden behind a disclosure, though they're only three selects. **Fix:** one header row (logo, title and description, Settings), and a toolbar with the search plus the three selects inline at ≥ 640px (a disclosure only on phones).
- [x] **L13. Matching cards squeeze their text** (low, _confirmed_) - in the two-column layout each left card puts its label and its "Not matched" / assigned text side by side, so `wqf validate` wraps one word per line. The clear (✕) button hangs off the corner and overlaps the next card. **Fix:** show the assigned match on a second line in the card, and put the clear button inside the card.
- [x] **L14. Long-answer rubric is unstyled** (low) - the rubric uses the browser's default fieldset and legend, and each "+2 pts" wraps under its criterion instead of aligning right. **Fix:** a grid row per criterion (`checkbox | criterion | points`) and a styled legend like the settings groups.
- [x] **L15. Results and the shared view are very long** (low) - on mobile, results run about 4700px: every question gets a full review card, including correct ones. Summary actions stack at different widths. The shared view uses a full card per one-line row. **Fix:** collapsible review items (incorrect, partial, and unanswered open; correct closed), full-width stacked actions on phones, and a compact table for the shared view.
- [x] **L16. Settings content is cut off** (low, _confirmed_) - the dialog and the mobile bottom sheet cut off **Saved data** mid-sentence with no hint that it scrolls. **Fix:** a sticky header with a scroll shadow, the sheet sized up to `90dvh`, and the destructive data actions in their own clearly separated section.
- [x] **L17. True/False radios and labels don't line up** (low) - the label is centered across the wide button while the radio stays at the left edge. **Fix:** start-align both, or hide the radio in the pill style and show selection with the pill's border and fill.

### Usability

- [x] **U1. Finish has no confirmation** (high, _confirmed_) - **Finish & view results** / **Submit quiz** ends the attempt at once, even with unanswered questions. It's a full-width primary button from the first question (two primaries on screen with **Next**). **Fix:** confirm when anything is unanswered or unchecked ("3 questions are unanswered. Finish anyway?", listing them). Make it a secondary button until the last question or until everything is answered.
- [x] **U2. Focus and scroll are lost when the screen changes** (high, _confirmed_) - after finishing, the page stays scrolled (590px down on mobile) and focus falls to `<body>`. Screen-reader and keyboard users lose their place. This applies to every stage change (intro → questions → self-review → results → flashcards). **Fix:** on each stage change, scroll to the top and focus the new screen's heading (`tabindex="-1"`). DESIGN.md already says focus starts on the first control when a question is shown; extend that rule to stage changes.
- [x] **U3. Feedback relies on color, and missed answers look like correct picks** (high, _confirmed_) - graded options, ordering items, and matching pairs differ only by green or red fill. On multi-select, a correct option you picked and one you missed are the same green. **Fix:** a status icon and short text on each graded row ("Your answer ✓", "Correct answer", "Missed", "Your answer ✗"). A distinct missed style (dashed green border, no fill). Matching text for screen readers.
- [x] **U4. Graded answers are faded out** (high, _confirmed_) - locked questions use the disabled style (`opacity: 0.5`), so the result the learner most needs to read (matching pairs, ordering, the chosen option) is washed out. Drag handles, arrow buttons, and ✕ clear buttons stay visible after grading. **Fix:** separate "locked" from "disabled". Locked keeps full contrast, hides controls that only matter while editing, and uses `cursor: default`.
- [x] **U5. Ordering and matching never show the right answer** (medium, _confirmed_) - after checking, wrong items are red, but the correct order and correct matches appear only on the results screen. **Fix:** when `showCorrectAnswer` is true, show the correct position on each ordering item ("should be #2") and the correct match on each wrong pair.
- [x] **U6. Button priority is backwards** (medium) - **Next question** is primary while **Check answer** (the action that matters on an unanswered question) is secondary. The catalog shows a primary **Start quiz** on every card, results show two primaries after **Copy share link** turns into "Link copied", and the Settings close button is styled red like a destructive action. **Fix:** one primary per area. In a question, **Check answer** is primary until checked, then **Next** becomes primary. In the catalog, make the whole card a link with a secondary Start. The "copied" state stays secondary, and Close is a neutral icon button.
- [x] **U7. Disabled buttons with no explanation** (medium, _confirmed_) - ordering's **Check answer** stays disabled until an item is moved. **Finalize score** (self-review) stays disabled until a rubric box is touched: a learner who earned zero must check and uncheck a box to continue. **Reveal sample answer** is disabled until text is typed. None say why. **Fix:** ordering counts the shown order as an answer, so Check works immediately. Self-review gets an explicit "None of these" choice. Each disabled button gets helper text linked with `aria-describedby`.
- [x] **U8. Word count shows an error before typing** (medium, _confirmed_) - with `minWords`, the counter shows "0 words (min 5)" in bold red before the learner types anything. **Fix:** neutral until the field loses focus or a check or reveal is attempted.
- [x] **U9. Ordering keyboard instructions are confusing** (medium) - the instruction says "↑/↓ to focus items and ←/→ to reorder", but the buttons are ↑/↓ arrows and the list is vertical. **Fix:** `Alt`+`↑`/`↓` (or `Ctrl`+`↑`/`↓`) to move, plain `↑`/`↓` to focus, and update the instruction to match the visible buttons. Needs a DESIGN.md change (section 2).
- [x] **U10. Mobile matching instructions and navigation don't fit** (medium, _confirmed_) - the 640px accordion still says "Select an item on the left, then choose its match on the right", and puts **Previous item / Next item** directly above **Previous / Next question**, which look almost the same. **Fix:** instructions per layout. On phones, use one native `<select>` per left item (each lists the right-side options). It's simpler, fully keyboard and screen-reader friendly, and removes the second pagination level.
- [x] **U11. Deferred mode shows the sample answer mid-exam** (medium, _to confirm intent_) - in a deferred-feedback exam, the essay offers **Reveal sample answer & rubric** before submitting, even though self-review happens after submission. **Fix:** in deferred mode, hide the reveal until the self-review step.
- [x] **U12. The current question looks the same as keyboard focus** (low, _confirmed_) - the current navigator item uses the same 2px accent outline as `:focus-visible`. **Fix:** show the current question with a fill or underline (`aria-current`), and keep the outline for focus only.
- [x] **U13. Flashcards: two exits and no guidance** (low) - **Exit study** and the top bar's **Exit** (which leaves the whole quiz) sit on the same screen. The rating buttons don't show when the card returns or the shortcut keys. **Fix:** in study mode the top bar's leading button becomes "Back" (to intro or results). Rating buttons show the next interval ("Again · <1 min", "Good · 3 d") and keys 1–4.
- [x] **U14. Points show raw decimals** (low, _confirmed_) - partial credit shows "0.6667 / 2 pts". **Fix:** format with `Intl.NumberFormat` (up to 2 decimals) everywhere points appear (feedback, review, history, shared view).
- [x] **U15. Results are cluttered** (low) - the breakdown lists zero counts ("Partial credit: 0", "Self-review needed: 0"). Attempt history and the JSON/CSV exports come before the review. Each review card repeats the correct answer even when you were right, as a one-item bullet list, and the explanation follows with no label. **Fix:** list only non-zero counts. Order: summary, review, then history and exports. Show "Correct answer" only when you were wrong. Label the explanation.
- [x] **U16. Browser print only prints the current question** (low, _confirmed_) - in paginated mode, Ctrl+P prints one question. Only Settings › Print switches to the full handout. **Fix:** switch to print mode on the `beforeprint` event and back on `afterprint`.
- [x] **U17. Timer starts above the limit** (low, _confirmed_) - a 600-second limit shows **10:01** at the start. **Fix:** round remaining time down (`Math.floor`) or start the clock on mount. Add a visible label or icon ("Time left") next to the digits.
- [x] **U18. Inconsistent wording** (low) - the catalog says **Start quiz** but the intro says **Start test**. **Finish & view results** and **Submit quiz** are the same action in different modes. **Fix:** one term (`quiz`) and consistent labels in `i18n.tsx`.
- [x] **U19. Catalog has no main landmark or skip link** (low) - the catalog page has no `<main>`, and no page has a "Skip to content" link. **Fix:** wrap the catalog content in `<main>`, and have the page template add a skip link to it.
- [x] **U20. Showcase text is stale** (low) - the examples say "All 7 question types… and media" (there are 9 and no media). The example config says the same. **Fix:** update the showcase copy and add a real image (and optionally audio) so the example shows media.

### Visual design

- [x] **D1. Control borders are too faint** (high) - radios, checkboxes, and text fields use `--wqf-border` (`#cbd5e1` on white ≈ 1.5:1). WCAG 1.4.11 needs 3:1 for control outlines. Vibrant's `#f9a8d4` is lower still, and disabled arrows are almost invisible. **Fix:** split the token into `--wqf-border` (decorative dividers) and `--wqf-border-control` (≥ 3:1, e.g. `#64748b` light, `#94a3b8` dark), defined in every theme.
- [x] **D2. Theme bugs: hidden or wrong-looking controls** (high, _confirmed_) - in `minimal` and `vibrant`, hovering an unchecked option makes its checkbox or radio disappear: the shared `.wqf-option:hover input` rule paints it in `--wqf-accent-contrast`, which only works on the default theme's filled hover. In `vibrant`, checkboxes are circles (their radius comes from `--wqf-radius-md: 1rem`) and look exactly like radios. **Fix:** limit the inverted hover to the default theme, and give controls their own `--wqf-radius-control` (radios always `50%`).
- [x] **D3. Default theme: hover looks stronger than selection** (medium, _confirmed_) - hovering fills the whole option with solid accent, while the selected option only gets a thin inset border. Under the mouse, the wrong option looks chosen. **Fix:** hover = light accent tint and accent border. Selected = accent border, stronger tint, and the filled control. Needs a DESIGN.md §3.3 change ("bold color-filled hover").
- [x] **D4. Minimal theme hides muted surfaces** (medium, _confirmed_) - `--wqf-surface-muted: transparent` removes the progress track, inline-code background, badge and tag fills, and the sample-answer panel background. **Fix:** a real light gray (`light-dark(#f4f4f5, #18181b)`).
- [x] **D5. Tags, status, and metadata look the same** (medium) - tags, the "Not started" status, and pass/fail badges are the same small gray rectangle in the default theme. The difficulty and category are bare words in a row ("Frontend beginner 2 questions ~5 min"). **Fix:** status = colored dot and text, tags = outlined pills with lighter text, metadata = separated items with icons or `·` separators, and difficulty in title case.
- [x] **D6. No type or spacing scale** (medium) - the stylesheets use about 15 font sizes (0.7 to 2.25rem) and as many padding values, all hardcoded. **Fix:** tokens for type (`--wqf-text-xs` … `--wqf-text-2xl`) and spacing (`--wqf-space-1` … `--wqf-space-8`), used in all components. This also makes custom CSS simpler.
- [x] **D7. Weak heading hierarchy** (low) - the intro card has no title (the quiz title is only the 1rem top-bar text), flashcard titles are muted gray, and "Shared result" is smaller than the score below it. **Fix:** an `h1` with the quiz title on the intro and results screens (the top bar can drop its title there), and normal text color for card titles.
- [x] **D8. Mismatched icons** (low) - the settings button is a font-dependent "⚙" glyph with no label, and ✕, ↑/↓, ⠿ and ▾ come from whatever font is installed. **Fix:** a small inline SVG icon set (settings, close, arrows, drag handle, chevron) with labels or `aria-label`s, and a visible "Settings" label at ≥ 640px.
- [x] **D9. Terminal colors aren't tokens** (low) - `.wqf-terminal` hardcodes `#0f172a` / `#e2e8f0` / `#4ade80`, so themes can't restyle it. **Fix:** `--wqf-terminal-bg`, `--wqf-terminal-fg`, and `--wqf-terminal-prompt` tokens.

### Stylesheet architecture

- [x] **C1. Dark colors are defined three ways** (medium) - `tokens.css` repeats the full dark palette for `[data-wqf-color-scheme="dark"]` and again inside `@media (prefers-color-scheme: dark)`. The themes use `light-dark()` instead. The Shiki color mapping repeats the same three-way split in `base.css`. **Fix:** define each token once with `light-dark()` (the base layer already sets `color-scheme`), and map Shiki with `color: light-dark(var(--shiki-light), var(--shiki-dark))`. This cuts about 60 lines and leaves one place to change a color.
- [x] **C2. Copy-pasted patterns** (medium) - the card surface is restated in about 10 places (`.wqf-history`, `.wqf-tag-performance`, `.wqf-filters`, `.wqf-flashcard`, `.wqf-player`, …). Text-field styles appear 4 times (search, filter select, text input, cloze), the uppercase small label 6 times, and the focus outline 6 times. The correct/partial/incorrect color triplet is repeated for options, ordering, matching, the navigator, badges, and feedback. **Fix:** shared building blocks, `.wqf-card`, `.wqf-field`, and `.wqf-eyebrow`, plus one status mechanism (`[data-wqf-status="correct"]` sets `--wqf-status-fg/bg/border`, which components read).
- [x] **C3. Hover rules live far from their components** (low) - most hover styles sit in one block at the end of `components.css`. The theme files contain empty `@media (hover: hover)` blocks, and the default theme uses long `:not(...):not(...)` chains. **Fix:** keep each component's hover rule with the component, and delete the empty blocks.
- [x] **C4. Smaller base issues** (low) - the declared `wqf-reset` layer is empty (the reset lives in `wqf-base`). `body` uses `100vh` (too tall on mobile browsers; use `100dvh`). Nothing handles `prefers-reduced-motion`. Breakpoints (480/640/900px) are scattered with no list. **Fix:** move the reset into its layer, add a reduced-motion rule that turns off transitions and transforms, and document the breakpoints in DESIGN.md §3.
- [x] **C5. `components.css` is one 1,800-line file** (low, optional) - **Fix:** split it per component (`catalog.css`, `question.css`, `results.css`, …) imported in order inside the same `wqf-components` layer. Class names and the cascade stay the same.

### Proposed target layout

- **Quiz runner:**
  - A sticky top bar: Exit, quiz title, a `3 / 9` count with a thin progress bar, the timer when set, and Settings.
  - One centered reading column (`--wqf-width-reading`) with the question card.
  - An action bar inside the card: **Check answer** (primary) → **Next** (primary after checking) → **Finish** on the last question, with **Previous** as a quiet text button.
  - The navigator moves into a **Questions** panel: a sidebar at ≥ 1100px, a bottom sheet below that. It holds the per-question states and a secondary Finish (with confirmation).
  - _As built:_ the panel has **no** Finish button, so each layout has exactly one: **Next** turns into **Finish quiz** on the last question (paginated), or a single finish bar follows the last question (scroll). Both confirm when questions are unanswered or unchecked.
- **Catalog:**
  - A header row (logo, title, Settings) and a toolbar (search plus three inline filters).
  - Cards that are links as a whole, with clamped descriptions, a status dot, separated metadata, and a secondary Start.
  - Source available from a footer link.
- **Results:**
  - A summary card with the score and pass state. **Retry** is primary; **Review missed**, **Flashcards** and **Share** are secondary.
  - A collapsible review list (wrong items open).
  - History and exports in a secondary section at the bottom.

_Status (2026-12-11):_ every item above is fixed, covered by unit or e2e tests (including a 375px no-overflow check), and documented in DESIGN.md and ARCHITECTURE.md. Deferred mode also hides an essay's sample answer and rubric until the self-assessment review after **Finish quiz**.

### DESIGN.md changes these fixes need

- §1.2: the sidebar becomes a navigator panel (sidebar only on wide screens). Finish moves into the question action bar on the last question and asks for confirmation (L3, L4, U1).
- §1.2 and §2: focus moves to the new screen's heading on every stage change (U2). Locked questions keep full contrast (U4).
- §1.5: results order, collapsible review, and number formatting (L15, U14, U15).
- §2: ordering keyboard keys (U9), and mobile matching uses one select per item (U10).
- §3.2: new tokens for control borders, control radius, widths, type and spacing scales, and terminal colors (D1, D2, D6, D9, L5).
- §3.3: the default theme's hover becomes a tint, with selection stronger than hover (D3). The minimal theme keeps a visible muted surface (D4).

### Suggested order

1. **Layout breakages:** L1, L2, L9, L6, L7, L8, plus a 375px overflow e2e test.
2. **Flow and focus:** U1, U2, L3, L4, U6, U7.
3. **Feedback clarity:** U3, U4, U5, U14, D1.
4. **Theme bugs:** D2, D3, D4.
5. **Stylesheet groundwork:** C1, C2, D6, L5 (makes the remaining polish cheaper).
6. **Everything else:** remaining polish, then the DESIGN.md updates.

## Architecture Review (2026-12-13)

A review of performance, architecture, and gaps at `331f26b`, backed by measurements: client bundle sizes per source package (from a source-mapped Vite build), a Vite import trace, and build timing. Each item gives what was found, the evidence, and a fix. Tick an item once it is fixed, tested, and documented. Items marked _scope_ widen v1 and need a decision before work starts.

### Performance

- [x] **P1. Zod ships to the browser** (high, _confirmed_) - `src/engine/session.ts` imported `resolveQuizSlug` from the `src/schema` barrel, which constructs every Zod schema at load time, so the browser downloaded all of Zod. With `verbatimModuleSyntax`, an all-inline type import (`import { type X } from "../schema"`) also keeps a side-effect import, so removing the value alone did not help. Zod was 361 KB of the bundle's source, more than all of `src/client` (178 KB). **Fix (done):** the plain constants and `resolveQuizSlug` moved to a Zod-free `src/schema/constants.ts` (re-exported by `quiz.ts`/`questions.ts`, so the public API is unchanged), and the engine imports values from there. **Result:** the shared chunk went from 147 KB to 45 KB minified (43.9 → 15.7 KB gzipped); a quiz page's JavaScript went from about 58 KB to 30 KB gzipped, and the catalog's from about 46 KB to 18 KB.
- [x] **P2. Nothing stopped it from happening again** (high) - the leak was only found by measuring by hand. **Fix (done):**
  - ESLint `@typescript-eslint/no-import-type-side-effects` requires `import type` for type-only imports.
  - ESLint `@typescript-eslint/no-restricted-imports` in `src/engine/` and `src/client/` rejects `zod` and non-type imports from the schema barrel and its Zod files.
  - `tests/client/bundle.test.ts` builds both client entries in memory and fails when any Zod module or Zod schema file is bundled, or when a page's gzipped JavaScript exceeds its budget (catalog 22 KB, quiz 36 KB, raised to 40 KB in Phase 7 and to 42 KB for the Material Expressive redesign). It was checked to fail with the old import.
- [x] **P3. `wqf dev` rebuilds everything on each save** (low) - a change to one quiz recompiles every quiz (Shiki and KaTeX included) and rebuilds the client bundle; the two-quiz example takes about 1.9 s and grows with each quiz. **Fix (done):** `wqf dev` keeps a `BuildCache` for the session: compiled quizzes keyed by a hash of path and source (pruned each build), and the client bundle per base path. A framework source change drops both, a media change drops compiled quizzes. A warm rebuild of the example takes about 0.02 s instead of 0.12 s in-process.

### Testing gaps

- [x] **T1. No automated accessibility checks** (medium) - AGENTS.md makes accessibility non-negotiable, but no test checks it; a missing accessible name (the flashcard Back button) was only caught by hand. **Fix (done):** `tests/e2e/a11y.spec.ts` runs axe (WCAG 2.1 A/AA) on the catalog, settings, quiz intro, a question before and after checking, results, and both flashcard sides, in light and dark. It found one real issue, fixed: the flashcard rating buttons' `aria-label` didn't contain their visible text (WCAG 2.5.3).
- [x] **T2. No screenshot regression tests** (medium) - the hover, outline, and filter-panel problems were only visible on screen. **Fix (done):** `tests/e2e/visual.spec.ts` screenshots the catalog, quiz intro, feedback, results, and flashcards at 375 px and 1280 px in light and dark. Rendering differs between browser builds and fonts, so it is opt-in: `npm run test:visual:update` records baselines on your machine (gitignored) before a UI change, `npm run test:visual` compares after it.
- [x] **T3. Module boundaries are only partly enforced** (medium) - AGENTS.md has a full import table, but only `src/engine/` purity is tested (and P2 covers Zod only). **Fix (done):** `eslint.config.js` generates one `no-restricted-imports` block per folder from a `BOUNDARIES` table that mirrors AGENTS.md (forbidden folders, packages, Node built-ins, and Zod schema files in browser code).

### Architecture

- [x] **A1. `QuizApp.tsx` does too much** (medium) - 845 lines covering the timer, print mode, the question panel, the finish confirmation, and every stage. **Fix (done):** `components/quiz/` holds `IntroStage`, `SelfReviewStage`, `QuestionCard`, `QuestionPanel`, `QuizTopbar`, `Pagination`, `FinishDialog`, the `useExamTimer` and `usePrintMode` hooks, and the keyboard handler; `QuizApp` (about 400 lines) keeps state, focus, and the stage switch.
- [x] **A2. Other large modules** (low) - `ResultsView.tsx` (565 lines) and `src/generator/build.ts` (751 lines). **Fix (done):** `components/results/` (summary, review list, answer summaries, tag performance, history); the generator is split into `paths`, `site-config`, `discover`, `compile`, `client-assets`, `emit`, and a short `build.ts` orchestrator.
- [x] **A3. Answer keys are readable in the page source** (low, by design) - every quiz page embeds its `CompiledQuiz`, answers included; without a server this cannot be hidden, only obscured. **Fix (done):** README and GUIDE §6 say plainly that quizzes are for practice and self-study, not secure exams; no obfuscation was added.

### Features (client-only, fit v1)

- [x] **F1. Offline use** (_scope_) - a service worker that caches the site would let learners study and take quizzes offline, which suits flashcards. **Done:** opt-in `offline: true` writes `sw.js` (`src/generator/service-worker.ts`) with a precache list of every built file (KaTeX woff2 only) and a cache name versioned by the content hash. Pages are network-first with the cache as fallback; assets are cache-first; an update deletes only this site's older caches. Dev builds never install it, and turning the option off unregisters an old worker. The example site enables it, and `tests/e2e/offline.spec.ts` takes a quiz with the network off.
- [x] **F2. Progress backup and restore** (_scope_) - attempt history exports to JSON/CSV but can't be imported back. **Done:** Settings → Saved data has "Back up progress" and "Restore from backup". A backup (`format: "wqf-backup"`, `version: 1`) holds this site's progress, missed, history, flashcard, and preference keys without the site prefix, so it moves between base paths. Restore checks the size, format, version, each key against an allowlist, and each value, drops anything else, and asks before writing.
- [x] **F3. Bundled translations** (_scope_) - UI text can only be overridden per site with `messages`. **Done:** `locales/` ships Spanish, French, German, and Arabic, chosen by `locale` (exact tag, then language) with `messages` on top. Right-to-left languages get `dir="rtl"`; the stylesheets use logical properties, arrows flip, and code and math stay left to right. The last hard-coded English (difficulty names, the reorder announcement) moved into messages, and dates follow the page language. A test checks every locale has each English key with the same placeholders.

---

## Pre-1.0 Checklist (2026-12-14)

From 1.0, everything in the README's "API Stability" section follows semantic versioning, so a mistake there costs a major release. This list makes the frozen surface deliberate before then. Feature work stays in the v2 Roadmap.

### Make the surface reviewable

- [x] **R1. Public API snapshot** - `tests/api/public-surface.test.ts` writes `tests/api/public-surface.txt`: every export of `.`, `./engine`, and `./schema` (functions with their signatures as written, types with their properties), CLI commands and flags, site config fields, message keys, `--wqf-*` tokens and the `@layer` order, event names, `localStorage` keys, and the embedded data blocks. Any change fails the test until the snapshot is updated on purpose (`npx vitest run tests/api -u`), so the diff can be reviewed and listed in the changelog. TypeScript upgrades can change how types print; update the snapshot with them.
- [x] **R2. Config JSON Schema** - `npm run schema:export` also writes `schemas/config.schema.json` (shipped in the package) from `SiteConfigSchema`; a test checks it is current. `quiz.config.json` accepts `"$schema"` for editor autocomplete.

### Decide what to freeze

- [x] **R3. Trim the exports** - 225 public names became 162 (36 client, 59 engine, 67 schema, mostly types), with the rule "when in doubt, cut": re-adding an export in 1.x is a minor release, removing one is a major. Decisions, reviewed with an external reviewer:
  - **Schema**: no Zod schema object is public, so this package's major version is not tied to Zod's. `validateQuiz` (new, in `src/schema/validate.ts`) and `parseSiteConfig` replace them; editors use the shipped JSON Schemas. The package entry is `src/schema/public.ts`; `index.ts` stays the internal barrel. The exported types are still computed from the schemas (`z.infer`), so Zod remains a type-level dependency; the API snapshot records the resolved shapes, so a Zod upgrade that changed one would fail the test before it shipped.
  - **Engine**: sessions, `gradeQuestion`, `isAnswer`, `hasResponse`, `needsSelfReview`, the answer types, `splitCompiledQuiz`/`joinCompiledQuiz` (protected mode depends on them), and the integrity helpers. Per-type graders, the shuffle/PRNG helpers, `resolveCorrectOrder`, `countWords`, and `normalizeShortAnswer` went internal. Entry: `src/engine/public.ts`.
  - **Client**: kept and documented `RichContent` (compiled HTML only, stated in its docs), `MessagesProvider`, `createMessages`, and `useTranslate`, so a custom player can render content and stay in the site's language. `CatalogApp`, `FlashcardApp`, `SettingsMenu`, `htmlToText`, `dispatchQuizEvent` (listening to events is the contract, sending them is not), `formatMessage`, and the color-scheme helpers went internal.
  - **Registries stay internal**: `QUESTION_GRADERS`, `ANSWER_VALIDATORS`, and `QUESTION_COMPONENTS` are mutable; making them public would design the Phase 9 plugin API before it exists.
- [x] **R4. Config shape** - **stays flat for 1.0, and for good.** About 20 fields, and the names already group themselves (`footerText`/`footerLink`/`footerLinks`). Grouping theme settings would need a new wrapper (`appearance: {…}`) because `theme` is already the preset name, which means renaming fields in every config for little gain. Supporting both shapes is ruled out: it would double the frozen surface and raise precedence questions. Unknown top-level keys now warn (`W_CONFIG_UNKNOWN_KEY`, with a "did you mean" for case typos; `$schema` is a known field). A warning, not an error, so a config written for a newer version still loads with an older CLI. Quiz frontmatter keeps rejecting unknown keys: quiz files are content, and a typo there should fail.
- [x] **R5. Room for v2 in 1.x** - **`schemaVersion: "1.0"` stays closed.** The closed union of question types is what makes the registries, parser, serializer, and exporters complete; opening it to `x-<plugin>:<name>` types now would freeze guesses about the plugin envelope before Phase 9 is designed. Plugins arrive additively instead: a 1.x minor can accept `schemaVersion: "1.1"` (still accepting `"1.0"`; an older CLI rejects 1.1 quizzes with a clear error) and add registration functions as new exports. The headroom is kept by R3: registries internal, `splitCompiledQuiz`/`joinCompiledQuiz`/`PublicQuiz` public, and implementing your own `QuizGrader` experimental (README "API Stability").

### Bug hunt (0.8.0)

Reported in [BUG-HUNT-0.8.0.md](./BUG-HUNT-0.8.0.md) (reproductions and suggested fixes there). **All fixed for 0.8.1**: B1 follows symlinks before reading per-quiz CSS; B2 adds `rehypeMathLabels` (`src/content/math.ts`); B3 adds `E_UNCLOSED_DIRECTIVE`/`W_UNCLOSED_DIRECTIVE`; B4 splits `checkSite` out of `buildSite` and runs it from `wqf validate` without paths; B5 checks `isAnswer` in `gradeQuestion` and makes the text graders defensive; B6 compares path segments; B7 checks and rewrites every `srcset` candidate; B8 adds the file to parser diagnostics; B9 adds `W_THEME_SEED_UNUSED`. Each has a regression test.

- [x] **B1. Per-quiz `customCss` can escape the quizzes folder through a symlink** (medium, security) - `readQuizCustomCss` (`src/generator/discover.ts`) checks the path only lexically, so a symlink inside `quizzes/` to a file elsewhere is followed and published. Media already checks `realpathSync` (`src/content/assets.ts`); do the same, with a symlink regression test beside the `E_QUIZ_CUSTOM_CSS_OUTSIDE_ROOT` tests.
- [x] **B2. Math is left out of accessible names** (medium, accessibility) - options that differ only inside `$…$` ("About $20$ m", "About $200$ m") all get the name "About m", because name-from-content skips the MathML. Give `<math>` a plain-text `aria-label` (from the TeX annotation or MathML text) in the compiler, allow it in the sanitizer, and assert distinct option names in the a11y browser test.
- [x] **B3. An unclosed directive drops every question after it** (medium) - an unclosed `:::options` swallows the following headings (remark-directive runs the container to the end of the file); `wqf validate` passes and `convert` keeps only the first question. A heading inside a container directive is never valid, so report it (`E_UNCLOSED_DIRECTIVE`) with its location; add a test with a following question.
- [x] **B4. `wqf validate` passes sites that `wqf build` rejects** (low) - external resources without an allowance, per-quiz `customCss` outside the quizzes folder, and missing or outside media fail only at build. Run those checks in `validate` too, or document which checks only the build does.
- [x] **B5. `gradeQuestion` throws on malformed text answers** (low) - same-type payloads with the wrong shape (`{ type: "short-answer", text: 42 }`, likewise long-answer and cloze) throw instead of grading as unanswered, as the function's comment promises. Reachable through `./engine`, custom graders, and embedders grading unvalidated answers. Check `isAnswer` in `gradeQuestion`; add malformed-payload cases to the grading tests.
- [x] **B6. `isInsideDirectory` rejects file names starting with `..`** (low) - `rel.startsWith("..")` (`src/content/assets.ts`) refuses `quizzes/..hidden.jpg`. Use `rel === ".." || rel.startsWith("../")` (and the Windows separator); the same helper guards per-quiz CSS and the `outDir` check.
- [x] **B7. `srcset` is stripped without a word** (low) - `<picture>` is allowed but `srcset` is allowed on neither `img` nor `source`, so responsive images keep only their fallback `src`. Either localize and check each `srcset` candidate in `rehypeMediaAssets`, or drop `<picture>` / warn when `srcset` is removed.
- [x] **B8. Some parser diagnostics have no location** (low) - `E_UNKNOWN_QUESTION_TYPE`, `E_UNEXPECTED_DIRECTIVE`, and similar print without `file:line:column`, though the heading's position is known. Pass node positions through `src/parsers/markdown.ts` (AGENTS.md §3 requires locations).
- [x] **B9. `themeSeed` does nothing with other themes, silently** (low) - the seed applies only to `default`; with `minimal`, `vibrant`, or `classic` (site or quiz) the build succeeds with no effect. Warn when a seed is set but the theme won't use it.

### Security review (2026-12-17)

- [x] **S5. Output folder detection trusted any static site** (high, data loss) - `unsafeOutDirReason` (`src/generator/paths.ts`) accepted `index.html` + `assets/` as an earlier build, so `outDir` pointed at another site was deleted. **Fixed:** only the `.wqf-build` marker file counts.
- [x] **S6. Short-answer regexes could backtrack catastrophically** (medium, denial of service in the learner's browser) - the schema only checked syntax. **Fixed:** `src/schema/regex-safety.ts` rejects the risky shapes (`E_UNSAFE_REGEX`), and the grader skips the regex for answers over `MAX_REGEX_INPUT_LENGTH` (500).
- [x] **S7. Restored question selection was only filtered** (low, integrity) - `restoreSession` kept any known ids, so a damaged snapshot could drop, repeat, or swap questions. **Fixed:** the stored selection must equal what the seed produces, or it is rebuilt.
- [x] **S8. Adversarial content tests** - `tests/content/adversarial.test.ts` (hostile payloads in every rich-text field, checked as a parsed DOM; build-hanging inputs).

### Phones and keyboards

- [x] **R10. Test on phones** - the browser tests run at desktop size, plus a few 375px checks. **First automated pass, 2026-12-14:** the whole suite under Playwright's Pixel 7 profile (touch, mobile viewport, Chromium): 26 pass, 13 fail, and every failure is a test written for the desktop layout, not a framework bug. On phones the question navigator, the catalog filters, and the docs search sit behind a button; matching uses a `<select>` per item; the sidebar progress label isn't shown; the Arabic layout check compares horizontal positions of fields that stack vertically; and the keyboard runs expect the shortcuts hint, which is hidden on touch-only devices. Still to do:
  - [x] Make the suite run under a phone profile. **Done:** `tests/e2e/helpers.ts` opens the question sheet, the catalog filters, and the docs menu when the layout has collapsed them; the matching, Arabic-layout, and keyboard tests have phone variants (selects, the phone's mirrored layout, no shortcuts hint on touch). `playwright.config.ts` has `desktop` and `mobile` (Pixel 7) projects, and CI runs each as its own job; all 39 tests pass in both. The visual tests run on `desktop` only, since they set their own phone viewport.
  - Real devices, by hand: iOS Safari and Android Chrome, portrait and landscape, a narrow phone (320px) and a tablet. Check the bottom sheets (Settings, question navigator), the on-screen keyboard over text and cloze answers, dragging ordering items with touch, safe areas (notch, home bar), zoom to 200%, and offline mode.
- [x] **R11. Keyboard-only use** - every step from the intro to the results takes one key or one combination (DESIGN.md, "Keyboard model"):
  - `Ctrl`/`Cmd + Enter` is the screen's main action, the same as its highlighted button: Start, Check answer (once answered), Next, Finish, Finish anyway in the confirmation, Show answer on a flashcard, and a long answer's reveal and confirm steps. Before, it skipped to the next question even when the answer wasn't checked *(Checked and verified `19-12-2026`)*.
  - `Shift + Enter` goes back, except in a multi-line text box, where it is now a line break as people expect (`Ctrl`/`Cmd + Shift + Enter` goes back from there) *(Checked and verified `19-12-2026`)*.
  - `1`–`9` choose options, rubric criteria, and self-assessment ratings; `Space` shows a flashcard's answer *(Checked and verified `19-12-2026`)*.
  - `?` (or Settings → Keyboard shortcuts) lists the keys, with `⌘` on Apple devices and translated key names. Buttons announce their keys with `aria-keyshortcuts`.
  - Focus moves to the self-assessment when it is revealed, so its keys work at once.
  - `tests/e2e/keyboard.spec.ts` answers all nine question types from the intro to the results, skips and goes back, confirms finishing, and studies flashcards, without a click.
  - Still to do by hand: one full run with a screen reader (R7), where the reader's own keys (NVDA's browse mode, VoiceOver's VO keys) meet these shortcuts.
- [x] **R12. Custom catalog filters** - sites declare extra catalog dropdowns (`catalogFilters` in `quiz.config.json`, e.g. grade or subject) and quizzes set them under `filters`. Added in 0.9.x so it gets the R7 and R10 manual passes before 1.0 freezes the quiz format and config; check the new dropdowns in the phone filter panel and with a screen reader.

### Presentation

- [x] **R13. Screenshots** - the README and guide show the example site: the catalog, a question with feedback, the results, dark mode, and a phone (`docs/images/`). `npm run docs:screenshots` regenerates them from `npm run build:examples`, driving the showcase quiz with the keyboard shortcuts.
- [x] **R14. Logo** - the maintainer designed the mark (a gear shaped like a question mark) and the wordmark, in color, dark, and light versions (`assets/`). The example site uses the mark as its logo and favicon, the README opens with the mark and the wordmark (the light wordmark on dark backgrounds), the docs site shows the mark in its header and as its favicon, and the screenshots were retaken.
- [x] **R15. Text direction of quiz content** - an Arabic (right-to-left) page showing English quiz text put sentence-final punctuation at the wrong end (".images, authored in JSON" on the Arabic demo's cards), because author text inherited the page's direction. `dir="auto"` is not a fix: Arabic text that starts with a Latin word (`HTTP` …) would flip to left-to-right. **Done:** quizzes take an optional `lang` (BCP 47). The quiz's title, description, prompts, options, explanations, and text answers carry that `lang` and its direction, on the quiz page and on its catalog card; buttons and labels keep the site's. The example quizzes set `lang: en`, so the Arabic demo shows them left to right.

### Release

- [x] **R6. Toolchain first** - merge or close the open Dependabot PRs (#3 TypeScript 7, #5 minor/patch) so 1.0's published `.d.ts` files come from the toolchain it ships with; update the R1 snapshot. **Done:** #5's updates applied (Vite 8.4.3, typescript-eslint 8.75, `@types/node`, `preact-render-to-string`); the snapshot didn't change. #3 closed: TypeScript 7, the native port, has no classic JS API yet, and typedoc (≤ 6.0) and typescript-eslint (< 6.1) don't accept it; tsup's `.d.ts` build and the R1 snapshot test use that API too. 1.0 ships on TypeScript 6.0 (its `.d.ts` files work with TS 7 consumers); Dependabot ignores TypeScript majors until the tools catch up.
- [x] **R7. Manual passes** - real use and fixes; a manual pass in Firefox, Safari, and iOS/Android browsers (the browser tests run Chromium only); one session with a screen reader (NVDA or VoiceOver), since axe finds only part of the problems; a native-speaker review of the Spanish, French, German, Arabic, and Indonesian translations (Indonesian added in 0.9.2). **Automated part, 2026-12-14:** the browser tests in Playwright's Firefox: 32 of 35 pass. Two need the `clipboard-read` permission, which only Chromium has (a test-setup limit). The third crashes Firefox's content process when Playwright's role query and axe run back to back on the integrity page; either one alone passes and a visitor can't trigger it, so it's a test-tool problem, not a framework bug. WebKit couldn't run on the Linux machine used (missing system libraries), so Safari still needs a manual pass. Still to do by hand: Safari and iOS/Android browsers, a screen-reader session, and the translation review.
- [x] **R8. "Upgrading to 1.0" guide** - one page that gathers the 0.x "Upgrading" notes from the changelog: [UPGRADING.md](./UPGRADING.md), grouped by site authors, embedders, and engine/schema users, with replacement tables for the removed exports.
- [x] **R9. 0.9.0 as release candidate, then 1.0.0** *(0.10.0 release candidate)* - tag 0.9.0 when R3–R6 are done (B1–B9 shipped in 0.8.1); after a quiet period with R7 and R10 done, tag 1.0.0 with no code changes. **0.9.0 released 2026-12-14**; 1.0.0 waits for R7 and R10 (0.9.1 shipped keyboard-only use and custom filters; 0.9.2 the logo, quiz `lang` (R15), and Indonesian; 0.9.3 a `--wqf-accent` override that recolors the whole Material palette); 0.10.0 added site `locale` validation, `basePath` now must be a URL path, etc..

---

## v2 Roadmap (2026-12-13)

Direction agreed after the architecture review. **Audience:** classroom tests (teachers running graded quizzes for a class), not certification-grade exams; identity checks, lockdown browsers, and audit trails stay out of scope. **Server targets:** both a self-hosted Node server and serverless functions. **Integrity mode** ships in static mode too, as an honestly labelled deterrent.

Static, fully client-side sites stay the default and keep working unchanged in every phase. Phases 7 and 8 stay inside v1's scope; Phases 9 and 10 widen it (AGENTS.md §1.7 records this).

### Phase 7: Groundwork (no scope change)

The four structural limits the review found, fixed without changing what learners see.

- [x] **G1. Split the compiled quiz into public data and an answer key.** `CompiledQuiz` mixes what a learner may see before answering (prompts, options, hints) with what grades it (correct options, accepted answers, rubrics, sample answers, explanations).
  - `splitCompiledQuiz()` returns a `PublicQuiz` and an `AnswerKey`; `joinCompiledQuiz()` puts them back together. Public ordering items and matching choices come out in a scrambled order, so their order never gives the answer away.
  - Quiz pages embed the two parts in separate `<script>` blocks (`wqf-quiz-data`, `wqf-quiz-key`), and the page joins them at start-up. Phase 10 simply leaves the key out.
  - **Done when:** a test proves `join(split(quiz))` grades every answer the same as the original, and that no answer-key value appears in the public part for any question type.
- [x] **G2. Put an asynchronous grading step between the UI and the engine.** The UI grades by calling the engine directly and recomputes grades on every render.
  - A `QuizGrader` interface (`check` one question, `submit` the attempt), both returning promises; `createLocalGrader()` wraps the engine. `useQuiz({ grader })` defaults to it.
  - Grades are stored in the session (`results`) when they arrive instead of being recomputed, and the results screen reads them from there. The engine gains pure `recordResult` / `recordSubmission` steps that a remote grader's answers can go through.
  - Which essays still need self-review is worked out from public data only.
  - **Done when:** the whole UI runs through `QuizGrader`, a test swaps in a slow fake grader and the quiz still works, and no component imports a grading function.
- [x] **G3. One registry per layer for question types (engine and client).** Each layer dispatches question types with its own `switch`. The engine's graders and answer validators, and the client's question components and answer summaries, become typed registries (`satisfies Record<QuestionType, …>`), so adding a type is "add an entry" and the compiler catches a missing one. The parser, serializer, content compiler, and exporters get registries in Phase 9, when the plugin API decides their shape.
- [x] **G4. Attempt events.** Quiz pages dispatch `wqf:attempt-start`, `wqf:answer-checked`, `wqf:attempt-finish`, and `wqf:integrity` as `CustomEvent`s on `document` (and `useQuiz({ onEvent })` for embedders), with documented, versioned `detail` payloads. Site owners can send results to their own endpoint with an `analyticsSnippet` and no fork.

**As built (Phase 7):** `src/engine/answer-key.ts`; pages embed `wqf-quiz-data` and `wqf-quiz-key`. `src/client/grader.ts` with `createLocalGrader`; `SessionState.results`, `recordResult`, `recordSubmission`, `sessionScore`, `withLocalResults` (fills grades into older snapshots), and `needsSelfReview`. ESLint blocks grading imports in `src/client/components/`. Registries: `QUESTION_GRADERS`, `ANSWER_VALIDATORS` (`grading/answers.ts`), `QUESTION_COMPONENTS`. Events in `src/client/events.ts` (`QUIZ_EVENTS_VERSION = 1`). Breaking for embedders: `useQuiz().check` and `finish` now return promises. Saved progress from earlier versions resets its draft once, because the joined quiz (scrambled ordering items, re-derived matching distractors) has a new content hash; best scores and history are kept. The quiz page budget went from 36 to 40 KB gzipped.

### Phase 8: Integrity mode (client-side, opt-in)

- [x] **I1. `settings.integrity` on a quiz:** `focusLoss` (`"log"`, `"warn"`, or `"submit"`), `maxFocusLoss` (when `"submit"` ends the attempt), `fullscreen` (ask for full screen at the start), and `blockCopy` (stop copying question text). Paste is never blocked, because dictation and assistive tools paste.
- [x] **I2. Monitoring (client):** while answering, record leaving the page (tab hidden, window blurred), leaving full screen, and copy attempts. The rules (counting, when to warn, when to submit) are pure functions in `src/engine/integrity.ts`, and the log is stored in the session.
- [x] **I3. Honest UI:** the intro lists what is monitored before the quiz starts, a warning dialog says what happened and how many leaves remain, and the results screen and share links show the integrity log. The docs call it a deterrent: in a static site the answers are in the page, so anyone determined can still cheat.
- [x] **I4. No devtools detection.** The known tricks (window-size gaps, `debugger` timing) misfire on docked panels, zoom, and slow machines, and are bypassed by opening devtools before the quiz or using a second device. Not built, by decision.

**As built (Phase 8):** `IntegritySettingsSchema` in `src/schema/quiz.ts`, `src/engine/integrity.ts`, `src/client/hooks/useIntegrityMonitor.ts`, and the `IntegrityNotice`, `IntegrityWarning`, and `IntegrityLog` components. Copy events inside inputs and textareas (the learner's own answer) are ignored; a tab switch fires `blur` and `visibilitychange` and is counted once; focus moving into an iframe is not a leave. Documented in GUIDE §6.2 and SCHEMA §2.

### Phase 9: Build-time plugins (v2 scope)

- [ ] **X1. Plugin config:** `wqf.config.js` / `.mjs` (JSON config keeps working) with `plugins: [...]`, each made with `definePlugin({ name, apiVersion, ... })`. Plugins are trusted code, like `analyticsSnippet`, and are bundled at build time: there is no plugin loader in the browser. A plugin API version is checked at load and follows semver separately from the package.
- [ ] **X2. Hooks and content plugins:** build hooks (after config load, after compile, after emit), remark/rehype plugins added to the content pipeline (a plugin may widen the sanitize allowlist only by declaring it), and client modules that listen to the G4 events.
- [ ] **X3. Custom question types:** `type: "x-<plugin>:<name>"`, each contributing a Zod schema, Markdown directive parse and serialize, compile, a pure grader (so it also runs on the server), an answer validator, a question component, and a review summary. Requires parser, serializer, content, and exporter registries (finishing G3). JSON Schema output allows the `x-` prefix; `wqf validate` loads plugins. Arrives with a new minor schema version (`"1.1"`), not inside `"1.0"` (see R5).
- [ ] **X4. UI slots:** named slots (catalog header, intro, results) filled by plugin components.
- [ ] **X5. Client bundling per site:** with client plugins, the build bundles the client with Vite (cached as in `wqf dev`) instead of copying the prebuilt bundle.

### Phase 10: Protected mode and a reference grading server (v2 scope)

- [ ] **S1. `mode: "protected"` build:** pages embed only the public quiz (G1); answer keys go to a separate `dist-private/` folder that is never deployed to the static host. The build fails if `dist-private` is inside the output folder.
- [ ] **S2. `web-quiz-framework/server`:** a framework-neutral request handler (Fetch `Request` → `Response`) running the same engine, so one implementation serves a Node server (`wqf serve`) and serverless functions (Cloudflare Workers, Netlify, Vercel). Endpoints:
  - `POST /attempts` starts an attempt and returns a signed attempt token, the question draw, and the deadline.
  - `POST /attempts/:id/check` grades one answer (immediate feedback).
  - `POST /attempts/:id/submit` grades the attempt and returns results, correct answers, and explanations.
- [ ] **S3. Server owns the attempt:** shuffle seed, pool draw, and timer are decided by the server; late submissions are graded as timed out; integrity events are reported to it.
- [ ] **S4. Remote grader in the client:** a `createRemoteGrader(endpoint)` that implements G2's interface, plus offline and error states in the UI. Correct answers and explanations appear only after the server returns them.
- [ ] **S5. Adapters:** storage (in memory by default; SQLite and a key-value store as examples) and auth (none, shared class code, or a signed token from the host site). Classroom features on top: a teacher results export (CSV) per quiz.
- [ ] **S6. Essays:** self-assessed long answers can't be secured, because the learner marks them. Protected mode offers keyword grading or a "needs teacher review" status that the teacher export shows.
