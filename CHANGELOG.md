# Changelog

All notable changes to `web-quiz-framework`. The project follows [Semantic Versioning](https://semver.org/); see "API Stability" in the README for what the version number covers. Before 1.0, a minor release (0.x.0) may contain breaking changes, and each one is listed under **Upgrading** below.

## 1.2.0 2026-12-24

### Added

- **Password gate.** optional `settings.password` in per-quiz config with `settings.password.secret` (required, the actual password) and `settings.password.message?` (optional, the message that shows on the gate). It gates start, resume and flashcard study. The secret lives in the answer key, never in the public quiz the learner sees. Unlock is in-memory only, so a refresh would spawn the gate again. See GUIDE §6.3.

## 1.1.0 - 2026-12-20

### Added

- **Search-engine output.** New config fields `siteUrl` (the site's origin), `socialImage`, and `alternates` (other-language versions of the site). With `siteUrl`, every page gets a canonical URL, `og:url`, `og:locale`, JSON-LD (`WebSite` and `Quiz`), and `hreflang` links; the build writes `sitemap.xml` (every quiz in every language version) and, for a site at `/`, `robots.txt`. `socialImage` adds `og:image` and `twitter:image` with a large Twitter card. New diagnostics: `E_SOCIAL_IMAGE_TYPE`, `E_SOCIAL_IMAGE_NOT_FOUND`, `E_SOCIAL_IMAGE_READ`. See GUIDE §8.5.
- **Docs site SEO.** Every docs page has a meta description, canonical URL, Open Graph and Twitter tags, and JSON-LD, and the docs pages and API reference are added to the demo site's `sitemap.xml`. The docs home page title no longer repeats the project name. `scripts/build-docs.ts` takes `--site-url` and `--sitemap`. Docs pages use a dedicated `assets/wqf-docs-og.png` as the docs site's social preview image.
- **Per-quiz social images.** A quiz can set its own `socialImage` (local PNG, JPG or WebP inside `quizzesDir`), used for `og:image`/`twitter:image` on that quiz's page instead of the site's; quizzes without one fall back to the site image, and the catalog always uses the site's. New diagnostics: `E_QUIZ_SOCIAL_IMAGE_TYPE`, `E_QUIZ_SOCIAL_IMAGE_NOT_FOUND`, `E_QUIZ_SOCIAL_IMAGE_OUTSIDE_ROOT`, and `W_SOCIAL_IMAGE_NO_SITE_URL` (warns when a social image is set without `siteUrl`). See SCHEMA and GUIDE §8.5. 

### Fixed

- **Markdown quizzes with colon directives no longer crash the parser.** A directive like `:::note` in the intro once parsed into a directive node, but the Markdown stringifier had no directive plugin and threw `Cannot handle unknown node`. The stringifier now handles directives, so such content parses instead of crashing (or is reported through usual diagnostics).
- **CSV exports escape `&`, `<` and `>` so Anki shows HTML tags literally.** Prompt and answer cells were written verbatim, so a prompt with `<h1>` or `<h2>` became actual headings in Anki. Cells now export `&lt;h1&gt;` and `&lt;h2&gt;` (GUIDE §10); Spreadsheet users see the entities for those characters.

### Security

- **SVG files containing active content are now rejected (`E_MEDIA_UNSAFE_SVG`).** Local `.svg` files were copied to the site as-is, so a `<script>`, event handler, unsafe links or `<foreignObject>` inside would execute when opened as a document on the site's origin. Builds now fail and copy nothing when an SVG file contains active content like them; clean SVGs, including ones with `<style>` are unaffected.
- **The short-answer regex checks also rejects flat variable-repeat sequences (`E_UNSAFE_REGEX`),** This already caught nested repeats such as `(a+)+$` in 1.0.0, but a flat sequence like `a?a?a?...` or repeated alternatives like `(a|aa)(a|aa)...` still backtracked exponentially and could freeze a learner's browser. Patterns with more than 3 variable repeats in total, or more than 3 groups containing alternatives, are now rejected too (SCHEMA §4.4).

### Upgrading

- If a build reports `E_MEDIA_UNSAFE_SVG`, get rid of the active content (`<script>`s, event handlers, `<foreignObject>` elements) from the SVG (or use a raster image).
- If `wqf validate` now reports `E_UNSAFE_REGEX` when it previously didn't, simplify the regex or list the answers in `acceptedAnswers` instead.

## 1.0.0 - 2026-12-19

### Added

- **Colored CLI output.** Diagnostics, `wqf <command>:` error prefixes, and the `validate` summary are colored when the stream is a terminal (cyan paths, red errors, yellow warnings, dim codes, green success). Color is off for pipes and files, when `NO_COLOR` is set, when `TERM=dumb`, and with the new `--no-color` flag; `FORCE_COLOR` turns it on for a pipe. Each stream is checked on its own, so `wqf build > log.txt` keeps colored errors on screen. Content written to stdout (`convert`, `import`, `export`, `validate --format json`) is never colored. Every command except `init` accepts `--no-color`.

### Security

- **`wqf build` only replaces an output folder that it made.** A non-empty `outDir` used to count as an earlier build when it had `index.html` and an `assets/` folder, which most static sites have, so pointing `outDir` at another site deleted it. Now only the `.wqf-build` marker that every build writes counts, and it must be a file. Otherwise the build stops with `E_UNSAFE_OUT_DIR` and names the missing marker.
- **Short-answer regexes can't freeze the learner's browser.** A `regexPattern` such as `^(a+)+$` takes exponentially long on some answers (catastrophic backtracking). Patterns with the shapes that cause this are now an error, `E_UNSAFE_REGEX`: a repeated group containing a repeat or alternatives, backreferences, repeat counts above 100, more than 3 unbounded repeats, or more than 200 characters (SCHEMA §4.4). The grader also skips the regex for answers longer than 500 characters (an accepted answer still matches).
- **A damaged saved attempt can't change which questions are asked.** Restoring progress used to keep any known question ids from the stored selection, so a partly corrupted or edited snapshot could drop questions, repeat them, or draw from a pool differently. The selection is a function of the attempt's seed, so it is now kept only when it equals what the seed produces, and rebuilt from the seed otherwise.

### Tests

- `tests/content/adversarial.test.ts` puts about 50 hostile payloads in every rich-text field of every question type: script and event handlers, `javascript:` and `data:` URLs in their encoded forms, SVG and MathML tricks (including mutation XSS), `<base>`/`<meta>`/`<link>`, overlaying styles, DOM clobbering, KaTeX `\href` and HTML extensions, and Shiki language names. It parses the output like a browser and checks the DOM twice, the second time after re-serializing it. It also checks that recursive KaTeX macros, deeply nested Markdown and HTML, and YAML alias bombs don't hang the build.
- `tests/schema/regex-safety.test.ts` lists safe and unsafe patterns and times every allowed pattern on hostile input.

### Upgrading

- If `wqf build` reports `E_UNSAFE_OUT_DIR` for an output folder an older version built, delete that folder once (or empty it) and build again; builds write the marker from then on.
- If `wqf validate` reports `E_UNSAFE_REGEX`, simplify the pattern (`^(\w+\s?)+$` becomes `^[\w\s]+$`) or list the answers in `acceptedAnswers`.

## 0.10.0 - 2026-12-16

### Changed

- **The site's `locale` must be a language tag** (BCP 47, such as `en`, `ar`, or `pt-BR`), like a quiz's `lang`. It used to accept any text, which ended up in `<html lang>` and in the browser's number and date formatting. `wqf validate` and `wqf build` now report anything else, and the config JSON Schema includes the pattern.
- **`basePath` must be a URL path**, such as `/` or `/my-repo/`: letters, digits, `-`, `_`, `.`, and `~` between slashes. A full URL used to become a broken path (`/https://cdn.example.com/q/`), and `..`, spaces, `?`, and `#` went into every asset link. The config reports anything else, and so does `wqf build --base` (`E_INVALID_BASE_PATH`, before anything is written). The config JSON Schema includes the pattern.
- **A quiz's `settings.pools` must name existing pools.** A pick for a pool that no question belongs to (often a typo such as `Security` for `security`) used to be ignored, so the real pool drew one question. It is now an error, `E_POOL_UNKNOWN`, listing the quiz's pools.
- **`locale` and quiz `lang` reject malformed tags** that have the right shape but that browsers refuse, such as `en-a`, `de-1`, or `en-US-US`.

### Upgrading

- If `wqf validate` reports `basePath must be a URL path`, keep only the path: `https://user.github.io/my-repo/` becomes `/my-repo/`.
- If it reports `E_POOL_UNKNOWN`, fix the spelling under `settings.pools` to match the questions' `pool`, or remove the entry.
- If it reports `locale must be a language tag`, write the tag with hyphens (`en_US` becomes `en-US`) or use the language's code instead of its name (`German` becomes `de`).

### Tests

- The browser tests also run on a phone (Playwright's Pixel 7 profile: touch and a 412px screen), as a second CI job. The tests use the question sheet, the filter disclosure, the docs menu, and the matching selects that phones get; the Arabic test checks the phone layout's mirroring; and the keyboard run answers matching with the selects.

## 0.9.3 - 2026-12-15

### Fixed

- **`--wqf-accent` recolors the whole Material palette.** Overriding it in custom CSS used to change only buttons, links, and focus rings, while chips, tonal buttons, the navigator, the cover placeholder, and the tinted surfaces stayed blue. The tonal, tertiary, and surface colors, the borders, the muted text, and the text on accent buttons are now computed from the accent (same tone, the accent's hue), in light and dark mode. The default colors are unchanged. Browsers without CSS relative colors (before Chrome 119, Firefox 128, Safari 18) keep the fixed default palette. `minimal`, `vibrant`, and `classic` keep their own palettes; their tertiary color now follows their accent.

## 0.9.2 - 2026-12-15

### Added

- **Indonesian** (`"locale": "id"`) joins the bundled translations.
- **Quiz `lang`.** A quiz written in another language than the site sets `lang` (a BCP 47 tag such as `en`, `ar`, or `pt-BR`). Its title, description, prompts, options, explanations, and text answers get that `lang` and its direction, on the quiz page and its catalog card, while buttons and labels follow the site's `locale`. An English quiz on an Arabic site now reads left to right, with its punctuation in place. `wqf convert` keeps it, and the JSON Schema includes it.
- `lang` on `CompiledQuiz` and on catalog entries (`data/catalog.json`).
- Direction detection reads script subtags: `pa-Arab` is right to left, `ar-Latn` left to right.
- The logo: a gear shaped like a question mark, with a wordmark (`assets/`). The README and the docs site show it, and the example site uses it as its logo and favicon.
- Message keys `footer.builtWith` ("Built with {framework} {version}") and `footer.links` (the label of the footer's link list), translated in every bundled language.

### Fixed

- The footer's "Built with web-quiz-framework" and its links' screen-reader label were English on every site. They now follow `locale` and `messages`.
- The footer's framework link is underlined, so it doesn't rely on color alone inside the sentence (WCAG 1.4.1; axe `link-in-text-block`).

### Changed

- The example quizzes set `lang: en`, so the Arabic demo shows them left to right.

### Documentation

- Screenshots of the example site in the README (catalog, a question with feedback, results, dark mode, the Arabic demo, a phone) and in the guide. `npm run docs:screenshots` regenerates them from the built examples.
- The documentation site copies images that pages reference and serves them from `images/`.

## 0.9.1 - 2026-12-14

### Added

- **Keyboard-only answering.** Every step from the intro to the results takes one key or one combination:
  - `Ctrl`/`Cmd + Enter` presses the screen's main button: Start, Check answer, Next, Finish, Finish anyway in the confirmation, Show answer on a flashcard, and a long answer's reveal and confirm steps.
  - `1`–`9` choose an option, a rubric criterion, or a self-assessment rating. `Space` shows a flashcard's answer.
  - `?` (or Settings → Keyboard shortcuts) lists the keys, with `⌘` on Apple devices and key names in the site's language. The quiz intro says so on devices with a mouse or trackpad.
  - Buttons announce their shortcuts to screen readers (`aria-keyshortcuts`).
- 21 message keys for the shortcuts list (`shortcuts.*`, `keys.*`), translated in every bundled language.
- **Custom catalog filters.** Category, difficulty, and tag are no longer the only filters: declare more in `quiz.config.json`, such as `"catalogFilters": [{ "key": "grade", "label": "Grade", "values": ["6", "7", "8"] }]`, and set them per quiz with `filters: { grade: 7 }` (a value or a list). The catalog adds a dropdown, a filter chip, and the value on quiz cards, and the search matches it. `wqf validate` and `wqf build` reject undeclared keys (`E_UNKNOWN_FILTER`) and values outside the declared list (`E_UNKNOWN_FILTER_VALUE`). `wqf convert` keeps them. Both JSON Schemas include the new fields.
- Message keys `catalog.all` and `catalog.filter.custom` for the custom filters, translated in every bundled language.
- Types `CatalogFilter` and `QuizFilters` in `web-quiz-framework/schema`.

### Changed

- `Ctrl`/`Cmd + Enter` on an answered, unchecked question now checks it (then a second press moves on). It used to skip to the next question without checking. With no answer it still moves on.
- `Shift + Enter` in a long answer's text box is a line break again; it used to go to the previous question. `Ctrl`/`Cmd + Shift + Enter` goes back from there.
- Revealing a long answer's self-assessment moves focus to its first criterion or rating.

### Fixed

- A browser test of the mobile Settings sheet measured its buttons while the sheet was still sliding in and failed on slower machines (CI).
- The browser tests stopped finding a system Chromium when Playwright's Firefox or WebKit was installed but its Chromium was not.

## 0.9.0 - 2026-12-14

Release candidate for 1.0: the public API, config shape, and quiz format are what 1.0 will freeze. [docs/UPGRADING.md](./docs/UPGRADING.md) collects every breaking change since 0.7.

### Upgrading

The package exports were trimmed to what the docs present as the API, before 1.0 freezes them (PLAN R3). If you imported one of the removed names, copy it into your code or open an issue describing what you use it for.

- **`web-quiz-framework/schema` no longer exports Zod schemas** (`QuizDocumentSchema`, `SiteConfigSchema`, the per-question and settings schemas), nor `DEFAULT_SITE_CONFIG`, `HEX_COLOR_PATTERN`, `QUIZ_ID_PATTERN`, or `QUESTION_ID_PATTERN`. Use `validateQuiz(input)` (new) instead of `QuizDocumentSchema.safeParse`, `parseSiteConfig(input)` instead of `SiteConfigSchema.parse`, and `parseSiteConfig({})` for the defaults.
- **`web-quiz-framework/engine`** no longer exports the per-type graders (`gradeSingleChoice` … `gradeCloze`; use `gradeQuestion`), the registries `QUESTION_GRADERS` and `ANSWER_VALIDATORS`, the shuffle and PRNG helpers (`shuffle*`, `createRng`, `mulberry32`, `fnv1a`, `selectPoolQuestionIds`, `Rng`, `PoolMember`), `resolveCorrectOrder`, `countWords`, `normalizeShortAnswer`, `ShortAnswerNormalizationOptions`, or `QuestionGrader`.
- **`web-quiz-framework`** no longer exports `CatalogApp`, `FlashcardApp`, `SettingsMenu` (and their props, `CatalogData`, `CatalogQuizEntry`), `htmlToText`, `dispatchQuizEvent` (listening to `wqf:*` events is the API), `formatMessage`, `useColorScheme`, or `resolveColorScheme`.

### Added

- `validateQuiz(input)` in `web-quiz-framework/schema`: checks a JSON quiz and returns `{ ok: true, quiz }` or `{ ok: false, issues }` with the codes `wqf validate` prints.
- `W_CONFIG_UNKNOWN_KEY`: an unknown field in `quiz.config.json` (often a typo) is reported as a warning instead of being dropped silently.
- `RichContent`, `MessagesProvider`, `createMessages`, and `useTranslate` are documented as API (GUIDE §8), with the rule that `RichContent` only takes compiled quiz HTML.
- [docs/UPGRADING.md](./docs/UPGRADING.md): every breaking change from 0.7 to 1.0 in one place.

### Changed

- Dependencies: Vite 8.4.3, typescript-eslint 8.75. The package stays on TypeScript 6.0 for 1.0: TypeScript 7 has no classic JS API yet, which the docs, lint, and type-declaration tools need.

## 0.8.1 - 2026-12-14

### Fixed

From an external bug hunt of 0.8.0 (`docs/BUG-HUNT-0.8.0.md`):

- **A per-quiz `customCss` symlink could publish a file from outside the quizzes folder.** The check now follows symlinks, as it already did for media (`E_QUIZ_CUSTOM_CSS_OUTSIDE_ROOT`).
- Math is part of accessible names: each formula gets a plain-text `aria-label`, so options that differ only in math ("About $20$ m", "About $200$ m") no longer all read "About m".
- An unclosed `:::directive` silently swallowed every following question. It is now an error that names the swallowed heading (`E_UNCLOSED_DIRECTIVE`); an unclosed directive at the end of the file gets a warning (`W_UNCLOSED_DIRECTIVE`).
- `wqf validate` passed sites that `wqf build` rejects. Without paths it now runs every check the build runs before writing (media, per-quiz CSS, files from other sites, output folder), and writes nothing; it accepts `-c` and `--allow-external-resources`.
- `gradeQuestion` and the short-answer, long-answer, and cloze graders threw on answers of the right type but the wrong shape; they now grade them as unanswered.
- A media file whose name starts with `..` (`..notes.png`) was rejected as outside the quizzes folder.
- `srcset` was stripped from images. Each candidate in an `<img>` or `<picture>` `<source>` `srcset` is now checked, copied, and rewritten like a `src` (remote ones follow `externalResources`; `data:` and other schemes are dropped with `W_MEDIA_SRCSET_DROPPED`), and `sizes` and `media` are kept.
- Parser diagnostics such as `E_UNKNOWN_QUESTION_TYPE` were printed without their file, line, and column.
- `themeSeed` with a theme other than `default` did nothing without saying so; the build and `wqf validate` now warn (`W_THEME_SEED_UNUSED`).

### Added

- `schemas/config.schema.json`: a JSON Schema for `quiz.config.json`, shipped in the package. Point `"$schema"` at it for editor autocomplete (GUIDE §7).
- `tests/api/public-surface.txt` lists the whole public API; a test fails when it changes, so every change to it is deliberate.

## 0.8.0 - 2026-12-14

### Upgrading

- **Files from other sites fail the build by default.** A remote image, audio, video, poster, or caption URL in a quiz, or an `@import`/`url()` to another site in `customCss`, now stops `wqf build` with `E_EXTERNAL_RESOURCE`. Download the files into the site, or allow their origins with `"externalResources": ["https://…"]` (or `true`) in `quiz.config.json`, or build with `--allow-external-resources` (GUIDE §5).
- **The default look changed.** The `default` theme is now the Material Design 3 Expressive design. To keep the previous look, set `"theme": "classic"` in `quiz.config.json` (or in a quiz's `settings`). Custom CSS that targeted the old default may need adjusting.
- The catalog shows a progress bar once a learner has started a quiz; set `"catalogProgress": false` to hide it.
- GUIDE §8.2 is now "Fonts"; the former §8.2 and §8.3 are §8.3 and §8.4.

### Added

- **Material Design 3 Expressive default theme** (contributed by @0kogg in #6): tonal surfaces, pill buttons, expressive shapes, spring motion for reordering (off with reduced motion), a mobile question sheet, and Google Sans Flex / Roboto Flex (bundled, OFL; shipped only when a page uses the `default` or `vibrant` theme and `fonts` doesn't replace them).
- `themeSeed` (site config and `settings.themeSeed`): a 6-digit hex color that generates the default theme's light and dark palette at build time.
- `cover` on a quiz (`{ src, alt }`): an image for its catalog card. Remote covers follow `externalResources`.
- `classic` theme: the previous default look.
- `catalogProgress` (site config): a progress bar under the catalog title counting the learner's finished quizzes (`"completed"`, the default) or passed ones (`"passed"`); `false` turns it off. It shows once a quiz has been started, on sites with more than one quiz.
- **Fonts** (`fonts` in `quiz.config.json`): self-hosted `.woff2`/`.woff` files, installed fonts, or a remote font stylesheet (`stylesheet`, needs `externalResources`) for body text, headings, and code. The build copies font files with hashed names, writes the `@font-face` rules, preloads the main ones, and caches them offline (GUIDE §8.2). New `--wqf-font-heading` token (defaults to the body font).
- `externalResources` config field and `--allow-external-resources` for `wqf build` and `wqf dev`. Allowed remote images get `referrerpolicy="no-referrer"` and `loading="lazy"`; offline builds warn about remote files.
- `<track>` caption files for audio and video.
- Examples: an integrity-mode classroom quiz (`examples/quizzes/integrity.md`), and French and Arabic (right-to-left) builds of the example site at `/fr/` and `/ar/` on the demo, with browser tests for both.
- README "API Stability" section, and this changelog.
- The package smoke test (`npm run test:package`) also builds a translated, offline-enabled site from the installed package.

### Changed

- The `default` theme is the new Material design (see Upgrading). The quiz page JavaScript budget went from 40 to 42 KB gzipped.
- Relative `footerLinks` resolve from the catalog, so they work on quiz pages too.
- A question with an empty answer (cleared text, no blanks filled) no longer counts as answered.
- The catalog search placeholder reads "Search quizzes…".
- Selects (catalog filters, matching on phones) have a themed chevron, and where the browser supports `appearance: base-select` their list is a styled menu.
- In the `default` theme, selected options, settings choices, and toggles are shown by their fill alone; outlines are kept for keyboard focus. Buttons square their corners while pressed.
- The backup and restore buttons in Settings sit further from the clear-data buttons.
- `QuizGrader` is marked experimental: implementing your own grader may change before the protected mode ships. The default local grader is unaffected.

### Fixed

- Pressed states on buttons only showed after the pointer left the button, because the hover rules came later in the stylesheet. Catalog cards' **Start quiz** pill now has hover, focus, and pressed states.
- Matching pairs in the results review show "left → right" on one line.
- The mobile question-list button's accessible name includes its visible "1/9" (WCAG 2.5.3).
- The code copy button's accessible name follows its state ("Copied", "Copying is off" in integrity mode) and is announced.
- A local `poster` image on a `<video>` was not copied into the site, so it never showed.
- A site built without `offline` removed the service worker of a parent site on the same origin (for example `/fr/` removing the one for `/`). It now removes only a worker registered for its own base path.
- `wqf dev` now rebuilds when a font file changes.

## 0.7.0 - 2026-12-13

### Upgrading from 0.6

- **`useQuiz().check()` and `finish()` return promises.** Grading now goes through a `QuizGrader`, which may be remote. Await them (`const result = await quiz.check(id)`), or ignore the return value if you only read state afterwards. `QuizPlayer`'s `onComplete` is unchanged.
- **`useQuiz().score` adds up the grades received so far.** Questions without a grade count as `unanswered`; before, every draft answer was graded. Use `isLocked(id)` / `getResult(id)` as before.
- **`getQuestionResult(state, questionId)`** (engine) lost its `quiz` argument; it reads the grade stored in the session.
- **Quiz pages embed the quiz in two blocks**, `wqf-quiz-data` (public part) and `wqf-quiz-key` (answer key). Code that read `wqf-quiz-data` directly should join them with `joinCompiledQuiz(data, key)` from `web-quiz-framework/engine`.
- **Saved drafts reset once.** The rejoined quiz has a new content hash, so an in-progress attempt saved by 0.6 starts over on the first visit. Best scores, attempt history, missed questions, and flashcard schedules are kept.
- **Difficulty labels and the reorder announcement are translatable messages** (`difficulty.*`, `question.moved`), and `flashcards.ratingLabel` became `flashcards.nextReview`. Sites that override `messages` for these should use the new keys.

### Added

- **Integrity mode** (`settings.integrity`): records leaving the page, leaving full screen, and copying question text; warns, or submits at a limit; lists the rules on the intro screen and shows an integrity log on the results screen and in share links. A deterrent for classroom tests, documented as such (GUIDE §6.2).
- **Attempt events**: `wqf:attempt-start`, `wqf:answer-checked`, `wqf:attempt-finish`, and `wqf:integrity` on `document`, with a versioned `detail` (GUIDE §6.3); `useQuiz({ onEvent })` for embedders.
- **`QuizGrader`** and `createLocalGrader`; `useQuiz({ grader })` and `<QuizApp grader>`.
- **Public data and answer key**: `splitCompiledQuiz` / `joinCompiledQuiz`, `PublicQuiz` and `AnswerKey` types.
- **Offline mode** (`offline: true`): a service worker caches the whole site (GUIDE §9.1).
- **Progress backup and restore** in Settings → Saved data.
- **Bundled translations**: Spanish, French, German, and Arabic, chosen by `locale`; right-to-left layouts for Arabic, Hebrew, Persian, and others. Dates and numbers follow the page language.
- Engine: `recordResult`, `recordSubmission`, `sessionScore`, `withLocalResults`, `needsSelfReview`, `isAnswer`, and the `QUESTION_GRADERS` / `ANSWER_VALIDATORS` registries; client: `QUESTION_COMPONENTS`.
- Tests: axe accessibility scans (light and dark), opt-in screenshot tests (`npm run test:visual`), an offline browser test, and lint rules for every module boundary in AGENTS.md.

### Changed

- The browser bundle no longer includes Zod, which saved about 28 KB of gzipped JavaScript on every page (a quiz page went from about 58 KB to 30 KB before the 0.7 features were added).
- `wqf dev` recompiles only changed quizzes and rebuilds the client only when framework sources change.
- The quiz runner, results screen, and generator are split into smaller modules (no behaviour change).
- Flashcard rating buttons use their visible text as the accessible name (WCAG 2.5.3).

### Fixed

- Saved progress with an answer `type` such as `"constructor"` was accepted as a valid answer.

## Earlier versions

Releases up to 0.6.1 have no changelog entries; see the git tags (`v0.4.1` … `v0.6.1`) and their commit messages.
