# Tutorial: From Zero to a Deployed Quiz Site

This walkthrough builds a small quiz site, adds rich content, tunes it, and produces a deployable static build. For the full field reference see [SCHEMA.md](./SCHEMA.md) and [GUIDE.md](./GUIDE.md).

## 0. Prerequisites

- Node.js `>= 22`
- npm (or any package manager that can run `npx`)

You can use the CLI without installing it:

```bash
npx web-quiz-framework --help
```

Or install it globally and use `wqf` everywhere below:

```bash
npm install -g web-quiz-framework
wqf --help
```

## 1. Create the Workspace

```bash
npx web-quiz-framework init my-quiz-site
cd my-quiz-site
```

`init` creates:

```text
my-quiz-site/
├── package.json
├── .gitignore
├── quiz.config.json
├── quizzes/
│   ├── welcome.json
│   └── welcome.md
└── styles/
    └── custom.css
```

Existing files are never overwritten, so running `init` again is safe.

## 2. Start the Dev Server

```bash
npx web-quiz-framework dev
```

Open <http://localhost:4173>. The catalog lists both sample quizzes, and edits to quiz files or CSS rebuild and reload automatically. Press `Ctrl+C` to stop.

## 3. Write Your First Quiz

Create `quizzes/first-steps.md`:

```markdown
---
schemaVersion: "1.0"
id: first-steps
title: First Steps
description: A tiny introduction to authoring quizzes.
---

This intro appears on its own start page before the questions.

## Which status code means Created? {#q1 type=single-choice}

Which HTTP status code indicates a resource was created?

:::options
- [ ] `200 OK`
- [x] `201 Created`
- [ ] `204 No Content`
:::

:::explanation
`201 Created` confirms the request succeeded and created a resource.
:::
```

Validate it before moving on:

```bash
npx web-quiz-framework validate quizzes/first-steps.md
# 1 quiz file(s) valid.
```

The dev server picks it up automatically. Try the question in the browser, then check the answer.

## 4. Add Rich Content

Prompts, options, hints, explanations, and sample answers accept GitHub-Flavored Markdown, LaTeX math, code blocks, tables, and media.

````markdown
## What does this print? {#q2 type=short-answer}

```ts
const values = [1, 2, 3];
console.log(values.map((value) => value * 2));
```

Type the output as a list, e.g. `[2, 4, 6]`.

:::answers
- [2, 4, 6]
- [2,4,6]
:::

:::hint
`map` keeps the array shape but transforms each element.
:::
````

Math works inline (`$a^2$`) and as blocks (`$$\int_0^1 x\,dx$$`).

For images and other media, put the file next to the quiz under `quizzes/assets/` and reference it relatively:

```markdown
![Sample diagram](./assets/diagram.png)
```

Relative files are validated at build time, hashed, copied into the site, and their URLs rewritten.

## 5. Try More Question Types

```markdown
## Select the primitives {#q3 type=multi-select points=2 scoring=partial}

Select all primitive types in JavaScript.

:::options
- [x] `string`
- [ ] `array`
- [x] `symbol`
:::

## Explain build-time rendering {#q4 type=long-answer points=4 minWords=10}

Explain why compiling Markdown at build time helps a static quiz site.

:::sample-answer
Compiling at build time removes heavy parsers from the browser bundle and sanitizes HTML once before deployment.
:::

:::rubric
- [2] Mentions a smaller client bundle
- [2] Mentions sanitization or faster rendering
:::

## Order the pipeline {#q5 type=ordering points=3 scoring=partial}

Order the stages from first to last.

:::order
1. Parse the source files
2. Validate the schema
3. Compile rich content
:::
```

There are 9 types in total: `single-choice`, `multi-select`, `true-false`, `short-answer`, `long-answer`, `ordering`, `matching`, `terminal-output`, and `cloze`. [LLM.md](./LLM.md) has a minimal example of each.

Validate after every batch:

```bash
npx web-quiz-framework validate quizzes/
```

## 6. Configure Behavior

Quiz options live in the document's frontmatter (or `settings` in JSON):

```yaml
settings:
  defaultFeedbackMode: immediate   # or deferred
  allowFeedbackModeToggle: true
  passingScore: 60
  layout: paginated                # or scroll
  timeLimitSeconds: 600            # exam countdown (optional)
  pools:
    security: 1                    # draw 1 of the pool=security questions
```

Mark questions as pool members with `pool=security` in the heading:

```markdown
## Variant A {#q6a type=true-false pool=security answer=true}

Statement A.

## Variant B {#q6b type=true-false pool=security answer=false}

Statement B.
```

Each attempt draws one of them deterministically; retries rotate the draw.

## 7. Make It Yours

Edit `quiz.config.json`:

```json
{
  "title": "My Quiz Site",
  "description": "Quizzes built with web-quiz-framework.",
  "quizzesDir": "./quizzes",
  "outDir": "./dist",
  "basePath": "/",
  "theme": "default",
  "colorScheme": "auto",
  "customCss": "./styles/custom.css",
  "logo": "./quizzes/assets/logo.svg",
  "favicon": "./quizzes/assets/logo.svg",
  "footerLinks": [{ "label": "Docs", "href": "./docs/index.html" }],
  "locale": "en",
  "messages": {}
}
```

Themes are `default` (Material Design 3), `minimal` (flat editorial), `vibrant` (rounded and saturated), and `classic` (the original sharp, bold design). Override tokens in `styles/custom.css`:

```css
:root {
  --wqf-accent: #7c3aed;
}
```

Translate framework labels with `locale` + `messages` (keys live in `src/client/i18n.tsx`):

```json
{
  "locale": "de",
  "messages": { "quiz.check": "Antwort prüfen", "quiz.next": "Nächste Frage" }
}
```

A quiz can also load its own stylesheet with a top-level `customCss` field.

## 8. Build and Deploy

```bash
npx web-quiz-framework build
```

The deployable site is written to `dist/`:

```text
dist/
├── index.html
├── data/catalog.json
├── assets/
└── quizzes/<slug>/index.html
```

Upload `dist/` to GitHub Pages, Netlify, Cloudflare Pages, S3, or any static host. For a site served from a subpath (for example a GitHub Pages project page at `/my-repo/`), set the base path:

```bash
npx web-quiz-framework build --base /my-repo/
```

## 9. Work With Both Formats

Markdown and JSON are interchangeable:

```bash
npx web-quiz-framework convert quizzes/first-steps.md --to json
npx web-quiz-framework convert quizzes/first-steps.json --to md -o quizzes/first-steps.md
```

## 10. Embed the Quiz in Your Own Site

The client and engine are also a library:

```tsx
import { QuizProvider, useQuizContext } from "web-quiz-framework";
import "web-quiz-framework/styles.css";
```

See [GUIDE.md](./GUIDE.md) §8.4 for the full embedding example.

## Where to Go Next

- [GUIDE.md](./GUIDE.md) — configuration, theming, deployment, and the embeddable API.
- [LLM.md](./LLM.md) — prompt template and per-type examples.
- [SCHEMA.md](./SCHEMA.md) — every field, directive, and grading formula.
- [FAQ.md](./FAQ.md) — common questions and gotchas.
