# Guide: Building Quiz Pages

This guide walks through creating a quiz site with `web-quiz-framework`: the workspace layout, authoring quizzes, configuring the site, theming, and deploying the generated pages. For the full data contract see [SCHEMA.md](./SCHEMA.md); for internal structure see [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## 1. Quick Start

```bash
# Scaffold a starter workspace (config, JSON + Markdown samples, custom CSS)
wqf init my-quiz-site
cd my-quiz-site

# Local preview with live reload (served from /, built in a temp folder; dist/ is untouched)
wqf dev

# Production build into ./dist
wqf build
```

Inside this repository the CLI runs through `npm run dev -- <command>` (for example `npm run dev -- build -c examples/quiz.config.json`).

## 2. Workspace Layout

```text
my-quiz-site/
├── package.json            # dev/build/validate scripts, pinned framework version
├── .gitignore              # node_modules/ and dist/
├── quiz.config.json        # Site configuration
├── quizzes/                # One .json or .md file per quiz
│   ├── welcome.json
│   ├── welcome.md
│   └── assets/             # Local media referenced by quizzes (create as needed)
│       └── diagram.png
├── styles/
│   └── custom.css          # Optional user overrides
└── dist/                   # Generated static site (deploy this)
```

Every `.json`/`.md` file under `quizzesDir` becomes one quiz page. Files prefixed with `_` and anything inside `assets/` are ignored.

## 3. Authoring a Quiz in Markdown

Markdown quizzes combine YAML frontmatter, level-2 headings with an attribute block, and `:::directive` containers.

```markdown
---
schemaVersion: "1.0"
id: my-first-quiz
title: My First Quiz
description: A short introduction to the framework.
tags: [demo]
settings:
  defaultFeedbackMode: immediate
  passingScore: 60
---

Welcome! This intro appears on its own start page.

## Which status code means Created? {#q1 type=single-choice points=1}

Which HTTP status code indicates a resource was created?

:::options
- [ ] `200 OK`
- [x] `201 Created`
- [ ] `204 No Content`
:::

:::explanation
`201 Created` confirms a request created a resource.
:::

## Select the primitives {#q2 type=multi-select points=2 scoring=partial}

Select all primitive types in JavaScript.

:::options
- [x] `string`
- [ ] `array`
- [x] `symbol`
:::

## Explain build-time rendering {#q3 type=long-answer points=4 minWords=10}

Explain why compiling Markdown at build time helps a static quiz site.

:::sample-answer
Compiling Markdown, math, and code at build time removes heavy parsers from the browser and sanitizes HTML once.
:::

:::rubric
- [2] Mentions a smaller client bundle
- [2] Mentions sanitization or faster rendering
:::
```

### Heading attributes

```markdown
## Title {#id type=single-choice points=2 scoring=partial}
```

- `#id` (required) sets the question id.
- `type` (required): `single-choice`, `multi-select`, `true-false`, `short-answer`, `long-answer`, `ordering`, `matching`, `terminal-output`, or `cloze`.
- Optional: `points`, `scoring=exact|partial`, `grading=self-assessment|keyword`, `caseSensitive`, `trim`, `normalizeWhitespace`, `minWords`, `maxWords`, `placeholder="..."`, `pool`, `command`, `shell`, `tags=a,b`, `answer=true|false`.

### Directives

| Directive | Used by | Contents |
| --- | --- | --- |
| `:::options` | `single-choice`, `multi-select`, `true-false`, `terminal-output` | Task list: `- [x] Correct`, `- [ ] Incorrect` |
| `:::answers` | `short-answer` | Bullet list of accepted answers; nested `:::regex` for a pattern |
| `:::sample-answer` | `long-answer` | Markdown model answer |
| `:::rubric` | `long-answer` | `- [2] Criterion` |
| `:::keywords` | `long-answer` | `- caching (weight=2)` |
| `:::order` | `ordering` | Numbered list in the correct order |
| `:::pairs` | `matching` | `` - left :: right `` (`\::` for a literal `::` on the left) |
| `:::distractors` | `matching` | Extra right-side values |
| `:::blanks` | `cloze` | `- {#id} answer, alternative` per blank (`\,` for a literal comma), optionally ending in `(caseSensitive=true placeholder="...")` |
| `:::hint` | any | Markdown hint |
| `:::explanation` | any | Markdown explanation |

List items in `:::options`, `:::order`, `:::pairs`, `:::rubric`, and `:::blanks` accept an optional `{#id}` prefix when you need a custom element id (for `:::blanks` it must match the `{{id}}` marker in the prompt).

There is no `correctOrder` syntax: write the `:::order` list in the correct order.

## 4. Authoring a Quiz in JSON

Both formats compile to the same canonical document, so pick whichever fits your workflow.

```json
{
  "schemaVersion": "1.0",
  "id": "my-first-quiz",
  "title": "My First Quiz",
  "questions": [
    {
      "id": "q1",
      "type": "single-choice",
      "prompt": "Which status code means **Created**?",
      "options": [
        { "id": "a", "text": "`200 OK`" },
        { "id": "b", "text": "`201 Created`" }
      ],
      "correctOptionId": "b"
    }
  ]
}
```

JSON authors get IDE autocomplete from `schemas/quiz.schema.json`. See [SCHEMA.md](./SCHEMA.md) for every field and grading formula.

## 5. Rich Content

Prompts, options, hints, explanations, sample answers, and rubric criteria support:

- **GFM**: tables, task lists, strikethrough, autolinks.
- **Math**: inline `$a^2$` and display `$$\int_0^1 x\,dx$$`.
- **Code**: fenced blocks with syntax highlighting (Shiki).
- **Media**: `![alt](./assets/diagram.png)`, plus raw `<audio>`, `<video>` (with an optional `poster` image), `<source>`, and `<track>` (captions) elements.

```markdown
![Pipeline diagram](./assets/pipeline.png)

<video controls src="./assets/demo.mp4" poster="./assets/demo.png">
  <track kind="captions" src="./assets/demo.vtt" srclang="en" label="English" default>
</video>
```

Relative media paths resolve against the quiz file's directory and must stay inside `quizzesDir` (a shared `quizzes/assets/` folder is fine). Only image, audio, video, and caption files (`png`, `jpg`, `jpeg`, `gif`, `webp`, `avif`, `svg`, `mp3`, `ogg`, `oga`, `wav`, `m4a`, `mp4`, `m4v`, `webm`, `ogv`, `vtt`) are accepted; a `poster` must be an image and a `<track>` a WebVTT (`.vtt`) file. Give every video with speech a captions track. Files are content-hashed, copied into the output site, and rewritten automatically. Responsive images work too: every candidate in an `<img>` or `<picture>` `<source>` `srcset` is checked and copied like a `src` (with `sizes` and `media` kept); a `data:` or other non-web candidate is dropped with a warning.

### Files from other sites

By default the build **fails** when a page would load a file from another site: a remote image, audio, video, poster, or caption URL in a quiz, an `@import` or `url()` in `customCss`, or a remote font stylesheet (`E_EXTERNAL_RESOURCE`, naming the file and the URL). Self-hosted files keep readers' IP addresses away from third parties, work offline, and don't disappear when the other site changes. Ordinary links (`[text](https://…)`) are not affected.

To allow remote files, list the sites in `quiz.config.json`:

```json
"externalResources": ["https://upload.wikimedia.org", "https://fonts.googleapis.com", "https://fonts.gstatic.com"]
```

An entry is an origin (scheme, host, and port, no path), and only exact matches are allowed. `"externalResources": true` allows every site, and `wqf build --allow-external-resources` (or `wqf dev --allow-external-resources`) does the same for one build. Remote images get `referrerpolicy="no-referrer"` (the other site isn't told which page linked them) and `loading="lazy"`. With `offline` on, the build warns that remote files won't be available offline. `wqf validate` with quiz paths checks the quiz files only; run it without paths (below) to check remote files too. Everything is compiled and sanitized at build time, so the browser ships no Markdown, math, or highlighting runtime.

Use `![Diagram of a loop](./assets/loop.png)` in a question prompt or in an option's Markdown text. Image-only answer options need descriptive alt text so learners can distinguish them with a screen reader. For a catalog card illustration, set the quiz-level `cover` object with `src` and `alt` in JSON or YAML frontmatter. Use `alt: ""` for a decorative cover.

### Question pools, variants & exam mode

Questions can belong to a pool. Each attempt draws `settings.pools[<pool>]` of its members (default `1`), so retakes show different variants while non-pool questions always appear:

```markdown
## Variant A {#q1a type=single-choice pool=security}
...
## Variant B {#q1b type=single-choice pool=security}
...
```

```yaml
settings:
  pools:
    security: 1
  timeLimitSeconds: 600
```

Every name under `pools` must be the `pool` of at least one question, so a typo such as `Security` is an error (`E_POOL_UNKNOWN`) instead of silently drawing one question.

The draw is deterministic per attempt seed and is persisted with the attempt. `timeLimitSeconds` enables exam mode: a countdown appears in the top bar and the attempt is submitted automatically when it reaches zero.

## 6. Generated Pages

`wqf build` emits:

```text
dist/
├── index.html                    # Catalog of all quizzes
├── data/catalog.json             # Metadata for catalog filtering
├── assets/                       # Client bundles, CSS, KaTeX, media
└── quizzes/<slug>/
    └── index.html                # One page per quiz (payload embedded)
```

Each quiz page contains its compiled quiz payload, so it runs from any static file server with no backend.

![The catalog page of the example site: search, category, difficulty, and tag filters, and three quiz cards](./images/catalog.png)

> **Answers are public.** The embedded payload includes the answer key, because grading happens in the browser. Anyone can read it in the page source, so use quizzes for practice and self-study, not for exams whose results must be trusted. The framework deliberately does not obfuscate answers: scrambling would only look like security.

### 6.1 Results, history & sharing

![The results page: the score, a Passed badge, Retry quiz, Study with flashcards, and Copy share link buttons, and the per-question review](./images/results.png)

The results screen also provides:

- **Performance by tag**, computed from each question's `tags` (weakest tags first).
- **Attempt history** (last 20 attempts per quiz) with **JSON** and **CSV** export.
- **Copy share link**, which encodes the attempt summary in the URL fragment (`#wqf-result=...`); opening that link shows a read-only shared result.
- A **missed-question queue** stored locally: non-correct questions are remembered, mastered ones are removed, and the catalog card shows how many are left to review.
- A **flashcard study mode** with spaced repetition: rates Again/Hard/Good/Easy schedule each card, and due cards are reviewed first.
- A **Print / handout** action in the settings menu (renders every question before printing) backed by a dedicated print stylesheet.
- **Back up progress** and **Restore from backup** in Settings → Saved data. The backup is a JSON file with this site's progress, history, missed questions, flashcard schedule, and preferences, so learners can move to another browser or device. Restoring checks the file first, keeps only recognised entries, and asks before replacing anything. A backup also works on a copy of the site under another base path.

### 6.2 Integrity mode

Set `settings.integrity` on a quiz (see SCHEMA.md §2) to record when a learner leaves the quiz while answering: switching tabs, windows, or apps, leaving full screen, and copying question text.

```json
"settings": {
  "integrity": { "focusLoss": "submit", "maxFocusLoss": 3, "fullscreen": true, "blockCopy": true }
}
```

- The intro screen lists exactly what is monitored before the quiz starts. Flashcards (which show the answers) are offered only after the attempt.
- `focusLoss: "warn"` shows a warning each time; `"submit"` also says how many leaves remain and submits the attempt at `maxFocusLoss`; `"log"` only records.
- The results screen shows an **Integrity log** (counts, and each event with its time and question), and share links include the counts.
- Pasting is never blocked, because dictation and other assistive tools paste. There is no devtools detection: the known tricks misfire on normal setups and are easy to get around.

**It is a deterrent, not security.** A static quiz page contains its answer key, and a determined learner can read it before starting or use a second device. Use it for classroom practice tests where a visible record and a clear rule are enough. A protected mode that keeps answers on a grading server is on the v2 roadmap (PLAN.md, Phase 10).

### 6.3 Password gate

Set `settings.password` on a quiz (see SCHEMA.md §2) to gate starting, resuming, and flashcard study behind a password prompt:

```json
"settings": {
  "password": { "secret": "kata-sandi-guweh", "message": "enter the password here!" }
}
```

- `secret` is the password; minimum length 1. It is stored as plain text in the compiled page's answer key, never in the public part the learner sees before unlocking.
- `message` is optional plain text shown above the password field. When omitted, the bundled `password.message` catalogue text is used. Per-quiz `message` wins over the site/global catalogue text; title, buttons, and error text always come from the catalogue.
- The intro screen stays public; clicking Start, Resume/Start over, or Study with flashcards opens the password dialog first. Entering the right password starts the quiz; a wrong password shows an error and keeps the dialog open. Cancel returns focus to the Start button and does not start the quiz.
- Unlock is in-memory only and never saved to localStorage or the session snapshot, so a refresh re-prompts. That's an accepted v1 cost.

**It is a deterrent, not security.** The static page embeds its answer key next to the public quiz, so the password deters casual access — a student idly opening a classmate's quiz — not exam security. Anyone who can read the page source can also read the secret, so do not build hashing or attempt lockouts client-side: they would evaporate on reload. A protected mode that keeps answers on a grading server is on the v2 roadmap (PLAN.md, Phase 10).

### 6.4 Attempt events

Quiz pages dispatch `CustomEvent`s on `document`, so a site can react to attempts (for example, send results to its own endpoint from an `analyticsSnippet`) without changing the framework:

| Event | `detail` (always includes `version: 1`) |
| --- | --- |
| `wqf:attempt-start` | `quiz` (slug), `seed`, `questionIds`, `feedbackMode` |
| `wqf:answer-checked` | `quiz`, `result` (`questionId`, `type`, `status`, `points`, `maxPoints`, `details`) |
| `wqf:attempt-finish` | `quiz`, `summary` (`score`, `maxScore`, `percentage`, `passed`, `completedAt`), `results`, `integrity` (when on) |
| `wqf:integrity` | `quiz`, `event` (`kind`, `at`, `questionId`), `action` (`none`, `warn`, `submit`) |

```html
<script>
  document.addEventListener("wqf:attempt-finish", (event) => {
    navigator.sendBeacon("/my-results", JSON.stringify(event.detail));
  });
</script>
```

New fields may be added to a `detail` without changing `version`; removing or changing one bumps it. The events come from the learner's browser, so treat them as reports, not proof.

## 7. Site Configuration (`quiz.config.json`)

For autocomplete and checking in your editor, point `$schema` at the JSON Schema shipped with the package: `"$schema": "./node_modules/web-quiz-framework/schemas/config.schema.json"`. A field the framework doesn't know (often a typo such as `themeseed`) is ignored with a warning, `W_CONFIG_UNKNOWN_KEY`, so a config written for a newer version still builds.

| Field | Default | Purpose |
| --- | --- | --- |
| `title` | `"Web Quiz Framework"` | Site title |
| `description` | `""` | Catalog subtitle |
| `quizzesDir` | `"./quizzes"` | Where quiz files live |
| `outDir` | `"./dist"` | Build output (deleted and recreated on each build; must be empty or an earlier build's output) |
| `basePath` | `"/"` | URL path the site is served under (e.g. `"/my-repo/"` on GitHub Pages): letters, digits, `-`, `_`, `.`, and `~` between slashes. A full URL (`https://…`), `..`, `?`, or `#` is an error. |
| `theme` | `"default"` | `default`, `minimal`, `vibrant`, or `classic` |
| `themeSeed` | — | Optional 6-digit hex color (`#RRGGBB`) generating a build-time Material Design 3 tonal palette for `default` |
| `colorScheme` | `"auto"` | `auto` (browser preference), `light`, or `dark` |
| `customCss` | — | Stylesheet(s) injected into `@layer wqf-overrides` (string or string[]) |
| `favicon` | built-in inline icon | Browser tab icon (path relative to the config file) |
| `logo` | — | Image shown beside the catalog title (path relative to the config file) |
| `siteUrl` | — | The site's public origin (`https://example.com`, no path). Turns on search-engine output (see §8.5) |
| `socialImage` | — | PNG, JPG, or WebP shown in social link previews (path relative to the config file); needs `siteUrl`. Quizzes use the site image unless they set their own `socialImage` (a path relative to the quiz file that must stay inside `quizzesDir`; `E_QUIZ_SOCIAL_IMAGE_*` otherwise). If any `socialImage` is set without `siteUrl`, the build warns `W_SOCIAL_IMAGE_NO_SITE_URL` once per file and writes no OG tags. |
| `alternates` | `[]` | The same site in other languages, `{ locale, href }` with `href` relative to this site (`"../fr/"`); needs `siteUrl` (see §8.5) |
| `footerText` | framework attribution | Custom footer sentence as plain text (HTML is escaped; replaces the default "Built with…") |
| `footerLink` | `true` | Link the default attribution to the framework repository |
| `footerLinks` | `[]` | `{ label, href, icon? }` footer links (`icon`: `github`, `npm`, or `link`; relative paths resolve from the site catalog on every page) |
| `analyticsSnippet` | — | Trusted HTML/JS injected before `</body>` (analytics hook) |
| `locale` | `"en"` | BCP 47 language tag (`"en"`, `"ar"`, `"pt-BR"`) for `<html lang>`, the text direction, the UI language, and number and date formats (bundled: `en`, `es`, `fr`, `de`, `id`, `ar`; see §8.1). Other text, such as `en_US` or `German`, is an error. |
| `messages` | `{}` | Overrides for framework UI strings (see below) |
| `includeSources` | `false` | Embed each quiz's source file in the catalog for an expandable source viewer |
| `catalogProgress` | `"completed"` | Progress bar under the catalog title: `"completed"` counts quizzes finished at least once, `"passed"` counts quizzes whose best score passed, `false` hides it. It appears once the learner has started a quiz, on sites with more than one quiz, and always counts every quiz (not only those matching the search or filters) |
| `catalogFilters` | `[]` | Extra catalog dropdowns beside category, difficulty, and tag: `{ key, label, values? }` (see "Custom catalog filters" below) |
| `offline` | `false` | Install a service worker so the site works offline after the first visit (see §9.1) |
| `externalResources` | `false` | Files from other sites the pages may load: `false`, `true`, or a list of origins (see §5, "Files from other sites") |
| `fonts` | `{}` | Self-hosted, installed, or remote fonts for body text, headings, and code (see §8.2) |

Paths are resolved relative to the config file, so `wqf build -c examples/quiz.config.json` works from any directory.

#### Custom catalog filters

Category, difficulty, and tag are built in. To filter by something else, such as grade or subject, declare it in the config and set it in each quiz:

```json
"catalogFilters": [
  { "key": "grade", "label": "Grade", "values": ["K", "1", "2", "3", "4", "5", "6"] },
  { "key": "subject", "label": "Subject" }
]
```

```yaml
# quiz frontmatter (JSON: "filters": { "grade": ["5", "6"], "subject": "Math" })
filters:
  grade: [5, 6]
  subject: Math
```

- `key` is what quizzes write under `filters`: lowercase letters, digits, and hyphens. `category`, `difficulty`, `tag`, `tags`, and `search` are taken.
- `label` names the dropdown, its filter chip, and the value on quiz cards ("Grade: 5, 6"). Write it in the site's language; it isn't translated.
- `values` (optional) lists the allowed values in dropdown order. A quiz using any other value fails `wqf validate` and `wqf build`, which catches typos. Without it, any value is allowed and the dropdown sorts them, numbers by value (2 before 10).
- A quiz can list several values; it matches when any of them is chosen. Quizzes without the filter show only under "All".
- The dropdown lists only values some quiz uses, and a filter no quiz uses isn't shown. The catalog search also matches filter values.

## 8. Theming

Built-in presets: **default** (Material Design 3 Expressive: tonal surfaces, pill action buttons, structured 12px–20px containers, expressive shape contrast), **minimal** (flat editorial), **vibrant** (rounded, saturated), and **classic** (the original sharp, 2px-bordered academic theme). Set `themeSeed` (for example `"#6750A4"`) to generate a custom light/dark Material Design 3 tonal palette at build time with zero client JavaScript. Set the site theme in the config or override it per quiz with `settings.theme` (`"default"` inherits the site theme) and `settings.themeSeed`.

Custom CSS wins without `!important` because it is appended to the last cascade layer:

```css
:root {
  --wqf-accent: #7c3aed;
  --wqf-radius-md: 0.25rem;
}

.wqf-quiz-card {
  border-width: 2px;
}
```

Setting `--wqf-accent` on `:root` recolors the whole palette of the `default` theme: buttons, chips, tonal containers, the question navigator, the cover placeholder, and the tinted surfaces all take the accent's hue, in light and dark mode. Use `light-dark()` to give each mode its own accent (`--wqf-accent: light-dark(#7c3aed, #c4b5fd)`); a single color is used in both, and a dark accent reads poorly on the dark background. Set it on `:root`, not on an inner element: the derived colors are computed where the accent is set. `themeSeed` does the same at build time with Material's own tonal palette. The `minimal`, `vibrant`, and `classic` themes keep their own palettes and change only the accent.

Core tokens include `--wqf-bg`, `--wqf-surface`, `--wqf-text`, `--wqf-accent`, `--wqf-correct`, `--wqf-partial`, `--wqf-incorrect`, `--wqf-radius-md`, `--wqf-font-sans`, `--wqf-font-heading`, and `--wqf-font-mono`.

Per-quiz overrides: set `customCss` on a quiz (frontmatter or JSON; a string or an ordered array of `.css` paths inside `quizzesDir`) to load stylesheets only on that quiz's page - not on its catalog card. They are appended to `@layer wqf-overrides` after the site-level custom CSS. `settings.colorScheme` (or `theme`) can likewise override the site appearance for that quiz.

### 8.1 Translating the UI

The framework's own labels (buttons, statuses, settings, catalog controls) are English by default. Set `locale` to use a bundled translation: **Spanish** (`es`), **French** (`fr`), **German** (`de`), **Indonesian** (`id`), or **Arabic** (`ar`). A regional tag such as `fr-CA` uses `fr-ca.json` if the framework ships one, else `fr.json`; a language with no bundled file stays English. Question content is authored in whatever language you like.

`messages` overrides single strings on top of the bundled translation, or translates the UI into a language the framework doesn't ship:

```json
{
  "locale": "de",
  "messages": {
    "intro.start": "Los geht's"
  }
}
```

Keys are listed in `src/client/i18n.tsx` (`EN_MESSAGES`), and the bundled translations live in `locales/<language>.json`. Unknown keys are ignored, missing ones fall back to English, and `{placeholder}` tokens are substituted. Numbers and dates follow `locale` too.

Right-to-left languages (Arabic, Hebrew, Persian, Urdu, and others) get `dir="rtl"`: the layout mirrors, arrows point the reading direction, and code, keyboard keys, and math stay left to right.

A quiz written in another language than the site sets `lang` in its frontmatter (JSON: `"lang": "en"`):

```yaml
---
schemaVersion: "1.0"
id: http-basics
title: HTTP Basics
lang: en
---
```

The quiz's own text (title, description, prompts, options, explanations, and the learner's typed answers) then carries that language and its direction, on the quiz page and on its catalog card, while buttons and labels follow the site's `locale`. Without it, an English quiz on an Arabic site inherits right to left, and a sentence's final period shows at its start.

### 8.2 Fonts

The `default` and `vibrant` themes use Google Sans Flex for headings and Roboto Flex for text, bundled with the framework (Latin and Latin Extended; other scripts use the system fonts). `minimal` and `classic` use system fonts. Setting `fonts.sans` or `fonts.heading` replaces the bundled face for that role, and the build leaves its files out.

`fonts` sets the font for body text (`sans`), headings (`heading`), and code (`mono`). Each entry names a family and, to self-host it, lists its files (paths relative to the config):

```json
"fonts": {
  "sans": {
    "family": "Inter",
    "files": [
      { "path": "./fonts/Inter-Variable.woff2", "weight": "100 900" },
      { "path": "./fonts/Inter-Italic-Variable.woff2", "weight": "100 900", "style": "italic" }
    ]
  },
  "heading": { "family": "Fraunces", "files": [{ "path": "./fonts/Fraunces.woff2", "weight": 700 }] },
  "mono": { "family": "JetBrains Mono", "files": [{ "path": "./fonts/JetBrainsMono.woff2" }] }
}
```

| File field | Default | Purpose |
| --- | --- | --- |
| `path` | — | A `.woff2` or `.woff` file (convert TTF/OTF first; the build checks the file really is one) |
| `weight` | — | `400`, or a range for variable fonts such as `"100 900"` |
| `style` | `"normal"` | `normal` or `italic` |
| `unicodeRange` | — | Characters the file covers, e.g. `"U+0600-06FF"` for an Arabic-only file |

The build copies each file to `assets/fonts/` with a content hash in its name, writes the `@font-face` rules (with `font-display: swap`), and preloads the first `sans` and `heading` file. Each family falls back to the system fonts, so a missing character (or a font that fails to load) still shows text. Leave out `files` to use a font installed on the reader's device: `"heading": { "family": "Georgia" }`. Set `heading` to replace the theme's heading font. The fonts come before `customCss`, which can still change the `--wqf-font-*` tokens. Fonts are part of the site, so `offline` caches them too.

Check a font's licence allows self-hosting (open fonts such as those on [Fontsource](https://fontsource.org/) do). The family name only accepts letters, digits, spaces, `_`, `.`, and `-`.

**Remote fonts** (Google Fonts and similar): set `stylesheet` to the provider's CSS URL and allow both the stylesheet's site and the one serving the font files in `externalResources`:

```json
"externalResources": ["https://fonts.googleapis.com", "https://fonts.gstatic.com"],
"fonts": {
  "sans": { "family": "Inter", "stylesheet": "https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap" }
}
```

Every page view then sends readers' IP addresses to the font host, and the fonts are missing offline, so self-hosting is better when you can: download the files from Fontsource or [google-webfonts-helper](https://gwfh.mranftl.com/fonts). The build checks the stylesheet's URL, not the font URLs inside it.

### 8.3 Static Fallbacks & Sharing

Every page ships without extra configuration:

- `<noscript>` content: the quiz title, description, and intro (or the full quiz list on the catalog page) plus an "enable JavaScript" note, so the page is still meaningful without the client runtime.
- Open Graph and Twitter meta tags (`og:title`, `og:description`, `og:type`, `og:site_name`, `twitter:card`) for link previews.
- A built-in inline favicon unless `favicon` is configured.

### 8.4 Embedding the Client

The same components and state layer can be used inside your own Preact site (React apps via `preact/compat`):

```tsx
import { QuizProvider, QuestionView, useQuizContext } from "web-quiz-framework";
import "web-quiz-framework/styles.css";

function CurrentQuestion() {
  const quiz = useQuizContext();
  const question = quiz.currentQuestion;
  if (question === undefined) return null;
  return (
    <QuestionView
      question={question}
      answer={quiz.answers[question.id]}
      onChange={(answer) => quiz.setAnswer(question.id, answer)}
      result={quiz.getResult(question.id)}
      showCorrectAnswer
      seed={quiz.quiz.slug}
    />
  );
}

export function App({ quiz }) {
  return (
    <QuizProvider quiz={quiz}>
      <CurrentQuestion />
    </QuizProvider>
  );
}
```

Or call `useQuiz({ quiz })` directly and skip the provider. It returns the session, the presented questions (pools applied), the current index, answers, the score so far, and the actions `setAnswer`, `check`, `next`, `previous`, `goTo`, `finish`, `retry`, `setFeedbackMode`, `setDeadline`, and `recordIntegrity`.

`check(id)` and `finish()` return promises (since 0.7), because grading goes through a `QuizGrader` (`check` one question, `submit` the attempt). The default, `createLocalGrader(quiz)`, grades in the browser with the engine; pass `useQuiz({ quiz, grader })` (or `<QuizApp grader={…} />`) to grade elsewhere (implementing your own grader is experimental until the protected mode ships; see the README's "API Stability"). `grading` is true while the grader is working. Grades are stored in the session as they arrive.

Available entry points:

| Import | Contents |
| --- | --- |
| `web-quiz-framework` / `web-quiz-framework/client` | Components, `useQuiz`, `QuizProvider`, `useQuizContext`, i18n helpers |
| `web-quiz-framework/engine` | Sessions, `gradeQuestion`, `joinCompiledQuiz`/`splitCompiledQuiz`, the integrity log |
| `web-quiz-framework/schema` | TypeScript types, `validateQuiz`, `parseSiteConfig`, and the value lists (`QUESTION_TYPES`, `THEME_NAMES`, …) |
| `web-quiz-framework/styles.css` | Framework styles (including the theme presets) |

`useQuiz` and the components expect a `CompiledQuiz` payload. A generated page embeds it in two parts, the public quiz (`wqf-quiz-data`) and its answer key (`wqf-quiz-key`); `joinCompiledQuiz(data, key)` from `web-quiz-framework/engine` puts them back together, and `splitCompiledQuiz` takes one apart.

Embedding notes:

- For a one-line embed use `<QuizPlayer quiz={quiz} />`; it renders a compact one-question-at-a-time player with feedback, navigation, and a result summary. The lower-level pieces remain available for fully custom interfaces.
- `persist` defaults to `true` (attempt progress is saved to `localStorage`); pass `persist: false` for stateless embeds. When several players for the same quiz share a page, give each a distinct `storageKey`.
- `getResult(id)` returns `undefined` until that question is checked. Use `isLocked(id)` or `hasResult(id)` for that decision - `score.results` always has an entry per presented question; ones without a grade yet count as `unanswered`.
- `onEvent` receives the attempt events described in §6.4.
- `QuestionView` renders only the question body. Feedback, progress, navigation, and results are separate exports you compose (`QuestionFeedback`, `ResultsView`, …).
- `RichContent` renders a compiled prompt, option, or explanation in your own markup. It inserts the HTML as-is, which is safe only for HTML from a `CompiledQuiz` (sanitized at build time). Never pass it user input.
- For a UI in another language, wrap your components in `<MessagesProvider messages={createMessages(overrides)}>` (overrides keyed like `locales/<language>.json`), and use `useTranslate()` for your own text with the same catalogue.
- To check a JSON quiz in code, call `validateQuiz(JSON.parse(source))` from `web-quiz-framework/schema`: it returns `{ ok: true, quiz }` or `{ ok: false, issues }` with the codes `wqf validate` prints. The Zod schemas aren't exported; editors get autocomplete from `schemas/quiz.schema.json`.
- Import `web-quiz-framework/styles.css` for the default look, then override `--wqf-*` tokens (or use your own markup) for a custom theme.

A generated TypeDoc reference for all three entry points is available with `npm run build:api`; the deployed docs site serves it at `/docs/api/`.

### 8.5 Search Engines (`siteUrl`)

Set `siteUrl` to the origin you deploy to (`"https://quizzes.example.com"`, or `"https://user.github.io"` for a GitHub Pages project site; the path comes from `basePath`) and the build also writes:

- `<link rel="canonical">`, `og:url`, and `og:locale` on every page.
- `schema.org` JSON-LD: `WebSite` on the catalog and `Quiz` on each quiz page.
- `sitemap.xml` listing the catalog and every quiz.
- `og:image` and `twitter:image` (with `twitter:card` set to `summary_large_image`) when `socialImage` is set. Use about 1200×630.
- `robots.txt` pointing at the sitemap, only when `basePath` is `/`: crawlers read `robots.txt` at the root of a host only, so a project site at `/my-repo/` can't have one. Submit its `sitemap.xml` in Google Search Console or Bing Webmaster Tools instead.

For one site in several languages, build each language from its own config and list the others in `alternates`, with `href` relative to the current site:

```json
{ "siteUrl": "https://user.github.io", "basePath": "/quizzes/", "locale": "en",
  "alternates": [{ "locale": "fr", "href": "./fr/" }] }
```

Every page then carries `hreflang` links, and `sitemap.xml` lists each language version with its alternates. The sites must use the same quiz slugs, since each page links to the same slug on the other site. Without `siteUrl`, none of this is written, and `wqf dev` never writes it.

## 9. Building & Deploying

```bash
wqf build                       # dist/ with base path "/"
wqf build --base /my-quizzes/    # deploy under a subpath
wqf build -o public             # custom output directory
wqf build --allow-external-resources   # allow files from other sites for this build (§5)
```

Upload `dist/` to GitHub Pages, Netlify, Cloudflare Pages, S3, or any static host. For a GitHub Pages project site at `https://user.github.io/my-repo/`, set `basePath` (or `--base`) to `/my-repo/`.

### 9.1 Offline use

Set `"offline": true` to make the site work without a network after the first visit, which suits flashcard study on the go. The build then writes `sw.js`, a service worker that caches every page and asset of the site:

- Pages load from the network when it is available, so a new deploy shows at once, and from the cache otherwise. Scripts, styles, and media load from the cache.
- Each build gives the cache a new name based on the site's contents; the next visit after a deploy downloads the new files and deletes this site's older cache.
- Service workers need HTTPS (or `localhost`). Every static host above serves HTTPS.
- `wqf dev` never installs one, and building with `offline` turned off again removes a worker an earlier build installed.

Learners' progress is kept in the browser either way; offline mode only affects loading the site.

## 10. Validating and Converting

```bash
wqf validate                           # Check the whole site like wqf build, without writing it
wqf validate quizzes/                  # Check the quiz files in a folder
wqf validate quizzes/intro.md --format json
wqf convert quizzes/intro.md --to json  # Markdown -> canonical JSON
wqf convert quizzes/intro.json --to md -o quizzes/intro.md
wqf import cards.csv -o quizzes/cards.json       # CSV Q/A -> quiz
wqf import anki-export.txt --to md -o quizzes/anki.md # Anki text export
wqf export quizzes/intro.json --format csv       # Question table
wqf export quizzes/intro.json --format qti -o qti-package
wqf export quizzes/intro.json --format scorm -o scorm-package
```

`wqf validate` with paths checks each quiz file: its syntax, the schema, and the Markdown structure (for example an unclosed `:::options` that swallows the next question, `E_UNCLOSED_DIRECTIVE`). Without paths it reads `quiz.config.json` (or `-c <file>`) and runs every check `wqf build` runs before writing: media files, per-quiz `customCss`, files from other sites (`--allow-external-resources` works here too), and the output folder. It writes nothing. Use it in CI to catch everything the build would reject.

`validate` exits `0` when everything is valid and `1` with file/line/column diagnostics otherwise.

**Colored output.** On a terminal, diagnostics, error messages, and the `validate` summary are colored. Color is off when output goes to a pipe or file, when the `NO_COLOR` environment variable is set to anything, when `TERM=dumb`, and when you pass `--no-color` (every command except `init` accepts it). `FORCE_COLOR=1` turns it on for a pipe, for example in a CI log that renders color; `--no-color` and `NO_COLOR` still win. Stdout and stderr are checked separately, so `wqf build > log.txt` still colors errors on screen. Quiz content that `convert`, `import`, and `export` write to stdout, and `validate --format json`, are never colored.

**CSV export.** Prompt/answer cells escape `&`, `<` and `>` as HTML entities so HTML-rendering importers like Anki show tags such as `<h1>` literally; spreadsheet users will see the entities for those characters.

**QTI export.** `--format qti` writes `imsmanifest.xml`, `assessment-test.xml`, one `items/Q_<id>.xml` per question, the quiz's media under `media/`, and `wqf-id-map.json`. Content is exported as compiled XHTML (math as MathML, code without highlighting). QTI identifiers must start with a letter, so ids get prefixes (`Q_` questions, `O_` options, `I_` ordering items, `L_`/`R_` matching sides) and other characters become `_`; `wqf-id-map.json` maps them back. `shuffleOptions` and `shuffleQuestions` carry over, and ordering items are always shuffled. Scoring matches the framework for choice, true/false, ordering, matching, and cloze questions (including `scoring: partial`). What QTI can't express:

- Short-answer regexes (`regexPattern`) are not exported; only `acceptedAnswers` are scored, and whitespace isn't normalized.
- Long-answer questions have no automatic scoring (keyword mode included); they're for manual marking.
- Question pools, hints, explanations, and feedback mode are not exported.

## 11. Troubleshooting

| Diagnostic | Fix |
| --- | --- |
| `E_TOO_SMALL` at `questions[i].options` | Choice questions need at least 2 options |
| `E_UNKNOWN_OPTION_ID` | `correctOptionId(s)` must exist in `options` |
| `E_RUBRIC_TOTAL_MISMATCH` | Rubric points must sum to the question's `points` |
| `E_MEDIA_NOT_FOUND` | The relative image/audio/video path does not exist next to the quiz |
| `W_UNKNOWN_CODE_LANGUAGE` | A code block's language isn't known to Shiki (check for typos); it is shown unhighlighted |
| `W_UNANCHORED_REGEX` | A short-answer regex without `^...$` matches anywhere (`443` accepts `14435`); anchor it unless that's intended |
| `E_UNSAFE_REGEX` | The short-answer regex could take so long on some answers that the page freezes, for example a repeated group with a repeat inside (`(a+)+`). Simplify it, or list the answers in `acceptedAnswers` instead (SCHEMA §4.4 lists the rules) |
| `E_UNSUPPORTED_REGEX_FLAGS` | Markdown `/pattern/flags` supports no flags (case-insensitivity comes from `caseSensitive`) |
| `E_CLOZE_BLANK_NOT_RENDERED` | A cloze `{{id}}` appears only inside code or math, so no input would be shown |
| `E_MEDIA_OUTSIDE_ROOT` | Media paths must be relative and stay inside `quizzesDir` |
| `E_MEDIA_TYPE` | Only image, audio, video, and `.vtt` files can be embedded |
| `E_MEDIA_UNSAFE_SVG` | An embedded `.svg` file contains a script, event handler, or unsafe link; remove the active content from the SVG |
| `E_POOL_UNKNOWN` | `settings.pools` names a pool that no question's `pool` uses (check the spelling and case) |
| `E_POOL_TOO_SMALL` | `settings.pools` draws more questions than the pool has |
| `E_INVALID_BASE_PATH` | `--base` must be a URL path such as `/my-repo/`, not a full URL (the config's `basePath` reports `E_INVALID_FORMAT` with the same message) |
| `E_UNSAFE_OUT_DIR` | `outDir` would delete the project or an unrelated folder; pick an empty or dedicated folder. A folder is only replaced when it is empty or has the `.wqf-build` file an earlier `wqf build` left there |
| `E_QUIZ_CUSTOM_CSS_OUTSIDE_ROOT` | A quiz's `customCss` must stay inside `quizzesDir` |
| `E_UNKNOWN_FILTER` | A quiz's `filters` uses a key that `catalogFilters` in `quiz.config.json` doesn't declare (check the spelling, or declare it) |
| `E_UNKNOWN_FILTER_VALUE` | A quiz's filter value isn't in that filter's `values` list |
| `E_INVALID_FILTER_KEY` | Filter keys are lowercase letters, digits, and hyphens (`grade`, not `Grade`) |
| `E_DUPLICATE_SLUG` | Two quizzes resolve to the same `slug` (set an explicit `slug`) |
| `E_CUSTOM_CSS_NOT_FOUND` | `customCss` in the config points at a missing file |
| `E_JSON_SYNTAX` | Malformed JSON; the diagnostic includes line and column |

Run `wqf validate <path>` for the full message and source location.
