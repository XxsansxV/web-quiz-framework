import type { ComponentChildren, JSX } from "preact";
import type { CompiledQuestion } from "../../../schema";
import { useTranslate } from "../../i18n";
import { Icon } from "../Icon";
import { RichContent } from "../RichContent";

export interface QuestionFrameProps {
  question: CompiledQuestion;
  /** Locked after grading: inputs are disabled but stay fully readable. */
  disabled?: boolean | undefined;
  /** Replaces the compiled prompt (cloze shows an instruction instead). */
  label?: ComponentChildren;
  children: ComponentChildren;
}

/**
 * Group wrapper shared by every question type. The prompt is a normal block
 * (not a `<legend>`, which sizes to its content and lets images, tables, and
 * code overflow the card) that names the group through `aria-labelledby`.
 */
export function QuestionFrame({
  question,
  disabled,
  label,
  children,
}: QuestionFrameProps): JSX.Element {
  const promptId = `wqf-${question.id}-prompt`;
  return (
    <fieldset
      class={`wqf-question wqf-question--${question.type}${disabled === true ? " wqf-question--locked" : ""}`}
      disabled={disabled}
      aria-labelledby={promptId}
    >
      <div class="wqf-question__prompt" id={promptId}>
        {label ?? <RichContent html={question.prompt} />}
      </div>
      {children}
    </fieldset>
  );
}

/** Graded state of one choice (or row) once feedback is shown. */
export type ChoiceStatus = "correct" | "incorrect" | "missed";

/**
 * `correct`: picked and right. `incorrect`: picked and wrong. `missed`: a right
 * answer that was not picked. Unpicked wrong answers have no status.
 */
export function choiceStatus(
  graded: boolean,
  selected: boolean,
  isCorrect: boolean,
): ChoiceStatus | undefined {
  if (!graded) {
    return undefined;
  }
  if (selected) {
    return isCorrect ? "correct" : "incorrect";
  }
  return isCorrect ? "missed" : undefined;
}

export interface StatusLabelProps {
  status: ChoiceStatus;
  /** Wording for `missed`: "Correct answer" (single answer) or "Missed" (multi-select). */
  missedLabel?: "correctAnswer" | "missed";
}

/** Icon plus text naming a graded choice, so feedback never relies on color. */
export function StatusLabel({
  status,
  missedLabel = "correctAnswer",
}: StatusLabelProps): JSX.Element {
  const t = useTranslate();
  if (status === "missed") {
    return (
      <span class="wqf-status-label" data-wqf-status="missed">
        <Icon name="check" />
        {t(missedLabel === "missed" ? "question.status.missed" : "question.status.correctAnswer")}
      </span>
    );
  }
  return (
    <span class="wqf-status-label" data-wqf-status={status}>
      <Icon name={status === "correct" ? "check" : "close"} />
      {t("question.status.yourAnswer")}
      <span class="wqf-visually-hidden">
        {", "}
        {t(status === "correct" ? "question.status.correct" : "question.status.incorrect")}
      </span>
    </span>
  );
}
