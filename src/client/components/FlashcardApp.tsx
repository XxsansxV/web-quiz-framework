import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { CompiledQuiz } from "../../schema";
import { useTranslate, type Translate } from "../i18n";
import { scheduleCard, studyQueue, type SrsRating } from "../srs";
import { loadSrsCards, recordSrsReview, type StorageLike } from "../storage";
import { RichContent } from "./RichContent";
import { CorrectAnswerSummary } from "./ResultsView";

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
    setRevealed(false);
    setIndex(index + 1);
  };

  // Keys 1–4 rate a revealed card (outside text fields).
  useEffect(() => {
    if (!revealed || question === undefined) {
      return;
    }
    const handleKey = (event: KeyboardEvent): void => {
      const target = event.target;
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        (target instanceof HTMLElement && target.closest("input, textarea, select") !== null)
      ) {
        return;
      }
      const rating = RATINGS[Number(event.key) - 1];
      if (rating !== undefined && /^[1-4]$/.test(event.key)) {
        event.preventDefault();
        rate(rating);
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("keydown", handleKey);
    };
  });

  const heading = (
    <h1 class="wqf-flashcards__title" tabIndex={-1} data-wqf-heading>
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
    <main id="wqf-main" class="wqf-flashcards">
      <header class="wqf-flashcards__header">
        {heading}
        <span class="wqf-flashcards__progress">
          {t("flashcards.progress", {
            current: index + 1,
            total: effectiveQueue.length,
          })}
        </span>
      </header>

      <article class="wqf-card wqf-flashcard" aria-live="polite">
        <h2 class="wqf-flashcard__title">
          {question.title ?? t("quiz.question", { number: questionNumber })}
        </h2>
        <RichContent html={question.prompt} />

        {revealed ? (
          <section class="wqf-flashcard__answer" aria-label={t("results.correctAnswer")}>
            <h3 class="wqf-eyebrow">{t("results.correctAnswer")}</h3>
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
            onClick={() => {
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
                  aria-label={t("flashcards.ratingLabel", { rating: label, interval })}
                  aria-keyshortcuts={String(ratingIndex + 1)}
                  onClick={() => {
                    rate(rating);
                  }}
                >
                  <span class="wqf-flashcards__rating-label">{label}</span>
                  <span class="wqf-flashcards__rating-meta" aria-hidden="true">
                    <kbd>{ratingIndex + 1}</kbd> · {interval}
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
