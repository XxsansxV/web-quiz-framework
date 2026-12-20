<p align="center">
  <img src="./assets/wqf-logo.svg" width="112" alt="" />
</p>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/wqf-wordmark-dark.svg" />
    <img src="./assets/wqf-wordmark.svg" width="480" alt="Web Quiz Framework" />
  </picture>
</p>

<p align="center">
  <a href="https://github.com/XxsansxV/web-quiz-framework/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/XxsansxV/web-quiz-framework/ci.yml?branch=main&style=for-the-badge&label=CI" alt="CI status" /></a>
  <a href="https://www.npmjs.com/package/web-quiz-framework"><img src="https://img.shields.io/npm/v/web-quiz-framework?style=for-the-badge&label=npm&color=CB3837" alt="npm version" /></a>
  <a href="https://xxsansxv.github.io/web-quiz-framework/docs/"><img src="https://img.shields.io/badge/documentation-online-blue?style=for-the-badge" alt="Documentation" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=for-the-badge" alt="MIT License" /></a>
</p>

# web-quiz-framework

A schema-driven static quiz site generator and client-side assessment framework. Write graded quizzes in validated **JSON** or **Markdown**, and compile them into fast, accessible, self-contained static pages with zero backend required.

![The catalog page of the example site: a search box, category, difficulty, and tag filters, and three quiz cards with cover images, metadata, tags, and Start quiz buttons](./docs/images/catalog.png)

**Live demo:** <https://xxsansxv.github.io/web-quiz-framework/> (also in [French](https://xxsansxv.github.io/web-quiz-framework/fr/) and [Arabic, right to left](https://xxsansxv.github.io/web-quiz-framework/ar/); the "Web Basics Check" quiz shows integrity mode)

## Quick Start

Requires Node.js `>= 22` and npm.

```bash
# Scaffold a starter workspace (config, sample JSON + Markdown quizzes, CSS hooks)
npx web-quiz-framework init my-quiz-site
cd my-quiz-site

# Preview at http://localhost:4173 with live reload
npx web-quiz-framework dev

# Build the deployable static site into ./dist
npx web-quiz-framework build
```

Or install the CLI once and use `wqf`:

```bash
npm install -g web-quiz-framework
wqf init my-quiz-site
```

Then edit the quizzes in `quizzes/` and run `wqf validate quizzes/` before building. New to authoring? Read the [guide](./docs/GUIDE.md) or the [tutorial](./docs/TUTORIAL.md). Generating quizzes with an LLM? Start from [docs/LLM.md](./docs/LLM.md).

## Highlights

- **Dual authoring formats** — Validated `.json` and human-friendly `.md` (YAML frontmatter + directives) compile to the same canonical `QuizDocument` (`schemaVersion: "1.0"`). Convert between them with `wqf convert`. See [SCHEMA.md](./docs/SCHEMA.md) and [GUIDE.md](./docs/GUIDE.md).
- **9 graded question types** — `single-choice`, `multi-select`, `true-false`, `short-answer`, `long-answer`, `ordering`, `matching`, `terminal-output`, and `cloze`, with exact/partial scoring, self-assessment or keyword-graded essays, hints, and explanations.
- **Build-time rich content** — GFM tables, LaTeX math (KaTeX), syntax-highlighted code (Shiki), and local images/audio/video are compiled and sanitized at build time. The browser ships no Markdown, math, or highlighting runtime.
- **Flexible attempts** — Question pools, an optional exam countdown with auto-submit, immediate/deferred feedback switching mid-quiz without losing answers, paginated or scroll layouts, and keyboard-only operation for every question type.
- **Catalog, progress, review & study** — Searchable/filterable catalog with custom filters, per-quiz progress and best scores, tag performance, attempt history with JSON/CSV export, shareable result links, a missed-question queue, spaced-repetition flashcards, and printable handouts.
- **Theming, localization & accessibility** — Four presets (`default` Material 3 Expressive with build-time `themeSeed` palette, `minimal`, `vibrant`, `classic`), `--wqf-*` tokens and custom CSS; bundled UI translations (Spanish, French, German, Indonesian, Arabic), right-to-left layouts, and per-quiz `lang`; semantic, keyboard-accessible UI.
- **Offline, integrity & events** — Opt-in offline service worker, progress backup/restore, opt-in integrity mode (a classroom deterrent, not security), and `wqf:*` attempt events for forwarding results to your own endpoint.
- **Interop & publishing** — Import CSV/Anki text, export CSV/QTI 2.1/SCORM 1.2, build static sites for any host with `basePath` support, self-hosted fonts, custom footer/logo/favicon, analytics hook, and SEO output (`siteUrl`, sitemaps, canonical/Open Graph/JSON-LD/`hreflang`, site and per-quiz `socialImage`).

## Screenshots

Questions get feedback as soon as they're checked, with code highlighted and math typeset at build time:

![A single-choice question about HTTP status codes with a highlighted code block, inline math, the correct option marked, and a green "Correct" feedback panel; a question navigator sits beside it](./docs/images/question.png)

The results page scores the attempt and reviews every question, with flashcards and a share link:

![The results page: 12 of 18 points, a Passed badge, Retry quiz, Study with flashcards, and Copy share link buttons, and a list of reviewed questions with their points](./docs/images/results.png)

## CLI Overview

The framework ships a CLI (`wqf`, `web-quiz`, or `web-quiz-framework`):

