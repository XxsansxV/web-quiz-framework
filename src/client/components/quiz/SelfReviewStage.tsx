import type { ComponentChildren, JSX } from "preact";
import { useTranslate } from "../../i18n";
import { KEY_ATTRIBUTE, PRIMARY_KEYS } from "./keyboard";

export interface SelfReviewStageProps {
  /** Every essay has a confirmed self-assessment. */
  allReviewed: boolean;
  onFinalize: () => void;
  /** The essays, rendered as question cards in review mode. */
  children: ComponentChildren;
}

/** Deferred self-assessment: confirm each essay, then Finalize score. */
export function SelfReviewStage({
  allReviewed,
  onFinalize,
  children,
}: SelfReviewStageProps): JSX.Element {
  const t = useTranslate();
  return (
    <main id="wqf-main" class="wqf-content wqf-self-review">
      <header class="wqf-stage-header">
        <h1 class="wqf-stage-header__title" tabIndex={-1} data-wqf-heading>
          {t("selfReview.title")}
        </h1>
        <p class="wqf-stage-header__description">{t("selfReview.description")}</p>
      </header>
      {children}
      <div class="wqf-finish-bar">
        {!allReviewed && (
          <p id="wqf-self-review-help" class="wqf-help">
            {t("selfReview.help")}
          </p>
        )}
        <button
          type="button"
          class="wqf-button wqf-button--primary"
          disabled={!allReviewed}
          {...{ [KEY_ATTRIBUTE]: "primary" }}
          aria-keyshortcuts={PRIMARY_KEYS}
          aria-describedby={allReviewed ? undefined : "wqf-self-review-help"}
          onClick={onFinalize}
        >
          {t("selfReview.finalize")}
        </button>
      </div>
    </main>
  );
}
