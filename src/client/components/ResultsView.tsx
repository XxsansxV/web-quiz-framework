import type { JSX } from "preact";
import {
  gradeSession,
  resolveCorrectOrder,
  type Answer,
  type GradeStatus,
  type SessionState,
} from "../../engine";
import type { CompiledQuestion, CompiledQuiz } from "../../schema";
import { RichContent } from "./RichContent";

const STATUS_LABELS: Record<GradeStatus, string> = {
  correct: "Correct",
  partial: "Partial",
  incorrect: "Incorrect",
  unanswered: "Unanswered",
  "needs-self-review": "Self-review",
};

export interface ResultsViewProps {
  quiz: CompiledQuiz;
  session: SessionState;
  onRetry: () => void;
}

/** Final score summary plus a per-question review of answers and explanations. */
export function ResultsView({ quiz, session, onRetry }: ResultsViewProps): JSX.Element {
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

  return (
    <main class="wqf-results">
      <section class="wqf-results__summary" aria-labelledby="wqf-results-title">
        <h1 id="wqf-results-title" class="wqf-results__title">
          Results
        </h1>
        <p class="wqf-results__score">
          {summary.score} / {summary.maxScore} <span>({summary.percentage}%)</span>
        </p>
        <p class={`wqf-badge ${summary.passed ? "wqf-badge--passed" : "wqf-badge--failed"}`}>
          {summary.passed ? "Passed" : "Not passed"}
        </p>
        <ul class="wqf-results__breakdown">
          {(Object.keys(STATUS_LABELS) as GradeStatus[]).map((status) => (
            <li key={status} class={`wqf-results__breakdown-item wqf-badge--${status}`}>
              {STATUS_LABELS[status]}: <strong>{counts[status]}</strong>
            </li>
          ))}
        </ul>
        <div class="wqf-results__actions">
          {quiz.settings.allowRetry && (
            <button type="button" class="wqf-button wqf-button--primary" onClick={onRetry}>
              Retry quiz
            </button>
          )}
          <a class="wqf-button wqf-button--secondary" href="../../index.html">
            Back to all quizzes
          </a>
        </div>
      </section>

      <section class="wqf-results__review" aria-labelledby="wqf-review-title">
        <h2 id="wqf-review-title">Review</h2>
        {quiz.questions.map((question, index) => {
          const result = score.results[index];
          if (result === undefined) {
            return null;
          }
          return (
            <article key={question.id} class="wqf-review-card">
              <header class="wqf-review-card__header">
                <h3>
                  Question {index + 1}
                  {question.title === undefined ? "" : `: ${question.title}`}
                </h3>
                <span class={`wqf-badge wqf-badge--${result.status}`}>
                  {STATUS_LABELS[result.status]}
                </span>
                <span class="wqf-review-card__points">
                  {result.points} / {result.maxPoints} pts
                </span>
              </header>
              <RichContent html={question.prompt} />
              <section class="wqf-review-card__section" aria-label="Your answer">
                <h4>Your answer</h4>
                <AnswerSummary question={question} answer={session.answers[question.id]} />
              </section>
              {quiz.settings.showCorrectAnswer && (
                <section class="wqf-review-card__section" aria-label="Correct answer">
                  <h4>Correct answer</h4>
                  <CorrectAnswerSummary question={question} />
                </section>
              )}
              {question.explanation !== undefined && (
                <RichContent html={question.explanation} class="wqf-review-card__explanation" />
              )}
            </article>
          );
        })}
      </section>
    </main>
  );
}

function RichList({ items }: { items: (string | undefined)[] }): JSX.Element {
  const values = items.filter((item): item is string => item !== undefined);
  if (values.length === 0) {
    return <p class="wqf-muted">Not provided.</p>;
  }
  return (
    <ul>
      {values.map((value, index) => (
        <li key={index}>
          <RichContent html={value} class="wqf-inline" />
        </li>
      ))}
    </ul>
  );
}

function describeAssessment(
  assessment: NonNullable<Extract<Answer, { type: "long-answer" }>["selfAssessment"]>,
): string {
  if (assessment.kind === "rubric") {
    return `${assessment.checkedCriterionIds.length} rubric criteria checked`;
  }
  return assessment.rating === "met"
    ? "Met expectations"
    : assessment.rating === "partially-met"
      ? "Partially met"
      : "Not met";
}

function AnswerSummary({
  question,
  answer,
}: {
  question: CompiledQuestion;
  answer: Answer | undefined;
}): JSX.Element {
  if (answer === undefined) {
    return <p class="wqf-muted">No answer.</p>;
  }
  switch (question.type) {
    case "single-choice": {
      if (answer.type !== "single-choice" || answer.selectedOptionId === null) {
        return <p class="wqf-muted">No answer.</p>;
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
        return <p class="wqf-muted">No answer.</p>;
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
        return <p class="wqf-muted">No answer.</p>;
      }
      return <p>{question.labels[answer.selectedBoolean ? "true" : "false"]}</p>;
    case "short-answer":
      return (
        <p>
          {answer.type === "short-answer" && answer.text.trim() !== "" ? answer.text : "No answer."}
        </p>
      );
    case "long-answer": {
      if (answer.type !== "long-answer" || answer.text.trim() === "") {
        return <p class="wqf-muted">No answer.</p>;
      }
      return (
        <>
          <p>{answer.text}</p>
          {answer.selfAssessment !== undefined && (
            <p class="wqf-muted">Self-assessment: {describeAssessment(answer.selfAssessment)}</p>
          )}
        </>
      );
    }
    case "ordering": {
      if (answer.type !== "ordering" || answer.order.length === 0) {
        return <p class="wqf-muted">No answer.</p>;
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
        return <p class="wqf-muted">No answer.</p>;
      }
      return (
        <ul>
          {question.pairs.map((pair) => {
            const chosen = answer.type === "matching" ? answer.matches[pair.id] : undefined;
            return (
              <li key={pair.id}>
                <RichContent html={pair.left} class="wqf-inline" /> →{" "}
                {chosen === undefined ? (
                  <span class="wqf-muted">Not matched</span>
                ) : (
                  <RichContent html={chosen} class="wqf-inline" />
                )}
              </li>
            );
          })}
        </ul>
      );
    }
  }
}

function CorrectAnswerSummary({ question }: { question: CompiledQuestion }): JSX.Element {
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
              Matching <code>{question.regexPattern}</code>
              {question.caseSensitive ? "" : " (case-insensitive)"}
            </p>
          )}
        </>
      );
    case "long-answer":
      return <RichList items={[question.sampleAnswer]} />;
    case "ordering": {
      const items = new Map(question.items.map((item) => [item.id, item.text]));
      return <RichList items={resolveCorrectOrder(question).map((id) => items.get(id))} />;
    }
    case "matching":
      return <RichList items={question.pairs.map((pair) => pair.right)} />;
  }
}
