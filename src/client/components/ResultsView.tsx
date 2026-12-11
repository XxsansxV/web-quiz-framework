import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import {
  gradeSession,
  resolveCorrectOrder,
  type Answer,
  type AttemptSummary,
  type GradeStatus,
  type SessionState,
} from "../../engine";
import type { CompiledQuestion, CompiledQuiz } from "../../schema";
import { useTranslate, type MessageKey, type Translate } from "../i18n";
import { sharedResultUrl, type SharedResult } from "../share";
import {
  attemptHistoryToCsv,
  attemptHistoryToJson,
  loadAttemptHistory,
  recordAttempt,
  updateMissedQuestions,
} from "../storage";
import { formatNumber } from "../format";
import { Icon } from "./Icon";
import { RichContent } from "./RichContent";

export const GRADE_STATUS_KEYS: Record<GradeStatus, MessageKey> = {
  correct: "feedback.correct",
  partial: "feedback.partial",
  incorrect: "feedback.incorrect",
  unanswered: "feedback.unanswered",
  "needs-self-review": "feedback.needs-self-review",
};

export interface ResultsViewProps {
  quiz: CompiledQuiz;
  session: SessionState;
  onRetry: () => void;
  /** Opens the flashcard study mode when provided. */
  onStudy?: () => void;
}

