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
- **Media**: `![alt](./assets/diagram.png)`, plus raw `<audio>`, `<video>`, and `<source>` elements.

```markdown
![Pipeline diagram](./assets/pipeline.png)

<video controls src="./assets/demo.mp4"></video>
```

Relative media paths resolve against the quiz file's directory and must stay inside `quizzesDir` (a shared `quizzes/assets/` folder is fine). Only image, audio, video, and caption files (`png`, `jpg`, `jpeg`, `gif`, `webp`, `avif`, `svg`, `mp3`, `ogg`, `oga`, `wav`, `m4a`, `mp4`, `m4v`, `webm`, `ogv`, `vtt`) are accepted. Files are content-hashed, copied into the output site, and rewritten automatically. Everything is compiled and sanitized at build time, so the browser ships no Markdown, math, or highlighting runtime.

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

### 6.1 Results, history & sharing

The results screen also provides:

- **Performance by tag**, computed from each question's `tags` (weakest tags first).
- **Attempt history** (last 20 attempts per quiz) with **JSON** and **CSV** export.
- **Copy share link**, which encodes the attempt summary in the URL fragment (`#wqf-result=...`); opening that link shows a read-only shared result.
- A **missed-question queue** stored locally: non-correct questions are remembered, mastered ones are removed, and the catalog card shows how many are left to review.
- A **flashcard study mode** with spaced repetition: rates Again/Hard/Good/Easy schedule each card, and due cards are reviewed first.
- A **Print / handout** action in the settings menu (renders every question before printing) backed by a dedicated print stylesheet.

## 7. Site Configuration (`quiz.config.json`)