| Command | Purpose |
| --- | --- |
| `wqf validate [path...]` | Validate `.json` or `.md` quiz files against the canonical schema (`1.0`) with file/line/column diagnostics; without paths, check the whole site the way `wqf build` does, without writing it. |
| `wqf convert <input> --to json\|md` | Convert between Markdown and canonical JSON quiz formats. |
| `wqf import <file.csv\|file.txt>` | Import CSV or Anki text Q/A rows as a quiz. |
| `wqf export <quiz> --format csv\|qti\|scorm` | Export a question table, QTI 2.1 package, or SCORM 1.2 content package. |
| `wqf build` | Compile all quizzes and media assets into a static multi-quiz site (`dist/`). Remote files fail the build unless allowed (`externalResources`, or `--allow-external-resources`). |
| `wqf dev` | Start a local Vite-powered development server with live reload on quiz or theme edits. |
| `wqf init [dir]` | Scaffold a starter quiz project with `quiz.config.json`, sample quizzes, and custom CSS hooks. |

Output is colored on a terminal. Pass `--no-color` (every command except `init`) or set `NO_COLOR` to turn it off; `FORCE_COLOR=1` turns it on for a pipe. Content written to stdout is never colored. See [GUIDE.md §10](./docs/GUIDE.md#10-validating-and-converting) for flags, exports, and troubleshooting.

## Documentation

Full guides, schema reference, and API docs live at the [documentation site](https://xxsansxv.github.io/web-quiz-framework/docs/). Key documents in this repository:

- [**docs/GUIDE.md**](./docs/GUIDE.md) — Authoring quizzes, configuring the site, theming, deploying, and troubleshooting.
- [**docs/TUTORIAL.md**](./docs/TUTORIAL.md) — Step-by-step walkthrough from an empty workspace to a deployed quiz site.
- [**docs/SCHEMA.md**](./docs/SCHEMA.md) — Canonical JSON schema (`schemaVersion: "1.0"`), Markdown syntax, grading formulas, and validation rules.
- [**docs/LLM.md**](./docs/LLM.md) — Prompt template and minimal per-type examples for generating quizzes with an LLM.
- [**docs/FAQ.md**](./docs/FAQ.md) — Common questions about authoring, grading, deployment, and customization.
- [**docs/DESIGN.md**](./docs/DESIGN.md) — User journeys, accessibility and keyboard specs, CSS cascade, tokens, and themes.
- [**docs/ARCHITECTURE.md**](./docs/ARCHITECTURE.md) — Build and runtime pipeline, module responsibilities, build output, security model, and `localStorage` contract.
- [**docs/PLAN.md**](./docs/PLAN.md) — v1 phases, post-v1 work, audits, and the v2 roadmap (Phases 7–10).
- [**CHANGELOG.md**](./CHANGELOG.md) and [**docs/UPGRADING.md**](./docs/UPGRADING.md) — Release notes and upgrade steps.
- [**CONTRIBUTING.md**](./CONTRIBUTING.md) and [**AGENTS.md**](./AGENTS.md) — Contributor setup, tests, and architectural guardrails.

## AI Usage and Security Disclaimers

The maintainer wrote several commits directly (including this README edit, CLI color wiring, and parts of the tests). Outside of the idea and direction, however, **almost everything in this repo is made with AI agents**—the code, docs, and most of the architecture. The maintainer tests the functionality, but I do not guarantee safety or bug-freeness, and I do not recommend using this framework for critical infrastructure.

Use at your own risk; this software gives no guarantee.

**Quizzes are for practice and self-study, not secure exams.** Grading runs in the browser, so every quiz page contains its answer key, and anyone can read it in the page source or developer tools. Shared result links are likewise unverified. Use a server-graded system when results must be trustworthy.

---

## API Stability

From 1.0, these follow semantic versioning: a breaking change to any of them needs a major release, and additions (new optional fields, flags, exports, or tokens) come in minor releases.

- **Quiz format**: `schemaVersion: "1.0"` JSON, the Markdown syntax, and `schemas/quiz.schema.json`.
- **Site config**: the `quiz.config.json` fields and `schemas/config.schema.json`.
- **CLI**: commands, flags, exit codes, and `wqf validate --format json` output.
- **Package exports**: everything exported from `web-quiz-framework` (and `./client`), `./engine`, `./schema`, and `./styles.css`, including their TypeScript types. No Zod schema is exported: validate with `validateQuiz` and `parseSiteConfig`, so a Zod upgrade never breaks your code.
- **Generated site**: page URLs (`index.html`, `quizzes/<slug>/`), the embedded data blocks (`wqf-ui-data`, `wqf-quiz-data`, `wqf-quiz-key`), `localStorage` keys (old keys are migrated, never dropped), the backup file format, and share links.
- **Attempt events**: the `wqf:*` event names and their `detail` payloads (`version: 1`).
- **Styling**: the `--wqf-*` custom properties and the `@layer` names and order.

Not covered:

- **Implementing your own `QuizGrader`** (experimental until the protected mode ships). Using the default grader is covered.
- **`.wqf-*` class names and the page markup** (they change as the UI improves; style through `--wqf-*` tokens where you can).
- **Wording**: UI strings and bundled translations can be reworded in any release (message keys are covered).
- Anything not exported from the package entry points.

The full list is kept in [`tests/api/public-surface.txt`](./tests/api/public-surface.txt), which a test checks on every change. Changes are listed in [CHANGELOG.md](./CHANGELOG.md).

## Contributing

Contributions are welcome—see [CONTRIBUTING.md](./CONTRIBUTING.md) for setup, scripts, testing, translation, and architecture rules, and [AGENTS.md](./AGENTS.md) for the contribution guardrails.

## License

Licensed under the [MIT License](./LICENSE).
