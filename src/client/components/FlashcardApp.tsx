import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { CompiledQuiz } from "../../schema";
import { useTranslate, type Translate } from "../i18n";
import { scheduleCard, studyQueue, type SrsRating } from "../srs";
import { loadSrsCards, recordSrsReview, type StorageLike } from "../storage";
import { RichContent } from "./RichContent";
import { KEY_ATTRIBUTE, PRIMARY_KEYS } from "./quiz/keyboard";
import { CorrectAnswerSummary } from "./results/AnswerSummary";

export interface FlashcardAppProps {
  quiz: CompiledQuiz;
  /** Leaves study mode (the top bar's Back button does the same). */
  onExit: () => void;
  /** Injectable for tests; defaults to localStorage. */
  storage?: StorageLike | undefined;
}

const RATINGS: SrsRating[] = ["again", "hard", "good", "easy"];

/** Short "next review" interval: `10 min`, `5 h`, `3 d`. */
function formatInterval(milliseconds: number, t: Translate): string {
  const minutes = Math.max(1, Math.round(milliseconds / 60_000));
  if (minutes < 60) {
    return t("flashcards.interval.minutes", { count: minutes });
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return t("flashcards.interval.hours", { count: hours });
  }
  return t("flashcards.interval.days", { count: Math.round(hours / 24) });
}

