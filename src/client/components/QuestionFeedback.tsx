import type { JSX } from "preact";
import type { GradeResult, GradeStatus } from "../../engine";
import { RichContent } from "./RichContent";

const STATUS_LABELS: Record<GradeStatus, string> = {
  correct: "Correct",
  partial: "Partial credit",
  incorrect: "Incorrect",
  unanswered: "Unanswered",
  "needs-self-review": "Self-review needed",
};

export interface QuestionFeedbackProps {
  result: GradeResult;
  explanation?: string;
}

/** Live feedback region for a checked question. */
export function QuestionFeedback({ result, explanation }: QuestionFeedbackProps): JSX.Element {
  return (
    <div
      class={`wqf-feedback wqf-feedback--${result.status}`}
      aria-live="polite"
      tabIndex={-1}
      data-wqf-feedback
    >
      <p class="wqf-feedback__status">
        <strong>{STATUS_LABELS[result.status]}</strong>{" "}
        <span class="wqf-feedback__points">
          {result.points} / {result.maxPoints} pts
        </span>
      </p>
      {explanation !== undefined && (
        <RichContent html={explanation} class="wqf-feedback__explanation" />
      )}
    </div>
  );
}
