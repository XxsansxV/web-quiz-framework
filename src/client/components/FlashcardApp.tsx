import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { CompiledQuiz } from "../../schema";
import { useTranslate } from "../i18n";
import { studyQueue, type SrsRating } from "../srs";
import { loadSrsCards, recordSrsReview, type StorageLike } from "../storage";
import { RichContent } from "./RichContent";
import { CorrectAnswerSummary } from "./ResultsView";

export interface FlashcardAppProps {
  quiz: CompiledQuiz;
  onExit: () => void;
  /** Injectable for tests; defaults to localStorage. */
  storage?: StorageLike | undefined;
}

const RATINGS: SrsRating[] = ["again", "hard", "good", "easy"];

/** Flip-card study mode backed by spaced-repetition scheduling. */
export function FlashcardApp({ quiz, onExit, storage }: FlashcardAppProps): JSX.Element {
  const t = useTranslate();
  const [, setCards] = useState(() => loadSrsCards(quiz.slug, storage));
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

  if (question === undefined) {
    return (
      <div class="wqf-flashcards">
        <p class="wqf-flashcards__empty">{t("flashcards.empty")}</p>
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
    );
  }

  const questionNumber = quiz.questions.indexOf(question) + 1;
  return (
    <div class="wqf-flashcards">
      <header class="wqf-flashcards__header">
        <span class="wqf-flashcards__progress">
          {t("flashcards.progress", {
            current: index + 1,
            total: effectiveQueue.length,
          })}
        </span>
        <button type="button" class="wqf-button wqf-button--secondary" onClick={onExit}>
          {t("flashcards.exit")}
        </button>
      </header>

      <article class="wqf-flashcard" aria-live="polite">
        <h2 class="wqf-flashcard__title">
          {question.title ?? t("quiz.question", { number: questionNumber })}
        </h2>
        <RichContent html={question.prompt} />

        {revealed ? (
          <section class="wqf-flashcard__answer" aria-label={t("results.correctAnswer")}>
            <h3>{t("results.correctAnswer")}</h3>
            <CorrectAnswerSummary question={question} />
            {question.explanation !== undefined && <RichContent html={question.explanation} />}
          </section>
        ) : (
          <button
            type="button"
            class="wqf-button wqf-button--primary"
            onClick={() => {
              setRevealed(true);
            }}
          >
            {t("flashcards.showAnswer")}
          </button>
        )}
      </article>

      {revealed && (
        <div class="wqf-flashcards__ratings" role="group" aria-label={t("flashcards.rate")}>
          {RATINGS.map((rating) => (
            <button
              key={rating}
              type="button"
              class={`wqf-button wqf-button--secondary wqf-flashcards__rating wqf-flashcards__rating--${rating}`}
              onClick={() => {
                rate(rating);
              }}
            >
              {t(`flashcards.rating.${rating}`)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
