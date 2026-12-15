---
schemaVersion: "1.0"
id: web-basics-check
title: Web Basics Check (Integrity Mode)
description: A short classroom-style check with integrity mode on. Leaving the tab or full screen is recorded, and the third time submits the quiz.
lang: en
category: Classroom
difficulty: beginner
tags:
  - integrity
  - classroom
author: web-quiz-framework
estimatedMinutes: 5
settings:
  defaultFeedbackMode: deferred
  allowFeedbackModeToggle: false
  passingScore: 60
  timeLimitSeconds: 600
  integrity:
    focusLoss: submit
    maxFocusLoss: 3
    fullscreen: true
    blockCopy: true
---

This quiz demonstrates **integrity mode**, meant for classroom tests. Try it out:

- Switch to another tab or window: you get a warning, and the third time the quiz is submitted.
- Press `Esc` to leave full screen: that counts as leaving too.
- Try to copy a question: copying is blocked and recorded.

Your results screen shows the integrity log. It is a deterrent, not security: this static page contains its answers.

## Markup Language {#q1 type=single-choice}

What does the "M" in **HTML** stand for?

```html
<h1>Welcome</h1>
```

:::options
- [ ] Machine
- [x] Markup
- [ ] Media
- [ ] Module
:::

## Secure Scheme {#q2 type=true-false answer=true}

`https://` URLs encrypt the traffic between the browser and the server.

## Styling Language {#q3 type=short-answer}

Which language styles a web page's colours, fonts, and layout? (three letters)

:::answers
- CSS
:::

## Semantic Elements {#q4 type=multi-select points=2 scoring=partial}

Select every **semantic** HTML element.

:::options
- [x] `<nav>`
- [ ] `<div>`
- [x] `<article>`
- [ ] `<span>`
- [x] `<footer>`
:::

## Request Order {#q5 type=ordering points=2 scoring=partial}

Put these steps of loading a web page in order.

:::order
1. Look up the domain name (DNS)
2. Open a connection to the server
3. Send the HTTP request
4. Render the returned HTML
:::

:::explanation
The browser resolves the name, connects, requests the page, then renders what comes back.
:::
