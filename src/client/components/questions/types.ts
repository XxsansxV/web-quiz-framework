import type { CompiledQuestion } from "../../../schema";
import type { Answer, GradeResult } from "../../../engine";

/** Props shared by every question component. */
export interface QuestionComponentProps<Q extends CompiledQuestion> {
  question: Q;
  answer: Answer | undefined;
  onChange: (answer: Answer) => void;
  result?: GradeResult;
  disabled?: boolean;
  showCorrectAnswer: boolean;
  /** Grades/locks the question (immediate feedback mode). */
  onCheck?: () => void;
  /** Deterministic seed for presentation shuffles. */
  seed: string;
  /**
   * When set, choice options are shuffled with this seed
   * (`settings.shuffleOptions`). Leave undefined to keep authored order.
   */
  optionSeed?: string | undefined;
  /** Rendered inside the results/self-review flow. */
  reviewMode?: boolean;
}
