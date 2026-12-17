# Upgrading to 1.0

This page collects every breaking change from 0.7 up to 1.0 in one place, grouped by what you use the framework for. Each item names the release that made the change, so if you're already past a version you can skip its items. Releases before 0.7 have no upgrade notes; the steps below work from 0.6 too.

From 1.0, breaking changes need a major release (README, "API Stability"), so this is the last list of this kind.

## Quick check

After upgrading, run these in your site folder:

```bash
npm install web-quiz-framework@^1
wqf validate            # checks the whole site the way wqf build does, without writing it
wqf build
```

`wqf validate` without paths (new in 0.8.1) reports everything the build would reject, plus warnings for config fields it doesn't know (often typos). Fix the errors, read the warnings, then rebuild.

## If you write quizzes and build sites

- **Files from other sites fail the build** (0.8.0). A remote image, audio, video, poster, or caption URL in a quiz, or an `@import`/`url()` to another site in `customCss`, stops the build with `E_EXTERNAL_RESOURCE`. Download the files into the quizzes folder, or allow their origins in `quiz.config.json`:

  ```json
  "externalResources": ["https://upload.wikimedia.org"]
  ```

  `true` allows every site, and `wqf build --allow-external-resources` allows them for one build (GUIDE §5).

- **The default look changed** (0.8.0). The `default` theme is now the Material Design 3 Expressive design. For the previous look, set `"theme": "classic"` in `quiz.config.json` or in a quiz's `settings`. Custom CSS written against the old default may need adjusting; prefer the `--wqf-*` tokens, which are stable, over `.wqf-*` class names, which are not.
- **The catalog shows a progress bar** (0.8.0) once a learner has started a quiz. Hide it with `"catalogProgress": false`, or count passed quizzes instead with `"catalogProgress": "passed"`.
- **An unclosed `:::directive` is an error** (0.8.1). Before, a missing closing `:::` swallowed every following question without a word; now the build stops with `E_UNCLOSED_DIRECTIVE` and names the swallowed heading. Add the missing `:::` line.
- **`basePath` must be a URL path** (0.10.0), such as `/my-repo/`, in the config and in `wqf build --base`. A full URL, `..`, spaces, `?`, or `#` is an error; keep only the path (`https://user.github.io/my-repo/` becomes `/my-repo/`).
- **`settings.pools` must name existing pools** (0.10.0). A name that no question's `pool` uses, usually a typo, is an error (`E_POOL_UNKNOWN`) instead of being ignored.
- **`locale` must be a language tag** (0.10.0), such as `en`, `ar`, or `pt-BR`. Before, any text was accepted. Write regional tags with a hyphen (`en_US` becomes `en-US`) and use codes instead of names (`German` becomes `de`). `wqf validate` names the field.
- **The output folder must have the build marker** (1.0.0). `wqf build` replaces a non-empty `outDir` only if it holds the `.wqf-build` file an earlier build wrote; `index.html` and `assets/` are no longer enough. If an old output folder is refused with `E_UNSAFE_OUT_DIR`, delete it once and build again.
- **Risky short-answer regexes are an error** (1.0.0): `E_UNSAFE_REGEX` for patterns that can freeze the browser, such as `(a+)+`, backreferences, or `a{1000}` (SCHEMA §4.4 lists the rules). Simplify the pattern or use `acceptedAnswers`.
- **Unknown config fields warn** (0.9.0): `W_CONFIG_UNKNOWN_KEY`, with a "did you mean" for typos such as `themeseed`. The field was always ignored; now you hear about it.
- **Message keys changed** (0.7.0), if your config overrides `messages`: difficulty labels are `difficulty.*`, the reorder announcement is `question.moved`, and `flashcards.ratingLabel` became `flashcards.nextReview`.
- **Saved drafts reset once** (0.7.0). Learners with an attempt in progress from 0.6 start that attempt over on their first visit. Best scores, attempt history, missed questions, and flashcard schedules are kept.

## If you embed the components

- **`check()` and `finish()` return promises** (0.7.0). Grading goes through a `QuizGrader`, which may be remote:

  ```ts
  const result = await quiz.check(questionId);
  ```

  If you only read state afterwards, you can ignore the return value. `QuizPlayer`'s `onComplete` is unchanged.

- **`score` adds up the grades received so far** (0.7.0). Questions without a grade count as `unanswered`; before, every draft answer was graded. Use `isLocked(id)` / `getResult(id)` to tell them apart.
- **The quiz is embedded in two blocks** (0.7.0): `wqf-quiz-data` (the public part) and `wqf-quiz-key` (the answer key). Code that read `wqf-quiz-data` directly should join them:

  ```ts
  import { joinCompiledQuiz } from "web-quiz-framework/engine";
  const quiz = joinCompiledQuiz(data, key);
  ```

- **Removed client exports** (0.9.0): `CatalogApp`, `FlashcardApp`, `SettingsMenu` (and their props, `CatalogData`, `CatalogQuizEntry`), `htmlToText`, `dispatchQuizEvent`, `formatMessage`, `useColorScheme`, and `resolveColorScheme`. They render or run the generated site's own pages. Listen to the `wqf:*` events instead of sending them. `RichContent`, `MessagesProvider`, `createMessages`, and `useTranslate` stay and are now documented (GUIDE §8).

## If you use the engine or schema in code

- **`getQuestionResult(state, questionId)`** lost its `quiz` argument (0.7.0); it reads the grade stored in the session.
- **No Zod schemas are exported** (0.9.0), so a Zod upgrade can't break your code:

  | Before | Now |
  | --- | --- |
  | `QuizDocumentSchema.safeParse(input)` | `validateQuiz(input)`: `{ ok: true, quiz }` or `{ ok: false, issues }` with the `E_*` codes `wqf validate` prints |
  | `SiteConfigSchema.parse(input)` | `parseSiteConfig(input)` |
  | `DEFAULT_SITE_CONFIG` | `parseSiteConfig({})` |
  | per-question schemas, `HEX_COLOR_PATTERN`, `QUIZ_ID_PATTERN`, `QUESTION_ID_PATTERN` | `validateQuiz`; for editor autocomplete, `schemas/quiz.schema.json` and `schemas/config.schema.json` |

- **Removed engine exports** (0.9.0):

  | Before | Now |
  | --- | --- |
  | `gradeSingleChoice`, `gradeMultiSelect`, … `gradeCloze` | `gradeQuestion(question, answer)` |
  | `QUESTION_GRADERS`, `ANSWER_VALIDATORS`, `QuestionGrader` | `gradeQuestion` and `isAnswer`; a plugin API for new question types is planned (PLAN, Phase 9) |
  | `shuffle*`, `createRng`, `mulberry32`, `fnv1a`, `selectPoolQuestionIds`, `Rng`, `PoolMember` | `createSession` shuffles and draws pools for you; `sessionQuestions(quiz, state)` gives the presented order |
  | `resolveCorrectOrder`, `countWords`, `normalizeShortAnswer`, `ShortAnswerNormalizationOptions` | internal; copy them if you need them |

If something you relied on is gone and the table has no replacement for it, open an issue describing what you use it for: an export can come back in a 1.x minor release.
