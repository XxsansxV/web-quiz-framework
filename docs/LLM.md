# Generating Quizzes with an LLM

Use this page as a starting point when asking an assistant to write a quiz. The full data contract lives in [SCHEMA.md](./SCHEMA.md); this page is deliberately short.

## Prompt Template

Copy the block below, fill in the placeholders, and ask the model to return only the quiz file.

```text
You are writing a quiz for web-quiz-framework (schemaVersion "1.0").

Topic: {{TOPIC}}
Audience: {{AUDIENCE}}
Number of questions: {{N}}
Preferred format: Markdown (.md)

Rules:
- Output one complete Markdown quiz file and nothing else.
- Start with YAML frontmatter: schemaVersion: "1.0", a kebab-case id, and a title.
  If the quiz is in another language than the site, add lang (e.g. lang: ar).
- Each question starts with a level-2 heading ending in an attribute block:
  ## Title {#unique-id type=<question type> points=<number>}
- Put the question prompt as Markdown between the heading and the directives.
- Use :::options for choice types and terminal-output (which also needs command="..." on
  the heading), :::answers for short-answer, :::order for ordering,
  :::pairs and :::distractors for matching, :::blanks for cloze, and
  :::sample-answer / :::rubric for long-answer self-assessment.
- Every choice question needs at least 2 options; mark correct options with [x].
- If a long-answer question has a rubric, the rubric points must sum to its points.
- Do not invent fields or directives outside docs/SCHEMA.md.

Return only the quiz file.
```

## Complete Document

Every quiz is frontmatter plus a list of question blocks:

```markdown
---
schemaVersion: "1.0"
id: my-quiz
title: My Quiz
---

## Which status code means Created? {#q1 type=single-choice}

Which HTTP status code indicates a resource was created?

:::options
- [ ] `200 OK`
- [x] `201 Created`
:::
```

## Minimal Examples Per Question Type

Paste any of these blocks under a frontmatter section.

### `single-choice`

```markdown
## Which status code means Created? {#q1 type=single-choice}

Which HTTP status code indicates a resource was created?

:::options
- [ ] `200 OK`
- [x] `201 Created`
:::
```

### `multi-select`

```markdown
## Select the primitives {#q2 type=multi-select points=2 scoring=partial}

Select all primitive types in JavaScript.

:::options
- [x] `string`
- [ ] `array`
- [x] `symbol`
:::
```

### `true-false`

```markdown
## True or false {#q3 type=true-false answer=false}

In TypeScript, `unknown` is assignable to `string` without narrowing.
```

### `short-answer`

```markdown
## Request body media type {#q4 type=short-answer}

Which HTTP header specifies the media type of the request body?

:::answers
- Content-Type
- content type
:::
```

For a pattern, add a `/^...$/` item to `:::answers`. Always anchor it with `^` and `$`: an unanchored pattern matches anywhere in the answer. Escape a comma in a cloze answer as `\,` and a `::` in a matching pair's left side as `\::`.

### `long-answer` (keyword mode)

```markdown
## Explain build-time rendering {#q5 type=long-answer points=2 grading=keyword}

Why is compiling Markdown at build time useful for a static quiz site?

:::keywords
- bundle
- sanitization
:::
```

For rubric-based self-assessment, add `:::sample-answer` and a `:::rubric` whose points sum to the question's `points`.

### `ordering`

```markdown
## Order the pipeline {#q6 type=ordering points=3 scoring=partial}

Order the stages from first to last.

:::order
1. Parse the source files
2. Validate the schema
3. Compile rich content
:::
```

### `matching`

```markdown
## Match the commands {#q7 type=matching points=2 scoring=partial}

Match each command to its purpose.

:::pairs
- `wqf validate` :: Checks schema compliance (without paths: the whole site, like the build)
- `wqf build` :: Generates the static site
:::

:::distractors
- Starts a database server
:::
```

### `terminal-output`

```markdown
## Terminal output {#q8 type=terminal-output command="echo hello"}

What does this command print?

:::options
- [x] `hello`
- [ ] `world`
:::
```

### `cloze`

```markdown
## Cloze {#q9 type=cloze points=2}

The default HTTPS port is {{port}} and the scheme is {{scheme}}.

:::blanks
- {#port} 443
- {#scheme} https
:::
```

## Always Validate the Output

LLMs make small structural mistakes. Before using a generated quiz, run:

```bash
wqf validate my-quiz.md
```

Fix every diagnostic (for example `E_TOO_SMALL` for too few options, `E_UNKNOWN_OPTION_ID` for a wrong answer id, or `E_RUBRIC_TOTAL_MISMATCH`) and validate again. `wqf validate my-quiz.md --format json` gives machine-readable output, and `wqf convert my-quiz.md --to json` produces the canonical JSON form.