| Field | Default | Purpose |
| --- | --- | --- |
| `title` | `"Web Quiz Framework"` | Site title |
| `description` | `""` | Catalog subtitle |
| `quizzesDir` | `"./quizzes"` | Where quiz files live |
| `outDir` | `"./dist"` | Build output (deleted and recreated on each build; must be empty or an earlier build's output) |
| `basePath` | `"/"` | URL prefix (e.g. `"/my-repo/"` on GitHub Pages) |
| `theme` | `"default"` | `default`, `minimal`, or `vibrant` |
| `colorScheme` | `"auto"` | `auto` (browser preference), `light`, or `dark` |
| `customCss` | — | Stylesheet(s) injected into `@layer wqf-overrides` (string or string[]) |
| `favicon` | built-in inline icon | Browser tab icon (path relative to the config file) |
| `logo` | — | Image shown beside the catalog title (path relative to the config file) |
| `footerText` | framework attribution | Custom footer sentence as plain text (HTML is escaped; replaces the default "Built with…") |
| `footerLink` | `true` | Link the default attribution to the framework repository |
| `footerLinks` | `[]` | `{ label, href, icon? }` footer links (`icon`: `github`, `npm`, or `link`; `href` must be http(s), mailto, or relative) |
| `analyticsSnippet` | — | Trusted HTML/JS injected before `</body>` (analytics hook) |
| `locale` | `"en"` | BCP-47 tag for `<html lang>` and the UI language |
| `messages` | `{}` | Overrides for framework UI strings (see below) |
| `includeSources` | `false` | Embed each quiz's source file in the catalog for an expandable source viewer |

Paths are resolved relative to the config file, so `wqf build -c examples/quiz.config.json` works from any directory.

## 8. Theming

Built-in presets: **default** (sharp, high-contrast), **minimal** (flat editorial), **vibrant** (rounded, saturated). Set the site theme in the config or override it per quiz with `settings.theme` (`"default"` inherits the site theme).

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

Core tokens include `--wqf-bg`, `--wqf-surface`, `--wqf-text`, `--wqf-accent`, `--wqf-correct`, `--wqf-partial`, `--wqf-incorrect`, `--wqf-radius-md`, and `--wqf-font-sans`.

Per-quiz overrides: set `customCss` on a quiz (frontmatter or JSON; a string or an ordered array of `.css` paths inside `quizzesDir`) to load stylesheets only on that quiz's page - not on its catalog card. They are appended to `@layer wqf-overrides` after the site-level custom CSS. `settings.colorScheme` (or `theme`) can likewise override the site appearance for that quiz.

### 8.1 Translating the UI

The framework's own labels (buttons, statuses, settings, catalog controls) are English by default. Override any of them with `locale` + `messages`; question content is authored in whatever language you like.

```json
{
  "locale": "de",
  "messages": {
    "quiz.check": "Antwort prüfen",
    "quiz.next": "Nächste Frage",
    "catalog.search": "Suche"
  }
}
```

Keys are listed in `src/client/i18n.tsx` (`EN_MESSAGES`). Unknown keys are ignored, missing ones fall back to English, and `{placeholder}` tokens are substituted.

### 8.2 Static Fallbacks & Sharing

Every page ships without extra configuration:

- `<noscript>` content: the quiz title, description, and intro (or the full quiz list on the catalog page) plus an "enable JavaScript" note, so the page is still meaningful without the client runtime.
- Open Graph and Twitter meta tags (`og:title`, `og:description`, `og:type`, `og:site_name`, `twitter:card`) for link previews.
- A built-in inline favicon unless `favicon` is configured.

### 8.3 Embedding the Client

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

Or call `useQuiz({ quiz })` directly and skip the provider. It returns the session, the presented questions (pools applied), the current index, answers, aggregate score, and the actions `setAnswer`, `check`, `next`, `previous`, `goTo`, `finish`, `retry`, `setFeedbackMode`, and `setDeadline`.

Available entry points:

| Import | Contents |
| --- | --- |
| `web-quiz-framework` / `web-quiz-framework/client` | Components, `useQuiz`, `QuizProvider`, `useQuizContext`, i18n helpers |
| `web-quiz-framework/engine` | Pure grading, session, and shuffle functions |
| `web-quiz-framework/schema` | Zod schemas and TypeScript types |
| `web-quiz-framework/styles.css` | Framework styles (including the theme presets) |

`useQuiz` and the components expect a `CompiledQuiz` payload - the same JSON embedded in a generated page as `wqf-quiz-data`.

Embedding notes:

- For a one-line embed use `<QuizPlayer quiz={quiz} />`; it renders a compact one-question-at-a-time player with feedback, navigation, and a result summary. The lower-level pieces remain available for fully custom interfaces.
- `persist` defaults to `true` (attempt progress is saved to `localStorage`); pass `persist: false` for stateless embeds. When several players for the same quiz share a page, give each a distinct `storageKey`.
- `getResult(id)` returns `undefined` until that question is checked. Use `isLocked(id)` or `hasResult(id)` for that decision - `score.results` always has an entry per presented question, including unchecked ones.
- `QuestionView` renders only the question body. Feedback, progress, navigation, and results are separate exports you compose (`QuestionFeedback`, `ResultsView`, …).
- Import `web-quiz-framework/styles.css` for the default look, then override `--wqf-*` tokens (or use your own markup) for a custom theme.

A generated TypeDoc reference for all three entry points is available with `npm run build:api`; the deployed docs site serves it at `/docs/api/`.

## 9. Building & Deploying

```bash
wqf build                       # dist/ with base path "/"
wqf build --base /my-quizzes/    # deploy under a subpath
wqf build -o public             # custom output directory
```

Upload `dist/` to GitHub Pages, Netlify, Cloudflare Pages, S3, or any static host. For a GitHub Pages project site at `https://user.github.io/my-repo/`, set `basePath` (or `--base`) to `/my-repo/`.

## 10. Validating and Converting

```bash
wqf validate quizzes/                  # Validate every quiz
wqf validate quizzes/intro.md --format json
wqf convert quizzes/intro.md --to json  # Markdown -> canonical JSON
wqf convert quizzes/intro.json --to md -o quizzes/intro.md
wqf import cards.csv -o quizzes/cards.json       # CSV Q/A -> quiz
wqf import anki-export.txt --to md -o quizzes/anki.md # Anki text export
wqf export quizzes/intro.json --format csv       # Question table
wqf export quizzes/intro.json --format qti -o qti-package
wqf export quizzes/intro.json --format scorm -o scorm-package
```

`validate` exits `0` when everything is valid and `1` with file/line/column diagnostics otherwise.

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
| `E_UNSUPPORTED_REGEX_FLAGS` | Markdown `/pattern/flags` supports no flags (case-insensitivity comes from `caseSensitive`) |
| `E_CLOZE_BLANK_NOT_RENDERED` | A cloze `{{id}}` appears only inside code or math, so no input would be shown |
| `E_MEDIA_OUTSIDE_ROOT` | Media paths must be relative and stay inside `quizzesDir` |
| `E_MEDIA_TYPE` | Only image, audio, video, and `.vtt` files can be embedded |
| `E_UNSAFE_OUT_DIR` | `outDir` would delete the project or an unrelated folder; pick an empty or dedicated folder |
| `E_QUIZ_CUSTOM_CSS_OUTSIDE_ROOT` | A quiz's `customCss` must stay inside `quizzesDir` |
| `E_DUPLICATE_SLUG` | Two quizzes resolve to the same `slug` (set an explicit `slug`) |
| `E_CUSTOM_CSS_NOT_FOUND` | `customCss` in the config points at a missing file |
| `E_JSON_SYNTAX` | Malformed JSON; the diagnostic includes line and column |

Run `wqf validate <path>` for the full message and source location.
