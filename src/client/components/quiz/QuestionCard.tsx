import type { JSX, TargetedKeyboardEvent } from "preact";
import { hasResponse, type Answer, type GradeResult } from "../../../engine";
import type { CompiledQuestion, CompiledQuiz } from "../../../schema";
import { formatNumber } from "../../format";
import { useTranslate } from "../../i18n";
import { HintToggle } from "../HintToggle";
import { QuestionFeedback } from "../QuestionFeedback";
import { initialAnswer, QuestionView } from "../questions";
import { KEY_ATTRIBUTE, PRIMARY_KEYS } from "./keyboard";
import { useContentLang } from "../../content-lang";

export interface QuestionCardProps {
  quiz: CompiledQuiz;
  question: CompiledQuestion;
  index: number;
  answer: Answer | undefined;
  result: GradeResult | undefined;
  locked: boolean;
  /** Immediate feedback mode: the card offers Check answer. */
  immediate: boolean;
  printing: boolean;
  /** Seed for option shuffling (`settings.shuffleOptions`), else undefined. */
  optionSeed: string | undefined;
  /** Self-assessment review: the assessment is shown and the answer is read-only. */
  reviewMode?: boolean;
  onAnswer: (answer: Answer) => void;
  /** Grades the question, with `answer` applied first when given. */
  onCheck: (answer?: Answer) => void;
  onKeyDown: (event: TargetedKeyboardEvent<HTMLElement>) => void;
  /** Extra controls after Check answer (pagination); receives whether Check is offered. */
  actions?: (canCheck: boolean) => JSX.Element;
}

/** One question: heading, controls, hint, feedback, and the action bar. */
export function QuestionCard({
  quiz,
  question,
  index,
  answer,
  result,
  locked,
  immediate,
  printing,
  optionSeed,
  reviewMode,
  onAnswer,
  onCheck,
  onKeyDown,
  actions,
}: QuestionCardProps): JSX.Element {
  const t = useTranslate();
  const contentLang = useContentLang();
  const canCheck = immediate && result === undefined && !locked && reviewMode !== true;
  // An untouched ordering question can be checked in its shown order.
  const fallback =
    canCheck && answer === undefined ? initialAnswer(question, quiz.slug) : undefined;
  const showCheck = question.type !== "long-answer" && canCheck && !printing;
  const checkBlocked = !hasResponse(answer) && fallback === undefined;
  const checkHelpId = `wqf-${question.id}-check-help`;
  return (
    <article
      class="wqf-card wqf-question-card"
      id={`wqf-question-${question.id}`}
      aria-labelledby={`wqf-q-${index}`}
      onKeyDown={onKeyDown}
    >
      <header class="wqf-question-card__header">
        <h2 id={`wqf-q-${index}`} class="wqf-question-card__title">
          {t("quiz.question", { number: index + 1 })}
          {question.title !== undefined && (
            <>
              {": "}
              <span {...contentLang}>{question.title}</span>
            </>
          )}
        </h2>
        <span class="wqf-question-card__points">
          {t(question.points === 1 ? "question.points.one" : "question.points.other", {
            points: formatNumber(question.points),
          })}
        </span>
      </header>
      <QuestionView
        question={question}
        answer={answer}
        onChange={onAnswer}
        result={result}
        disabled={locked}
        showCorrectAnswer={quiz.settings.showCorrectAnswer}
        onCheck={canCheck && !checkBlocked ? () => onCheck(fallback) : undefined}
        seed={quiz.slug}
        optionSeed={optionSeed}
        reviewMode={reviewMode}
      />
      {question.hint !== undefined && <HintToggle html={question.hint} />}
      {result !== undefined && (
        <QuestionFeedback result={result} explanation={question.explanation} />
      )}
      {(showCheck || actions !== undefined) && (
        <div class="wqf-question-card__actions">
          {showCheck && (
            <button
              type="button"
              class="wqf-button wqf-button--primary"
              disabled={checkBlocked}
              {...{ [KEY_ATTRIBUTE]: "check" }}
              aria-keyshortcuts={PRIMARY_KEYS}
              aria-describedby={checkBlocked ? checkHelpId : undefined}
              onClick={() => onCheck(fallback)}
            >
              {t("quiz.check")}
            </button>
          )}
          {showCheck && checkBlocked && (
            <span id={checkHelpId} class="wqf-visually-hidden">
              {t("quiz.checkHelp")}
            </span>
          )}
          {actions?.(canCheck)}
        </div>
      )}
    </article>
  );
}
