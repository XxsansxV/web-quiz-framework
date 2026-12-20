# FAQ

## Authoring

**Should I use JSON or Markdown?**
Either. Both compile to the same canonical document. Markdown is nicer for prose and hand-editing; JSON is ideal for programmatic/LLM generation and has IDE autocomplete from `schemas/quiz.schema.json`. You can mix formats in the same site. Use `wqf convert` to switch.

**Can one file contain several quizzes?**
No. Each `.json`/`.md` file is exactly one quiz. A site can contain any number of quiz files.

**How do I write the prompt vs. the title?**
The heading text before `{...}` is the question title. Everything between the heading and the directives is the prompt. A question needs a non-empty prompt.

**Why does my quiz say a question is missing a prompt?**
A heading alone is not a prompt. Add Markdown text under the heading (before any `:::directive`).

**How do I mark multiple correct answers?**
Use `multi-select` and check several options with `[x]`. Set `scoring=partial` for proportional credit.

**How do I add a hint or explanation?**
Use `:::hint` / `:::explanation` containers inside the question.

## Rich content

**Which formats are supported?**
GitHub-Flavored Markdown, LaTeX math (`$...$`, `$$...$$`), syntax-highlighted code fences, tables, and media (`<img>`, `<audio>`, `<video>`, `<source>`).

**How do I reference an image?**
Place it next to the quiz (e.g. `quizzes/assets/diagram.png`) and use a relative path: `![diagram](./assets/diagram.png)`. Missing files fail the build.

**Can I embed arbitrary HTML?**
Raw HTML is parsed and then sanitized: safe elements survive, scripts/iframes/event handlers are stripped. See the security model in [ARCHITECTURE.md](./ARCHITECTURE.md).

## Grading and security

**Are answers hidden from learners?**
No. Grading is 100% client-side, so answer keys ship in the quiz payload (an explicit v1 choice). Don't use this for high-stakes closed-book exams.

**Is there a backend or account system?**
No. The output is a static site; progress and history live in the browser's `localStorage`.

**How is partial credit calculated?**
See [SCHEMA.md](./SCHEMA.md) §4 for each type. `multi-select` partial credit subtracts wrong picks; `ordering` and `matching` count correct positions/pairs; `cloze` counts correct blanks.

## Attempts and study

**How do retakes work?**
Each attempt is graded independently. Best score, last attempt, history, and a missed-question queue are stored per quiz in `localStorage`.

**How do question pools work?**
Tag questions with `pool=<name>` and set `settings.pools.<name>` to the number to draw per attempt. Non-pool questions always appear. The draw is seeded and persisted for the attempt, and rotates on retry.

**Can I time an exam?**
Set `settings.timeLimitSeconds`. The countdown starts when answering begins, survives reloads, and auto-submits at zero.

**Can learners use the keyboard only?**
Yes. `Ctrl`/`Cmd + Enter` always presses the screen's main button (start, check, next, finish), digits `1`–`9` choose options, and `Shift + Enter` goes back. Press `?` on a quiz page for the full list ([DESIGN.md](./DESIGN.md), "Keyboard model").

**What is flashcard mode?**
A spaced-repetition study mode (Again/Hard/Good/Easy) launched from the quiz's intro or results screen. Scheduling state is stored locally.

## Customization

**How do I change the look?**
Pick a `theme` (`default`, `minimal`, `vibrant`, or `classic`), override `--wqf-*` tokens in `customCss`, or set a per-quiz `customCss`. User CSS is placed in the last cascade layer, so it wins without `!important`.

**How do I translate the interface?**
Set `locale` and override any UI key with `messages` in `quiz.config.json`. Question content is authored in whatever language you like.

**Can I use React instead of Preact?**
The client is Preact; React apps can use `preact/compat` aliasing. The pure engine and schema subpath exports are framework-agnostic.

**In an embedded quiz, how do I know a question has been checked?**
Use `isLocked(id)` or `hasResult(id)` from `useQuiz`. `getResult(id)` is `undefined` until checked, while `score.results` always contains an entry for every presented question.

## Building and deploying

**Where does the build go?**
`dist/` by default (`outDir`). It is fully static.

**How do I deploy to a subpath (GitHub Pages project site)?**
`wqf build --base /my-repo/` (or set `basePath` in the config).

**Why is `npx web-quiz-framework` not finding a command inside the repo?**
npm refuses to fetch a package with the same name as the current project. Run it from another directory, use `npm exec --package=web-quiz-framework -- wqf ...`, or install globally.

**What does `E_MEDIA_NOT_FOUND` mean?**
A relative media path in a quiz doesn't exist on disk. Check the path is relative to the quiz file.

**Can I import or export to other tools?**
Yes: `wqf import` reads CSV or Anki text exports; `wqf export --format csv|qti|scorm` writes a question table, a QTI 2.1 package, or a SCORM 1.2 content package. SCORM export is content-only (no LMS completion tracking). QTI export scores most question types like the framework does; short-answer regexes and long-answer grading don't carry over (see the guide's CLI section).

## Contributing

**How do I contribute?**
See [CONTRIBUTING.md](../CONTRIBUTING.md) and the architecture rules in [AGENTS.md](../AGENTS.md).
