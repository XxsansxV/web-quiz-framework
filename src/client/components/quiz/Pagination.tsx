import type { JSX } from "preact";
import { useTranslate } from "../../i18n";
import { Icon } from "../Icon";
import { PREVIOUS_KEYS, PRIMARY_KEYS } from "./keyboard";

export interface PaginationProps {
  index: number;
  questionCount: number;
  /** While Check answer is offered, Next/Finish steps back to secondary. */
  canCheck: boolean;
  onNavigate: (index: number) => void;
  onFinish: () => void;
}

/** Previous / Next, with Next becoming Finish on the last question. */
export function Pagination({
  index,
  questionCount,
  canCheck,
  onNavigate,
  onFinish,
}: PaginationProps): JSX.Element {
  const t = useTranslate();
  const isLast = index >= questionCount - 1;
  // One primary action: Check while the question is unchecked, then Next.
  const forward = canCheck ? "wqf-button--secondary" : "wqf-button--primary";
  return (
    <nav class="wqf-pagination" aria-label={t("quiz.pagination")}>
      <button
        type="button"
        class="wqf-button wqf-button--quiet wqf-pagination__previous"
        disabled={index === 0}
        aria-keyshortcuts={PREVIOUS_KEYS}
        onClick={() => onNavigate(index - 1)}
      >
        <Icon name="arrow-left" />
        {t("quiz.previous")}
      </button>
      {isLast ? (
        <button
          key={`finish-${forward}`}
          type="button"
          class={`wqf-button ${forward}`}
          aria-keyshortcuts={canCheck ? undefined : PRIMARY_KEYS}
          onClick={onFinish}
        >
          {t("quiz.finish")}
        </button>
      ) : (
        <button
          key={`next-${forward}`}
          type="button"
          class={`wqf-button ${forward}`}
          aria-keyshortcuts={canCheck ? undefined : PRIMARY_KEYS}
          onClick={() => onNavigate(index + 1)}
        >
          {t("quiz.next")}
          <Icon name="arrow-right" />
        </button>
      )}
    </nav>
  );
}