/** Flip-card study mode backed by spaced-repetition scheduling. */
export function FlashcardApp({ quiz, onExit, storage }: FlashcardAppProps): JSX.Element {
  const t = useTranslate();
  const [cards, setCards] = useState(() => loadSrsCards(quiz.slug, storage));
  const [queue] = useState<string[]>(() =>
    studyQueue(
      quiz.questions.map((question) => question.id),
      loadSrsCards(quiz.slug, storage),
      Date.now(),
    ),
  );
  const [allMode, setAllMode] = useState(false);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const cardTitleRef = useRef<HTMLHeadingElement>(null);
  const answerTitleRef = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  useLayoutEffect(() => {
    if (moveFocus.current) {
      moveFocus.current = false;
      (answerTitleRef.current ?? cardTitleRef.current ?? headingRef.current)?.focus();
    }
  }, [revealed, index, allMode]);

  const allIds = quiz.questions.map((question) => question.id);
  const effectiveQueue = allMode ? allIds : queue;
  const currentId = effectiveQueue[index];
  const question = quiz.questions.find((entry) => entry.id === currentId);

  const rate = (rating: SrsRating): void => {
    if (currentId === undefined) {
      return;
    }
    const next = recordSrsReview(quiz.slug, currentId, rating, Date.now(), storage);
    setCards(next);
    moveFocus.current = true;
    setRevealed(false);
    setIndex(index + 1);
  };

  // Single-character shortcuts are active only while focus is in study mode:
  // Space shows the answer, then 1–4 rate the card.
  const handleKey = (event: KeyboardEvent): void => {
    if (
      !revealed &&
      event.key === " " &&
      !event.defaultPrevented &&
      !event.repeat &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !(
        event.target instanceof HTMLElement &&
        event.target.closest("button, a, input, textarea, select, [contenteditable]") !== null
      )
    ) {
      event.preventDefault();
      moveFocus.current = true;
      setRevealed(true);
      return;
    }
    if (
      !revealed ||
      event.defaultPrevented ||
      event.repeat ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      (event.target instanceof HTMLElement &&
        event.target.closest("input, textarea, select, [contenteditable]") !== null)
    ) {
      return;
    }
    const rating = RATINGS[Number(event.key) - 1];
    if (rating !== undefined && /^[1-4]$/.test(event.key)) {
      event.preventDefault();
      rate(rating);
    }
  };

  const heading = (
    <h1 ref={headingRef} class="wqf-flashcards__title" tabIndex={-1} data-wqf-heading>
      {t("flashcards.title")}
    </h1>
  );

  if (question === undefined) {
    return (
      <main id="wqf-main" class="wqf-flashcards">
        <header class="wqf-flashcards__header">{heading}</header>
        <div class="wqf-card wqf-flashcards__empty">
          <p>{t("flashcards.empty")}</p>
          <div class="wqf-flashcards__empty-actions">
            {!allMode ? (
              <button
                type="button"
                class="wqf-button wqf-button--primary"
                onClick={() => {
                  moveFocus.current = true;
                  setAllMode(true);
                  setIndex(0);
                  setRevealed(false);
                }}
              >
                {t("flashcards.studyAll")}
              </button>
            ) : (
              <button
                type="button"
                class="wqf-button wqf-button--primary"
                onClick={() => {
                  moveFocus.current = true;
                  setIndex(0);
                  setRevealed(false);
                }}
              >
                {t("flashcards.restart")}
              </button>
            )}
            <button type="button" class="wqf-button wqf-button--secondary" onClick={onExit}>
              {t("flashcards.exit")}
            </button>
          </div>
        </div>
      </main>
    );
  }

  const questionNumber = quiz.questions.indexOf(question) + 1;
  const now = Date.now();
  return (
    <main id="wqf-main" class="wqf-flashcards" onKeyDown={handleKey}>
      <header class="wqf-flashcards__header">
        {heading}
        <span class="wqf-flashcards__progress">
          {t("flashcards.progress", {
            current: index + 1,
            total: effectiveQueue.length,
          })}
        </span>
      </header>
      <div class="wqf-progress" aria-hidden="true">
        <div
          class="wqf-progress__bar"
          style={{ width: `${((index + 1) / effectiveQueue.length) * 100}%` }}
        />
      </div>

      <article
        key={question.id}
        class="wqf-card wqf-flashcard"
        aria-labelledby="wqf-flashcard-title"
      >
        <h2 ref={cardTitleRef} id="wqf-flashcard-title" class="wqf-flashcard__title" tabIndex={-1}>
          {question.title ?? t("quiz.question", { number: questionNumber })}
        </h2>
        <RichContent html={question.prompt} />

        {revealed ? (
          <section class="wqf-flashcard__answer" aria-labelledby="wqf-flashcard-answer">
            <h3 ref={answerTitleRef} id="wqf-flashcard-answer" class="wqf-eyebrow" tabIndex={-1}>
              {t("results.correctAnswer")}
            </h3>
            <CorrectAnswerSummary question={question} />
            {question.explanation !== undefined && (
              <>
                <h3 class="wqf-eyebrow wqf-flashcard__explanation-title">
                  {t("results.explanation")}
                </h3>
                <RichContent html={question.explanation} />
              </>
            )}
          </section>
        ) : (
          <button
            type="button"
            class="wqf-button wqf-button--primary wqf-flashcard__reveal"
            {...{ [KEY_ATTRIBUTE]: "primary" }}
            aria-keyshortcuts={`${PRIMARY_KEYS} Space`}
            onClick={() => {
              moveFocus.current = true;
              setRevealed(true);
            }}
          >
            {t("flashcards.showAnswer")}
          </button>
        )}
      </article>

      {revealed && (
        <>
          <div class="wqf-flashcards__ratings" role="group" aria-label={t("flashcards.rate")}>
            {RATINGS.map((rating, ratingIndex) => {
              const next = scheduleCard(cards[question.id], rating, now);
              const interval = formatInterval(next.dueAt - now, t);
              const label = t(`flashcards.rating.${rating}`);
              return (
                <button
                  key={rating}
                  type="button"
                  class={`wqf-button wqf-button--secondary wqf-flashcards__rating wqf-flashcards__rating--${rating}`}
                  aria-keyshortcuts={String(ratingIndex + 1)}
                  onClick={() => {
                    rate(rating);
                  }}
                >
                  {/* The visible text is the accessible name (WCAG 2.5.3); the
                      shortcut digit is announced through aria-keyshortcuts. */}
                  <span class="wqf-flashcards__rating-label">{label}</span>
                  <span class="wqf-flashcards__rating-meta">
                    <kbd aria-hidden="true">{ratingIndex + 1}</kbd>
                    <span aria-hidden="true"> · </span>
                    <span class="wqf-visually-hidden">
                      {t("flashcards.nextReview", { interval })}
                    </span>
                    <span aria-hidden="true">{interval}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <p class="wqf-flashcards__hint">{t("flashcards.keyHint")}</p>
        </>
      )}
    </main>
  );
}