/** Final score summary plus a per-question review of answers and explanations. */
export function ResultsView({ quiz, session, onRetry, onStudy }: ResultsViewProps): JSX.Element {
  const t = useTranslate();
  const score = gradeSession(session, quiz);
  const summary = session.lastAttempt ?? {
    score: score.score,
    maxScore: score.maxScore,
    percentage: score.percentage,
    passed: score.passed,
  };
  const counts: Record<GradeStatus, number> = {
    correct: 0,
    partial: 0,
    incorrect: 0,
    unanswered: 0,
    "needs-self-review": 0,
  };
  for (const result of score.results) {
    counts[result.status] += 1;
  }

  const questionsById = new Map(quiz.questions.map((question) => [question.id, question]));
  const tagTotals = new Map<string, { earned: number; max: number }>();
  for (const result of score.results) {
    const question = questionsById.get(result.questionId);
    if (question === undefined) {
      continue;
    }
    for (const tag of question.tags) {
      const entry = tagTotals.get(tag) ?? { earned: 0, max: 0 };
      entry.earned += result.points;
      entry.max += result.maxPoints;
      tagTotals.set(tag, entry);
    }
  }
  const tagPerformance = [...tagTotals.entries()]
    .map(([tag, { earned, max }]) => ({
      tag,
      earned,
      max,
      percentage: max > 0 ? Math.round((earned / max) * 100) : 0,
    }))
    .sort((a, b) => a.percentage - b.percentage || a.tag.localeCompare(b.tag));

  const [history, setHistory] = useState<AttemptSummary[]>([]);
  const [shareState, setShareState] = useState<"idle" | "copied" | "failed">("idle");
  const [onlyMissed, setOnlyMissed] = useState(false);
  const recorded = useRef(false);

  useEffect(() => {
    if (recorded.current) {
      return;
    }
    recorded.current = true;
    updateMissedQuestions(quiz.slug, score.results);
    recordAttempt(quiz.slug, summary);
    setHistory(loadAttemptHistory(quiz.slug));
  }, [quiz.slug, score.results, summary]);

  const share = (): void => {
    const payload: SharedResult = {
      v: 1,
      quiz: quiz.slug,
      title: quiz.title,
      score: summary.score,
      maxScore: summary.maxScore,
      percentage: summary.percentage,
      passed: summary.passed,
      ...(summary.completedAt === undefined ? {} : { completedAt: summary.completedAt }),
      results: score.results.map((result) => ({
        id: result.questionId,
        status: result.status,
        points: result.points,
        max: result.maxPoints,
      })),
    };
    const clipboard = (navigator as Navigator & { clipboard?: Clipboard }).clipboard;
    if (clipboard === undefined) {
      setShareState("failed");
      return;
    }
    void clipboard
      .writeText(sharedResultUrl(`${location.origin}${location.pathname}`, payload))
      .then(
        () => setShareState("copied"),
        () => setShareState("failed"),
      );
  };

  const download = (content: string, filename: string, mime: string): void => {
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const statuses = (Object.keys(GRADE_STATUS_KEYS) as GradeStatus[]).filter(
    (status) => counts[status] > 0,
  );

  return (
    <main id="wqf-main" class="wqf-results">
      <section class="wqf-card wqf-results__summary" aria-labelledby="wqf-results-title">
        <h1 id="wqf-results-title" class="wqf-results__title" tabIndex={-1} data-wqf-heading>
          {t("results.title")}
        </h1>
        <p class="wqf-results__score">
          {formatNumber(summary.score)} / {formatNumber(summary.maxScore)}{" "}
          <span>({formatNumber(summary.percentage)}%)</span>
        </p>
        <p class={`wqf-badge ${summary.passed ? "wqf-badge--passed" : "wqf-badge--failed"}`}>
          {summary.passed ? t("results.passed") : t("results.notPassed")}
        </p>
        <ul class="wqf-results__breakdown">
          {statuses.map((status) => (
            <li key={status} class={`wqf-results__breakdown-item wqf-badge wqf-badge--${status}`}>
              {t(GRADE_STATUS_KEYS[status])}: <strong>{counts[status]}</strong>
            </li>
          ))}
        </ul>
        <div class="wqf-results__actions">
          {quiz.settings.allowRetry && (
            <button type="button" class="wqf-button wqf-button--primary" onClick={onRetry}>
              {t("results.retry")}
            </button>
          )}
          {onStudy !== undefined && (
            <button type="button" class="wqf-button wqf-button--secondary" onClick={onStudy}>
              {t("flashcards.start")}
            </button>
          )}
          <button type="button" class="wqf-button wqf-button--secondary" onClick={share}>
            {shareState === "copied"
              ? t("results.shareCopied")
              : shareState === "failed"
                ? t("results.shareFailed")
                : t("results.share")}
          </button>
        </div>
      </section>

      <section class="wqf-results__review" aria-labelledby="wqf-review-title">
        <div class="wqf-results__review-header">
          <h2 id="wqf-review-title">{t("results.review")}</h2>
          <button
            type="button"
            class="wqf-button wqf-button--secondary wqf-button--small"
            aria-pressed={onlyMissed}
            onClick={() => {
              setOnlyMissed(!onlyMissed);
            }}
          >
            {t("results.reviewMissed")}
          </button>
        </div>
        {score.results.map((result, index) => {
          if (onlyMissed && result.status === "correct") {
            return null;
          }
          const question = questionsById.get(result.questionId);
          if (question === undefined) {
            return null;
          }
          return (
            <details
              key={question.id}
              class="wqf-card wqf-review-card"
              data-wqf-status={result.status}
              open={result.status !== "correct"}
            >
              <summary class="wqf-review-card__header">
                <Icon name="chevron-down" />
                <span class="wqf-review-card__title">
                  {t("quiz.question", { number: index + 1 })}
                  {question.title === undefined ? "" : `: ${question.title}`}
                </span>
                <span class={`wqf-badge wqf-badge--${result.status}`}>
                  {t(GRADE_STATUS_KEYS[result.status])}
                </span>
                <span class="wqf-review-card__points">
                  {t("feedback.score", {
                    points: formatNumber(result.points),
                    max: formatNumber(result.maxPoints),
                  })}
                </span>
              </summary>
              <div class="wqf-review-card__body">
                {question.type === "cloze" ? null : <RichContent html={question.prompt} />}
                <section class="wqf-review-card__section" aria-label={t("results.yourAnswer")}>
                  <h3 class="wqf-eyebrow">{t("results.yourAnswer")}</h3>
                  <AnswerSummary question={question} answer={session.answers[question.id]} />
                </section>
                {quiz.settings.showCorrectAnswer && result.status !== "correct" && (
                  <section class="wqf-review-card__section" aria-label={t("results.correctAnswer")}>
                    <h3 class="wqf-eyebrow">{t("results.correctAnswer")}</h3>
                    <CorrectAnswerSummary question={question} />
                  </section>
                )}
                {question.explanation !== undefined && (
                  <section class="wqf-review-card__section" aria-label={t("results.explanation")}>
                    <h3 class="wqf-eyebrow">{t("results.explanation")}</h3>
                    <RichContent html={question.explanation} class="wqf-review-card__explanation" />
                  </section>
                )}
              </div>
            </details>
          );
        })}
      </section>

      {tagPerformance.length > 0 && (
        <section class="wqf-card wqf-tag-performance" aria-labelledby="wqf-tag-title">
          <h2 id="wqf-tag-title">{t("results.byTag")}</h2>
          <ul class="wqf-tag-performance__list">
            {tagPerformance.map(({ tag, earned, max, percentage }) => (
              <li key={tag} class="wqf-tag-performance__row">
                <span class="wqf-tag">{tag}</span>
                <span class="wqf-tag-performance__track" aria-hidden="true">
                  <span class="wqf-tag-performance__fill" style={{ width: `${percentage}%` }} />
                </span>
                <span class="wqf-tag-performance__value">
                  {t("results.tagScore", {
                    earned: formatNumber(earned),
                    max: formatNumber(max),
                    percentage,
                  })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {history.length > 0 && (
        <section class="wqf-card wqf-history" aria-labelledby="wqf-history-title">
          <h2 id="wqf-history-title">{t("results.history")}</h2>
          <ol class="wqf-history__list">
            {[...history].reverse().map((attempt, index) => (
              <li key={`${attempt.completedAt ?? "attempt"}-${index}`} class="wqf-history__item">
                <span class="wqf-history__date">
                  {attempt.completedAt === undefined
                    ? t("results.attempt", { number: history.length - index })
                    : new Date(attempt.completedAt).toLocaleString()}
                </span>
                <span>
                  {formatNumber(attempt.score)} / {formatNumber(attempt.maxScore)} (
                  {formatNumber(attempt.percentage)}%)
                </span>
                <span
                  class={`wqf-badge ${attempt.passed ? "wqf-badge--passed" : "wqf-badge--failed"}`}
                >
                  {attempt.passed ? t("results.passed") : t("results.notPassed")}
                </span>
              </li>
            ))}
          </ol>
          <div class="wqf-history__actions">
            <button
              type="button"
              class="wqf-button wqf-button--secondary wqf-button--small"
              onClick={() =>
                download(
                  attemptHistoryToJson(history),
                  `${quiz.slug}-history.json`,
                  "application/json",
                )
              }
            >
              {t("results.exportJson")}
            </button>
            <button
              type="button"
              class="wqf-button wqf-button--secondary wqf-button--small"
              onClick={() =>
                download(attemptHistoryToCsv(history), `${quiz.slug}-history.csv`, "text/csv")
              }
            >
              {t("results.exportCsv")}
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

function RichList({
  items,
  ordered = false,
}: {
  items: (string | undefined)[];
  ordered?: boolean;
}): JSX.Element {
  const t = useTranslate();
  const values = items.filter((item): item is string => item !== undefined);
  if (values.length === 0) {
    return <p class="wqf-muted">{t("results.notProvided")}</p>;
  }
  if (values.length === 1 && !ordered) {
    return <RichContent html={values[0] ?? ""} />;
  }
  const entries = values.map((value, index) => (
    <li key={index}>
      <RichContent html={value} class="wqf-inline" />
    </li>
  ));
  return ordered ? <ol>{entries}</ol> : <ul>{entries}</ul>;
}

function describeAssessment(
  assessment: NonNullable<Extract<Answer, { type: "long-answer" }>["selfAssessment"]>,
  t: Translate,
): string {
  if (assessment.kind === "rubric") {
    return t("results.criteriaChecked", { count: assessment.checkedCriterionIds.length });
  }
  return t(
    assessment.rating === "met"
      ? "question.rating.met"
      : assessment.rating === "partially-met"
        ? "question.rating.partially-met"
        : "question.rating.not-met",
  );
}

function AnswerSummary({
  question,
  answer,
}: {
  question: CompiledQuestion;
  answer: Answer | undefined;
}): JSX.Element {
  const t = useTranslate();
  const noAnswer = <p class="wqf-muted">{t("results.noAnswer")}</p>;
  if (answer === undefined) {
    return noAnswer;
  }
  switch (question.type) {
    case "single-choice": {
      if (answer.type !== "single-choice" || answer.selectedOptionId === null) {
        return noAnswer;
      }
      const option = question.options.find((entry) => entry.id === answer.selectedOptionId);
      return option === undefined ? (
        <p>{answer.selectedOptionId}</p>
      ) : (
        <RichContent html={option.text} />
      );
    }
    case "multi-select": {
      if (answer.type !== "multi-select" || answer.selectedOptionIds.length === 0) {
        return noAnswer;
      }
      return (
        <RichList
          items={answer.selectedOptionIds.map(
            (id) => question.options.find((option) => option.id === id)?.text ?? id,
          )}
        />
      );
    }
    case "true-false":
      if (answer.type !== "true-false" || answer.selectedBoolean === null) {
        return noAnswer;
      }
      return <p>{question.labels[answer.selectedBoolean ? "true" : "false"]}</p>;
    case "short-answer":
      return (
        <p>
          {answer.type === "short-answer" && answer.text.trim() !== ""
            ? answer.text
            : t("results.noAnswer")}
        </p>
      );
    case "long-answer": {
      if (answer.type !== "long-answer" || answer.text.trim() === "") {
        return noAnswer;
      }
      return (
        <>
          <p>{answer.text}</p>
          {answer.selfAssessment !== undefined && (
            <p class="wqf-muted">
              {t("results.selfAssessment", {
                value: describeAssessment(answer.selfAssessment, t),
              })}
            </p>
          )}
        </>
      );
    }
    case "ordering": {
      if (answer.type !== "ordering" || answer.order.length === 0) {
        return noAnswer;
      }
      return (
        <ol>
          {answer.order.map((id) => {
            const item = question.items.find((entry) => entry.id === id);
            return (
              <li key={id}>
                {item === undefined ? id : <RichContent html={item.text} class="wqf-inline" />}
              </li>
            );
          })}
        </ol>
      );
    }
    case "matching": {
      if (answer.type !== "matching" || Object.keys(answer.matches).length === 0) {
        return noAnswer;
      }
      return (
        <ul>
          {question.pairs.map((pair) => {
            const chosen = answer.type === "matching" ? answer.matches[pair.id] : undefined;
            return (
              <li key={pair.id}>
                <RichContent html={pair.left} class="wqf-inline" /> →{" "}
                {chosen === undefined ? (
                  <span class="wqf-muted">{t("results.notMatched")}</span>
                ) : (
                  <RichContent html={chosen} class="wqf-inline" />
                )}
              </li>
            );
          })}
        </ul>
      );
    }
    case "terminal-output": {
      if (answer.type !== "terminal-output" || answer.selectedOptionId === null) {
        return noAnswer;
      }
      const option = question.options.find((entry) => entry.id === answer.selectedOptionId);
      return option === undefined ? (
        <p>{answer.selectedOptionId}</p>
      ) : (
        <RichContent html={option.text} />
      );
    }
    case "cloze": {
      const responses = answer.type === "cloze" ? answer.responses : {};
      return (
        <ul>
          {question.blanks.map((blank) => (
            <li key={blank.id}>
              <strong>{blank.id}</strong>:{" "}
              {responses[blank.id]?.trim() ? responses[blank.id] : t("results.noAnswer")}
            </li>
          ))}
        </ul>
      );
    }
  }
}

export function CorrectAnswerSummary({ question }: { question: CompiledQuestion }): JSX.Element {
  const t = useTranslate();
  switch (question.type) {
    case "single-choice":
      return (
        <RichList
          items={[question.options.find((option) => option.id === question.correctOptionId)?.text]}
        />
      );
    case "multi-select":
      return (
        <RichList
          items={question.correctOptionIds.map(
            (id) => question.options.find((option) => option.id === id)?.text,
          )}
        />
      );
    case "true-false":
      return <p>{question.labels[question.correctAnswer ? "true" : "false"]}</p>;
    case "short-answer":
      return (
        <>
          <RichList items={question.acceptedAnswers} />
          {question.regexPattern !== undefined && (
            <p>
              {t("question.regexPrefix")} <code>{question.regexPattern}</code>
              {question.caseSensitive ? "" : ` ${t("question.regexCaseInsensitive")}`}
            </p>
          )}
        </>
      );
    case "long-answer":
      return <RichList items={[question.sampleAnswer]} />;
    case "ordering": {
      const items = new Map(question.items.map((item) => [item.id, item.text]));
      return <RichList ordered items={resolveCorrectOrder(question).map((id) => items.get(id))} />;
    }
    case "matching":
      return (
        <ul>
          {question.pairs.map((pair) => (
            <li key={pair.id}>
              <RichContent html={pair.left} class="wqf-inline" /> →{" "}
              <RichContent html={pair.right} class="wqf-inline" />
            </li>
          ))}
        </ul>
      );
    case "terminal-output":
      return (
        <RichList
          items={[question.options.find((option) => option.id === question.correctOptionId)?.text]}
        />
      );
    case "cloze":
      return (
        <ul>
          {question.blanks.map((blank) => (
            <li key={blank.id}>
              <strong>{blank.id}</strong>: {blank.acceptedAnswers.join(", ")}
            </li>
          ))}
        </ul>
      );
  }
}
