---
schemaVersion: "1.0"
id: web-fundamentals-demo
title: Web Fundamentals & Tooling Quiz
description: Demonstrates all 7 graded question types and rich content.
category: Web Engineering
difficulty: beginner
tags:
  - http
  - javascript
  - tooling
settings:
  defaultFeedbackMode: immediate
  allowFeedbackModeToggle: true
  passingScore: 70
  layout: paginated
---

Welcome! Read each question carefully. You can switch between **Immediate** and **Deferred** feedback at any time.

## HTTP Created Status {#q1 type=single-choice points=1}

Which HTTP status code indicates a resource was successfully **created**?

:::options
- [ ] `200 OK`
- [x] `201 Created`
- [ ] `202 Accepted`
- [ ] `204 No Content`
- [ ] `301 Moved Permanently`
:::

:::explanation
`201 Created` confirms the request succeeded and created one or more new resources.
:::

## JavaScript Primitives {#q2 type=multi-select points=2 scoring=partial}

Select all **primitive** types in JavaScript:

:::options
- [x] `string`
- [ ] `array`
- [x] `symbol`
- [x] `bigint`
:::

## TypeScript unknown {#q3 type=true-false points=1 answer=false}

In TypeScript, a value of type `unknown` can be assigned directly to `string` without type narrowing.

:::hint
Think about how `unknown` differs from `any`.
:::

## Request Body Media Type {#q4 type=short-answer points=1 caseSensitive=false}

Which HTTP header specifies the media type of the request body?

:::answers
- Content-Type
- content type
:::

## Build-Time Rich Content {#q5 type=long-answer points=4 grading=self-assessment minWords=15}

Explain why compiling Markdown and syntax highlighting at **build time** improves a static quiz site.

:::sample-answer
Build-time compilation avoids shipping heavy Markdown, KaTeX, and Shiki JavaScript bundles to the browser, speeds up initial rendering, and ensures HTML sanitization runs once before deployment.
:::

:::rubric
- [2] Explains reduced client bundle size / zero runtime parser overhead
- [2] Explains faster rendering or build-time HTML sanitization
:::

## Build Pipeline Order {#q6 type=ordering points=3 scoring=partial}

Order the `wqf` pipeline stages from first to last:

:::order
1. Parse `.json` or `.md` source files
2. Validate against the canonical Zod schema
3. Compile rich content and sanitize HTML
4. Emit static HTML and assets to `dist/`
:::

## CLI Commands {#q7 type=matching points=3 scoring=partial}

Match each CLI command to its purpose:

:::pairs
- `wqf validate` :: Checks schema compliance with line/column diagnostics
- `wqf convert` :: Translates between `.md` and `.json`
- `wqf build` :: Emits static HTML, CSS, and media assets
:::

:::distractors
- Starts a hosted SQL database
:::
