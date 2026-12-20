# Contributing

Thanks for helping improve `web-quiz-framework`! This project is a schema-driven static quiz generator with a pure grading engine and a Preact client, so contributions are expected to keep every layer in sync.

## Ways to Contribute

You don't have to write TypeScript to help:

| You want to… | Start at |
| --- | --- |
| Translate the interface, or review a translation | [Translating the interface](#translating-the-interface): only JSON, no build needed |
| Report a bug or a confusing error message | [Reporting issues](#reporting-issues) |
| Report a security problem | [Security](#security) (not a public issue) |
| Fix docs, typos, or examples | Edit the Markdown in `docs/`, `README.md`, or `examples/quizzes/` and open a pull request |
| Fix a bug or add a feature | [First-time setup](#first-time-setup), then [Making changes](#making-changes) |

Large changes (a new question type, a new config field, anything in the [v2 Roadmap](./docs/PLAN.md)) are easier to land if you open an issue first and agree on the shape.

## Before You Start

Read these first (in this order):

1. [AGENTS.md](./AGENTS.md): non-negotiable architectural invariants and module boundaries.
2. [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md): pipeline, module responsibilities, output layout.
3. [docs/SCHEMA.md](./docs/SCHEMA.md): canonical quiz data, Markdown authoring, grading formulas.
4. [docs/DESIGN.md](./docs/DESIGN.md): UX, accessibility, theming and CSS conventions.
5. [docs/GUIDE.md](./docs/GUIDE.md) and [docs/PLAN.md](./docs/PLAN.md) when touching authoring or scope.

New to the project? [docs/TUTORIAL.md](./docs/TUTORIAL.md) builds a site from scratch in a few minutes and is the quickest way to see what the pieces do.

## First-time Setup

Requires Node.js `>= 22` (CI tests 22 and 24) and npm.

```bash
git clone https://github.com/<you>/web-quiz-framework.git
cd web-quiz-framework
npm ci
npm test                  # about 10 seconds; everything should pass before you change anything
npm run preview:examples  # builds the example site and docs, serves them at http://localhost:3000/
```

For the browser tests, install Chromium once: `npx playwright install chromium` (add `--with-deps` on a fresh Linux machine).

To try the CLI from source without building it, use `npm run dev -- <command>`, for example `npm run dev -- validate examples/quizzes`.

## Project Map

| Folder | What lives there | Tests |
| --- | --- | --- |
| `src/schema/` | Zod schemas: the single source of truth for quiz and config data | `tests/schema/` |
| `src/parsers/` | `.json` and `.md` quiz parsers, the Markdown serializer, lint warnings | `tests/parsers/` |
| `src/content/` | Build-time Markdown, KaTeX, Shiki, media, and the HTML sanitizer | `tests/content/` |
| `src/engine/` | Pure grading, sessions, shuffling: no DOM, no Node | `tests/engine/` |
| `src/client/` | Preact UI that runs in the browser, plus `i18n.tsx` (English strings) | `tests/client/`, `tests/e2e/` |
| `src/generator/` | `wqf build`: discovers quizzes, renders pages, bundles the client | `tests/generator/` |
| `src/cli/` | Command-line entry points | `tests/cli/` |
| `locales/` | UI translations, one `<language>.json` per language | `tests/generator/locales.test.ts` |
| `src/client/styles/` | CSS: the `@layer` order, `--wqf-*` tokens, and the theme presets | `npm run test:visual` |
| `examples/` | The demo site (English, French, Arabic) used by the browser tests and screenshots | `tests/e2e/` |
| `docs/` | Guides and specs (rendered to the docs site by `npm run build:docs`) | |

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run build` | Build the CLI (`bin/`), library (`lib/`), client bundle, and styles. |
| `npm run dev -- <args>` | Run the CLI from source with tsx. |
| `npm run typecheck` | `tsc --noEmit` (strict, `noUncheckedIndexedAccess`). |
| `npm test` | Vitest unit/integration suite. |
| `npm run test:watch` | Vitest in watch mode. |
| `npm run test:coverage` | Vitest with V8 coverage. |
| `npm run test:e2e` | Playwright suite against a built examples site, including axe accessibility scans in light and dark. Add `-- --project=desktop` or `-- --project=mobile` to run one profile, as CI does. |
| `npm run test:visual:update` | Record screenshot baselines on your machine (gitignored; they depend on your browser and fonts). |
| `npm run test:visual` | Compare the main screens against those baselines. Record before a UI change, compare after it. |
| `npm run docs:screenshots` | Regenerate the README and guide screenshots in `docs/images/` from the built examples (run `npm run build:examples` first). Do this after a visible UI, theme, or logo change. |
| `npm run test:package` | Packs the package, installs it in a temp consumer, and builds a scaffolded site. |
| `npm run lint` | ESLint (flat config, typescript-eslint). |
| `npm run format` / `format:check` | Prettier. |
| `npm run schema:export` | Regenerate `schemas/quiz.schema.json` and `schemas/config.schema.json`. |
| `npm run build:docs` | Render the docs site (Markdown → HTML). |
| `npm run build:api` | Generate the TypeDoc API reference. |
| `npm run build:examples` | Build the `examples/` workspace, then its French and Arabic copies into `examples/dist/fr` and `examples/dist/ar` (`build:examples:locales`). |
| `npm run preview:examples` | Build the examples and the docs site, then serve them at <http://localhost:3000/>. |

`tests/api/public-surface.txt` lists the public API (exports, CLI flags, config fields, message keys, CSS tokens, events, storage keys). If your change alters it, `tests/api/public-surface.test.ts` fails; update the snapshot with `npx vitest run tests/api -u`, check the diff, and list the change in `CHANGELOG.md` (removing or renaming anything there is a breaking change).

Run a single test file with `npx vitest run tests/engine/grading.test.ts`, or a single Playwright test with `npx playwright test tests/e2e/quiz.spec.ts -g "keyboard"`. Tests that render components need `// @vitest-environment happy-dom` as their first line. When a run looks green, check the **Test Files** line too: a file that fails to load is reported there, not as a failed test.

## Architecture Rules (Summary)

- **One canonical schema** in `src/schema/` (Zod). Both `.json` and `.md` inputs compile to the same `QuizDocument`.
- **The engine is pure**: `src/engine/` has no DOM, no Preact, no Node built-ins. Keep it deterministic and headlessly testable.
- **Rich content is compiled at build time** in `src/content/` and always passes through `rehype-sanitize` last. Never render unsanitized HTML.
- **Strict module boundaries** (see the table in AGENTS.md). For example, `src/client/` may not import from `src/content/` or `src/generator/`; shared types live in `src/schema/`.
- **No Zod in the browser**: `src/engine/` and `src/client/` use `import type` for schema types and take runtime values only from `src/schema/constants.ts`. `tests/client/bundle.test.ts` fails otherwise.
- **CSS isolation**: `.wqf-` classes, `--wqf-` custom properties, and the ordered `@layer` cascade (`wqf-reset`, `wqf-tokens`, `wqf-base`, `wqf-components`, `wqf-theme`, `wqf-overrides`). No external CSS frameworks.
- **Accessibility is non-negotiable**: every question type must be fully keyboard operable with semantic HTML and visible `:focus-visible` rings.

## Making Changes

### Adding or changing a question field or type

Update all affected layers in one change:

1. `src/schema/` (Zod) and regenerate `schemas/quiz.schema.json` with `npm run schema:export`.
2. `src/parsers/markdown.ts` (directive/attribute parsing) and `src/parsers/serializer.ts`.
3. `src/content/compiler.ts` (compile any rich-text field).
4. `src/engine/` (grader in `QUESTION_GRADERS`, answer validator in `ANSWER_VALIDATORS`, shuffling, and the public/answer-key split in `answer-key.ts`).
5. `src/client/components/questions/` (component in `QUESTION_COMPONENTS`, accessibility, review rendering).
6. `docs/SCHEMA.md` and `docs/DESIGN.md` (plus `README.md`, `docs/GUIDE.md`, and `docs/LLM.md` if the type list or Markdown syntax changes).
7. Tests: schema, Markdown/JSON parity, grading edge cases, UI behavior. A new rich-text field also goes into `quizCarrying` in `tests/content/adversarial.test.ts`, so hostile content is tested there too.

### Changing CLI flags or commands

Update `src/cli/`, `README.md`, `docs/ARCHITECTURE.md` and `docs/GUIDE.md`.

### Changing tokens or themes

Update the theme CSS files (`src/client/styles/tokens.css`, `src/client/styles/themes/`) and `docs/DESIGN.md`.

### Adding or changing UI text

Add the English string to `EN_MESSAGES` in `src/client/i18n.tsx` and a translation to every `locales/*.json` (with the same `{placeholders}`); `tests/generator/locales.test.ts` fails otherwise. If you don't speak one of the languages, write your best translation and say so in the pull request, so a native speaker can review it. Use logical CSS properties (`margin-inline-start`, `text-align: start`) so right-to-left pages mirror correctly.

## Translating the Interface

The framework's buttons, labels, and screen-reader announcements come from one catalogue of about 270 strings. English lives in `EN_MESSAGES` (`src/client/i18n.tsx`); every other language is one JSON file in `locales/`, named by its language tag (`fr.json`, `pt-br.json`). Quiz content (questions, options, explanations) is written by quiz authors and is not part of this.

Bundled today: Spanish (`es`), French (`fr`), German (`de`), Indonesian (`id`), and Arabic (`ar`). None has had a native-speaker review yet (PLAN.md, R7), so a review is as welcome as a new language.

### Reviewing an existing translation

1. Build the demo in that language and click through it. French and Arabic have ready-made configs: `npm run build:examples`, then `node scripts/serve-static.mjs examples/dist 3000` and open `/fr/` or `/ar/`. For other languages, see "Seeing it in the browser" below.
2. Fix strings in `locales/<language>.json` directly. Check the quiz intro, a question with feedback, the results, the finish confirmation, Settings, the keyboard shortcuts (`?`), the catalog filters, and flashcards.
3. In the pull request, mention which screens you checked. If you only want to point out problems, an issue that lists the key, the current text, and your suggestion is just as useful.

### Adding a language

1. Copy an existing file to `locales/<tag>.json`. Use the shortest tag that fits, in lowercase: `pt.json` serves `pt`, `pt-BR`, and `pt-PT`; add `pt-br.json` only when a region needs different wording. A regional file is used instead of the language file, not merged with it, so it must be complete.
2. Translate every value. Keep the keys, and keep every `{placeholder}` exactly as written (`{count}`, `{points}`, `{scheme}`…): the code fills them in. You may move them within the sentence.
3. Run `npx vitest run tests/generator/locales.test.ts`. It fails when a key is missing or extra, when a value is empty, or when its placeholders differ from English.
4. Add the file name to the list in that test ("ships at least the documented languages"), and the language to `README.md` (two places), `docs/GUIDE.md` (the `locale` row in §7 and §8.1), and `CHANGELOG.md`.

You don't need to know TypeScript or install anything to translate: you can edit the JSON in GitHub's web editor and let CI run the check. Run it locally if you can, since it's faster.

### Things to know about the strings

- **Plurals**: keys ending in `.one` and `.other` are picked by whether the number is exactly 1. There is no `few`/`many`/`two` yet, so write `.other` in a form that reads correctly for 0, 2, and larger numbers (for example, a construction with the number as a label: "Questions: {count}").
- **Keyboard keys** (`keys.*`): use the names printed on keyboards in your language (German `Strg` for Ctrl, `Umschalt` for Shift). `⌘` and the arrow symbols are not translated.
- **Screen-reader text**: some strings are never visible, only announced (for example `question.moved` after reordering an item). Write them as you would say them aloud.
- **Length**: buttons and chips are narrow on phones. Prefer the short form when your language has one, and check the phone layout (narrow your browser window to about 400px).
- **Tone**: the English strings address the learner directly and plainly ("Check answer", "Skip to content"). Use your language's usual register for software (`tu` or `vous`, `du` or `Sie`) and keep it consistent across the file.
- **Right-to-left languages** (Arabic, Hebrew, Persian, Urdu…) need no extra setting: the direction comes from the language tag. Check that the layout mirrors and that punctuation lands at the right end.
- Numbers and dates are formatted by the browser for the page's `locale`; don't write them into the strings.

### Seeing it in the browser

Copy `examples/quiz.config.fr.json` to `examples/quiz.config.<tag>.json`, change `locale`, `outDir` (`./dist/<tag>`), and `basePath` (`/<tag>/`), then:

```bash
npm run dev -- build -c examples/quiz.config.<tag>.json
node scripts/serve-static.mjs examples/dist 3000   # open http://localhost:3000/<tag>/
```

Don't commit that config unless the language should get its own demo; the browser tests only use the French and Arabic ones.

## Security

Please don't report vulnerabilities in a public issue. Use GitHub's private reporting (the repository's **Security** tab → **Report a vulnerability**), and include a reproduction: the quiz file, config, or saved data that triggers it.

Quiz files, config, and anything in `localStorage` are treated as untrusted input. When you change code that handles them, keep these in place and extend their tests:

- **HTML sanitizing** (`src/content/sanitize.ts`): any change to the allowlist needs a case in `tests/content/adversarial.test.ts`. That test parses the output like a browser and checks the DOM, so payloads that only look dangerous as text don't trip it.
- **Regexes from authors** (`src/schema/regex-safety.ts`): the schema rejects patterns that can backtrack catastrophically (`E_UNSAFE_REGEX`), and the grader caps the answer length it tests. Never build a `RegExp` from author or learner text without one of these limits.
- **Deleting files** (`src/generator/paths.ts`): `wqf build` only replaces an output folder holding the `.wqf-build` marker. Don't loosen that check.
- **Saved progress** (`restoreSession` in `src/engine/session.ts`, `src/client/storage.ts`): restored data is validated, and anything that doesn't check out is rebuilt or dropped, never patched.
- **Files on disk**: media and per-quiz CSS paths must stay inside the quizzes folder after following symlinks (`isInsideDirectory`).

## Code Style

- TypeScript strict mode, ESM only, explicit return types on public APIs.
- Prefer small, pure functions; no speculative abstractions.
- Comments explain *why*, not *what*.
- No hard-coded English in components (use `t()`), and logical CSS properties instead of `left`/`right`.
- Run `npm run format` before committing.

## Tests

- Use **Vitest** for schema, parser, content, engine, CLI, and client tests (`tests/` mirrors `src/`).
- Use **Playwright** for browser flows (`tests/e2e/`).
- Keep grading tests exhaustive: partial-credit bounds, normalization, deterministic shuffle invariants, session transitions.
- Bug fixes should include a regression test.

## Commits and Pull Requests

- Keep commits focused and describe the behavior change (AI-authored commits are prefixed with the tool that wrote them, e.g. `(ft. OpenCode)` or `(ft. Claude)`).
- Reference the phase or doc section when relevant.
- Include docs and tests with the implementation, not as a follow-up.
- Do not commit build output (`bin/`, `dist/`, `examples/dist/`, coverage or Playwright artifacts); it is gitignored.

Before opening a pull request, run what CI runs:

```bash
npm run typecheck && npm test && npm run lint && npm run format:check
npm run test:e2e   # when you touched src/client/, themes, or the generator
```

and check:

- [ ] Docs updated where the behavior is described (see the checklist in AGENTS.md §2).
- [ ] `CHANGELOG.md` has an entry under **Unreleased** for anything a user would notice.
- [ ] New UI text is in `EN_MESSAGES` and every `locales/*.json`.
- [ ] `tests/api/public-surface.txt` updated on purpose if the public surface changed.

## Reporting Issues

Include the command you ran, the quiz file (or a minimal reproduction), expected vs. actual behavior, and the full diagnostic output. `wqf validate <path> --format json` is the most useful form for parse/schema errors. For problems in the browser, add the browser and device, and whether it happens in the demo site too.

## License

By contributing you agree that your contributions are licensed under the project's [MIT License](./LICENSE).
