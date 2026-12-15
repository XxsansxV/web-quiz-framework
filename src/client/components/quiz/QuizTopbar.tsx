import type { JSX, Ref } from "preact";
import type { CompiledQuiz, FeedbackMode } from "../../../schema";
import { useTranslate } from "../../i18n";
import { Icon } from "../Icon";
import { SettingsMenu } from "../SettingsMenu";
import { formatDuration } from "./useExamTimer";
import { useContentLang } from "../../content-lang";

export interface QuizTopbarProps {
  quiz: CompiledQuiz;
  /** Answering shows the title as the page's h1, the panel toggle, and progress. */
  answering: boolean;
  /** Hide the title on the intro, whose card already shows it. */
  showTitle: boolean;
  /** Flashcards replace Exit with Back. */
  onBack?: () => void;
  feedbackMode: FeedbackMode;
  onFeedbackModeChange: (mode: FeedbackMode) => void;
  onPrint: () => void;
  onShowShortcuts: () => void;
  /** `n / N` text for the question panel toggle, plus its spoken label. */
  panelCount: string;
  panelLabel: string;
  panelOpen: boolean;
  panelToggleRef: Ref<HTMLButtonElement>;
  onTogglePanel: () => void;
  remaining: number | undefined;
  progressPercent: number;
}

/** Exit/Back, title, question-panel toggle, timer, Settings, and a progress line. */
export function QuizTopbar({
  quiz,
  answering,
  showTitle,
  onBack,
  feedbackMode,
  onFeedbackModeChange,
  onPrint,
  onShowShortcuts,
  panelCount,
  panelLabel,
  panelOpen,
  panelToggleRef,
  onTogglePanel,
  remaining,
  progressPercent,
}: QuizTopbarProps): JSX.Element {
  const t = useTranslate();
  const contentLang = useContentLang();
  return (
    <header class="wqf-topbar">
      {onBack !== undefined ? (
        <button
          type="button"
          class="wqf-icon-button wqf-icon-button--text"
          aria-label={t("common.back")}
          title={t("common.back")}
          onClick={onBack}
        >
          <Icon name="arrow-left" />
          <span class="wqf-icon-button__label">{t("common.back")}</span>
        </button>
      ) : (
        <a
          class="wqf-icon-button wqf-icon-button--text wqf-icon-button--exit"
          href="../../index.html"
          aria-label={t("common.exitQuiz")}
          title={t("common.exitQuiz")}
        >
          <Icon name="close" />
          <span class="wqf-icon-button__label">{t("common.exit")}</span>
        </a>
      )}
      {answering ? (
        <h1 class="wqf-topbar__title" title={quiz.title} {...contentLang}>
          {quiz.title}
        </h1>
      ) : (
        <p class="wqf-topbar__title" title={showTitle ? quiz.title : undefined} {...contentLang}>
          {showTitle ? quiz.title : ""}
        </p>
      )}
      {answering && (
        <>
          <button
            ref={panelToggleRef}
            type="button"
            class="wqf-icon-button wqf-icon-button--text wqf-topbar__questions"
            aria-expanded={panelOpen}
            aria-controls="wqf-question-panel"
            aria-haspopup="dialog"
            aria-describedby="wqf-topbar-questions-position"
            onClick={onTogglePanel}
          >
            <Icon name="list" />
            {/* The name includes the visible "1/9" so voice control users can say it. */}
            <span class="wqf-visually-hidden">{t("quiz.questions")} </span>
            <span>{panelCount}</span>
          </button>
          <span id="wqf-topbar-questions-position" class="wqf-visually-hidden">
            {panelLabel}
          </span>
        </>
      )}
      {answering && remaining !== undefined && (
        <span
          class={`wqf-timer${remaining <= 60 ? " wqf-timer--warning" : ""}`}
          role="timer"
          aria-label={t("quiz.timeRemaining")}
        >
          <Icon name="clock" />
          <span class="wqf-timer__label">{t("quiz.timeLeft")}</span>
          <span class="wqf-timer__value">{formatDuration(remaining)}</span>
        </span>
      )}
      <SettingsMenu
        feedbackMode={feedbackMode}
        onFeedbackModeChange={onFeedbackModeChange}
        allowFeedbackModeToggle={quiz.settings.allowFeedbackModeToggle}
        defaultColorScheme={quiz.settings.colorScheme}
        quizSlug={quiz.slug}
        onPrint={onPrint}
        onShowShortcuts={onShowShortcuts}
      />
      {answering && (
        <div class="wqf-topbar__progress" aria-hidden="true">
          <div class="wqf-topbar__progress-bar" style={{ width: `${progressPercent}%` }} />
        </div>
      )}
    </header>
  );
}
