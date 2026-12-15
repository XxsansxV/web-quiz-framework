---
schemaVersion: "1.0"
id: showcase-markdown
title: Showcase Quiz (Markdown)
description: All 9 question types with code, math, tables, and images, authored in Markdown.
lang: en
cover:
  src: ./assets/cover-markdown.svg
  alt: ""
category: Tooling
difficulty: intermediate
tags:
  - showcase
  - markdown
author: web-quiz-framework
estimatedMinutes: 10
settings:
  defaultFeedbackMode: deferred
  passingScore: 60
---

This showcase is authored in **Markdown**.

| Feature | Covered |
| --- | --- |
| Question types | 9 |
| Rich content | Yes |

![wqf logo](./assets/wqf-logo.svg)

## HTTP Created Status {#q1 type=single-choice points=1}

Which status code means **Created**?

```ts
const status = 201;
```

Inline math: $2^3$

:::options
- [ ] `200 OK`
- [x] `201 Created`
- [ ] `202 Accepted`
- [ ] `204 No Content`
- [ ] `301 Moved Permanently`
:::

:::explanation
`201 Created` confirms the request succeeded and created a resource.
:::

## JavaScript Primitives {#q2 type=multi-select points=2 scoring=partial}

Select all **primitive** types in JavaScript.

:::options
- [x] `string`
- [ ] `array`
- [x] `symbol`
- [x] `bigint`
:::

## TypeScript unknown {#q3 type=true-false answer=false}

In TypeScript, `unknown` is assignable to `string` without narrowing.

:::hint
Think about how `unknown` differs from `any`.
:::

## Request Body Media Type {#q4 type=short-answer}

Which HTTP header specifies the media type of the request body?

:::answers
- Content-Type
- content type
:::

## Build-Time Rich Content {#q5 type=long-answer points=4 minWords=5}

Explain why compiling Markdown at build time improves a static quiz site.

:::sample-answer
Build-time compilation avoids shipping heavy Markdown, KaTeX, and Shiki bundles to the browser, speeds up rendering, and sanitizes HTML once before deployment.
:::

:::rubric
- [2] Mentions a smaller client bundle
- [2] Mentions faster rendering or build-time sanitization
:::

## Build Pipeline Order {#q6 type=ordering points=3 scoring=partial}

Order the `wqf` pipeline stages from first to last.

:::order
1. Parse `.json` or `.md` source files
2. Validate against the canonical schema
3. Compile rich content and sanitize HTML
4. Emit static HTML and client bundles
:::

:::explanation
Sources are parsed, validated, compiled, then emitted.

![The wqf build pipeline: parse, validate, compile, emit](./assets/pipeline.svg)
:::

## CLI Commands {#q7 type=matching points=3 scoring=partial}

Match each CLI command to its responsibility.

:::pairs
- `wqf validate` :: Checks schema compliance
- `wqf convert` :: Translates between `.md` and `.json`
- `wqf build` :: Generates static HTML and assets
:::

:::distractors
- Starts a hosted database server
:::

## Terminal Output {#q8 type=terminal-output command="echo hello" shell=bash}

What does this command print?

:::options
- [x] `hello`
- [ ] `world`
:::

## Cloze {#q9 type=cloze points=2}

The default HTTPS port is {{port}} and the scheme is {{scheme}}.

:::blanks
- {#port} 443
- {#scheme} https
:::
