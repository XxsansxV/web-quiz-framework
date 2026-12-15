import type { JSX } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import type { CompiledQuiz, FeedbackMode } from "../../schema";
import { useTranslate, type MessageKey } from "../i18n";
import {
  loadFeedbackMode,
  loadMissedQuestions,
  loadProgressSummary,
  saveFeedbackMode,
  type ProgressSummary,
} from "../storage";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { Icon } from "./Icon";
import { DialogHeader, Modal } from "./Modal";
import { contentLangAttributes } from "../content-lang";
import { SettingsMenu } from "./SettingsMenu";

export interface CatalogQuizEntry {
  slug: string;
  title: string;
  description: string;
  /** Language of the quiz's text (BCP 47), when the quiz sets one. */
  lang?: string;
  cover?: CompiledQuiz["cover"];
  category?: string;
  difficulty?: string;
  tags: string[];
  /** Values for the site's custom filters (`CatalogData.filters`), by filter key. */
  filters?: Record<string, string[]>;
  estimatedMinutes?: number;
  questionCount: number;
  /** Present when the site config enables `includeSources`. */
  source?: { format: "json" | "md"; text: string };
}

export interface CatalogData {
  title: string;
  description: string;
  logo?: string;
  /** What the progress bar counts; absent when the site config turns it off. */
  progress?: "completed" | "passed";
  /** Custom filters from `catalogFilters`, each with the values quizzes use, in display order. */
  filters?: CatalogFilterData[];
  quizzes: CatalogQuizEntry[];
}

export interface CatalogFilterData {
  key: string;
  label: string;
  values: string[];
}

export interface CatalogAppProps {
  data: CatalogData;
}

const DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;

function ProgressBadge({
  summary,
  questionCount,
}: {
  summary: ProgressSummary | undefined;
  questionCount: number;
}): JSX.Element {
  const t = useTranslate();
  if (summary === undefined) {
    return <span class="wqf-badge">{t("catalog.notStarted")}</span>;
  }
  if (summary.status === "completed" && summary.bestScore !== undefined) {
    return (
      <span
        class={`wqf-badge ${summary.bestScore.passed ? "wqf-badge--passed" : "wqf-badge--failed"}`}
      >
        {t("catalog.best", { percentage: summary.bestScore.percentage })}
      </span>
    );
  }
  return (
    <span class="wqf-badge wqf-badge--progress">
      {t("catalog.inProgress", { answered: summary.answered, total: questionCount })}
    </span>
  );
}

interface ActiveFilter {
  key: string;
  label: string;
  clear: () => void;
}

/** Multi-quiz index with search, a combined filter menu, and progress badges. */
export function CatalogApp({ data }: CatalogAppProps): JSX.Element {
  const t = useTranslate();
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [category, setCategory] = useState("all");
  const [difficulty, setDifficulty] = useState("all");
  const [tag, setTag] = useState("all");
  /** The chosen value of each custom filter, by key ("all" when unset). */
  const [custom, setCustom] = useState<Record<string, string>>({});
  const customFilters = data.filters ?? [];
  const setCustomValue = (key: string, value: string): void => {
    setCustom((current) => ({ ...current, [key]: value }));
  };
  const [sourceSlug, setSourceSlug] = useState<string | null>(null);
  const narrow = useMediaQuery("(max-width: 640px)");
  const [feedbackMode, setFeedbackMode] = useState<FeedbackMode>(
    () => loadFeedbackMode() ?? "immediate",
  );
  const [progress, setProgress] = useState<Record<string, ProgressSummary | undefined>>({});
  const [missed, setMissed] = useState<Record<string, number>>({});

  useEffect(() => {
    const next: Record<string, ProgressSummary | undefined> = {};
    const nextMissed: Record<string, number> = {};
    for (const quiz of data.quizzes) {
      next[quiz.slug] = loadProgressSummary(quiz.slug);
      nextMissed[quiz.slug] = loadMissedQuestions(quiz.slug).length;
    }
    setProgress(next);
    setMissed(nextMissed);
  }, [data.quizzes]);

  const categories = useMemo(
    () => [
      ...new Set(
        data.quizzes
          .map((quiz) => quiz.category)
          .filter((value): value is string => value !== undefined),
      ),
    ],
    [data.quizzes],
  );
  const tags = useMemo(
    () => [...new Set(data.quizzes.flatMap((quiz) => quiz.tags))].sort(),
    [data.quizzes],
  );
  const difficulties = useMemo(
    () => DIFFICULTIES.filter((value) => data.quizzes.some((quiz) => quiz.difficulty === value)),
    [data.quizzes],
  );

  const filtered = data.quizzes.filter((quiz) => {
    const query = search.trim().toLowerCase();
    if (query !== "") {
      const haystack = [
        quiz.title,
        quiz.description,
        ...quiz.tags,
        ...Object.values(quiz.filters ?? {}).flat(),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    if (category !== "all" && quiz.category !== category) {
      return false;
    }
    if (difficulty !== "all" && quiz.difficulty !== difficulty) {
      return false;
    }
    if (tag !== "all" && !quiz.tags.includes(tag)) {
      return false;
    }
    for (const filter of customFilters) {
      const chosen = custom[filter.key] ?? "all";
      if (chosen !== "all" && !(quiz.filters?.[filter.key] ?? []).includes(chosen)) {
        return false;
      }
    }
    return true;
  });

  const activeFilters: ActiveFilter[] = [
    ...(category === "all"
      ? []
      : [
          {
            key: "category",
            label: t("catalog.filter.category", { value: category }),
            clear: () => setCategory("all"),
          },
        ]),
    ...(difficulty === "all"
      ? []
      : [
          {
            key: "difficulty",
            label: t("catalog.filter.difficulty", {
              value: t(`difficulty.${difficulty}` as MessageKey),
            }),
            clear: () => setDifficulty("all"),
          },
        ]),
    ...(tag === "all"
      ? []
      : [
          {
            key: "tag",
            label: t("catalog.filter.tag", { value: tag }),
            clear: () => setTag("all"),
          },
        ]),
    ...customFilters.flatMap((filter): ActiveFilter[] => {
      const chosen = custom[filter.key] ?? "all";
      return chosen === "all"
        ? []
        : [
            {
              key: `filter-${filter.key}`,
              label: t("catalog.filter.custom", { label: filter.label, value: chosen }),
              clear: () => setCustomValue(filter.key, "all"),
            },
          ];
    }),
  ];
  const hasFilters = activeFilters.length > 0 || search !== "";
  const clearFilters = (): void => {
    setSearch("");
    setCategory("all");
    setDifficulty("all");
    setTag("all");
    setCustom({});
  };

  const filterFields = (
    <>
      {categories.length > 0 && (
        <label class="wqf-filter-field">
          <span class="wqf-eyebrow">{t("catalog.category")}</span>
          <select
            class="wqf-select"
            value={category}
            onChange={(event) => {
              setCategory(event.currentTarget.value);
            }}
          >
            <option value="all">{t("catalog.allCategories")}</option>
            {categories.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
      )}
      {difficulties.length > 0 && (
        <label class="wqf-filter-field">
          <span class="wqf-eyebrow">{t("catalog.difficulty")}</span>
          <select
            class="wqf-select"
            value={difficulty}
            onChange={(event) => {
              setDifficulty(event.currentTarget.value);
            }}
          >
            <option value="all">{t("catalog.allDifficulties")}</option>
            {difficulties.map((value) => (
              <option key={value} value={value}>
                {t(`difficulty.${value}` as MessageKey)}
              </option>
            ))}
          </select>
        </label>
      )}
      {tags.length > 0 && (
        <label class="wqf-filter-field">
          <span class="wqf-eyebrow">{t("catalog.tag")}</span>
          <select
            class="wqf-select"
            value={tag}
            onChange={(event) => {
              setTag(event.currentTarget.value);
            }}
          >
            <option value="all">{t("catalog.allTags")}</option>
            {tags.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
      )}
      {customFilters.map((filter) => (
        <label key={filter.key} class="wqf-filter-field">
          <span class="wqf-eyebrow">{filter.label}</span>
          <select
            class="wqf-select"
            value={custom[filter.key] ?? "all"}
            onChange={(event) => {
              setCustomValue(filter.key, event.currentTarget.value);
            }}
          >
            <option value="all">{t("catalog.all")}</option>
            {filter.values.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
      ))}
    </>
  );
  const hasFilterFields =
    categories.length > 0 || difficulties.length > 0 || tags.length > 0 || customFilters.length > 0;
  // Shown once the learner has started any quiz, on sites with more than one.
  const countedQuizzes = data.quizzes.filter((quiz) => {
    const best = progress[quiz.slug]?.bestScore;
    return data.progress === "passed" ? best?.passed === true : best !== undefined;
  }).length;
  const showProgress =
    data.progress !== undefined &&
    data.quizzes.length > 1 &&
    data.quizzes.some((quiz) => progress[quiz.slug] !== undefined);
  const sourceQuiz = data.quizzes.find((quiz) => quiz.slug === sourceSlug);

  return (
    <div class="wqf-root wqf-root--catalog">
      <header class="wqf-catalog-header">
        {data.logo !== undefined && <img class="wqf-catalog-header__logo" src={data.logo} alt="" />}
        <div class="wqf-catalog-header__text">
          <h1 class="wqf-catalog-header__title">{data.title}</h1>
          {data.description !== "" && (
            <p class="wqf-catalog-header__description">{data.description}</p>
          )}
          {showProgress && (
            <div class="wqf-catalog-progress">
              <div class="wqf-progress" aria-hidden="true">
                <div
                  class="wqf-progress__bar"
                  style={{ width: `${(countedQuizzes / data.quizzes.length) * 100}%` }}
                />
              </div>
              <p class="wqf-progress__label">
                {t(
                  data.progress === "passed"
                    ? "catalog.progress.passed"
                    : "catalog.progress.completed",
                  { count: countedQuizzes, total: data.quizzes.length },
                )}
              </p>
            </div>
          )}
        </div>
        <SettingsMenu
          feedbackMode={feedbackMode}
          onFeedbackModeChange={(mode) => {
            setFeedbackMode(mode);
            saveFeedbackMode(mode);
          }}
          allowFeedbackModeToggle
        />
      </header>

      <main id="wqf-main" class="wqf-catalog">
        <section class="wqf-filters" aria-label={t("catalog.filters")}>
          <label class="wqf-search">
            <span class="wqf-eyebrow">{t("catalog.search")}</span>
            <span class="wqf-search__box">
              <Icon name="search" />
              <input
                class="wqf-text-input"
                type="search"
                autoComplete="off"
                value={search}
                placeholder={t("catalog.searchPlaceholder")}
                onInput={(event) => {
                  setSearch(event.currentTarget.value);
                }}
              />
              {search !== "" && (
                <button
                  type="button"
                  class="wqf-search__clear"
                  aria-label={t("catalog.clearFilters")}
                  onClick={() => {
                    setSearch("");
                  }}
                >
                  <Icon name="close" />
                </button>
              )}
            </span>
          </label>
          {hasFilterFields &&
            (narrow ? (
              <>
                <button
                  type="button"
                  class="wqf-button wqf-button--secondary wqf-filter-toggle"
                  aria-expanded={filtersOpen}
                  aria-controls="wqf-filter-panel"
                  onClick={() => {
                    setFiltersOpen((open) => !open);
                  }}
                >
                  {t("catalog.filters")}
                  {activeFilters.length > 0 && (
                    <span class="wqf-filter-toggle__count">{activeFilters.length}</span>
                  )}
                  <Icon name="chevron-down" />
                </button>
                <div id="wqf-filter-panel" class="wqf-filter-panel" hidden={!filtersOpen}>
                  {filterFields}
                </div>
              </>
            ) : (
              filterFields
            ))}
        </section>

        <div class="wqf-catalog-status">
          <p class="wqf-catalog-count" aria-live="polite">
            {t(filtered.length === 1 ? "catalog.count.one" : "catalog.count.other", {
              count: filtered.length,
            })}
          </p>
          {activeFilters.length > 0 && (
            <div class="wqf-active-filters">
              {activeFilters.map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  class="wqf-filter-chip"
                  aria-label={t("catalog.removeFilter", { label: filter.label })}
                  onClick={filter.clear}
                >
                  {filter.label} <Icon name="close" />
                </button>
              ))}
              <button type="button" class="wqf-button wqf-button--link" onClick={clearFilters}>
                {t("catalog.clearAll")}
              </button>
            </div>
          )}
        </div>

        {filtered.length === 0 ? (
          <p class="wqf-empty">
            {t("catalog.empty")}{" "}
            {hasFilters && (
              <button type="button" class="wqf-button wqf-button--link" onClick={clearFilters}>
                {t("catalog.clearFilters")}
              </button>
            )}
          </p>
        ) : (
          <ul class="wqf-quiz-grid" aria-label={t("catalog.quizzes")}>
            {filtered.map((quiz) => {
              const summary = progress[quiz.slug];
              const status =
                summary?.status === "completed"
                  ? "completed"
                  : summary === undefined
                    ? "not-started"
                    : "in-progress";
              const callToAction =
                status === "not-started"
                  ? t("catalog.start")
                  : status === "in-progress"
                    ? t("catalog.resume")
                    : t("catalog.reviewRetry");
              return (
                <li key={quiz.slug}>
                  <article class="wqf-card wqf-quiz-card">
                    <div class="wqf-quiz-card__cover">
                      {quiz.cover === undefined ? (
                        <span class="wqf-quiz-card__cover-mark" aria-hidden="true">
                          <Icon name="sparkle" />
                        </span>
                      ) : (
                        <img
                          class="wqf-quiz-card__art"
                          src={quiz.cover.src}
                          alt={quiz.cover.alt}
                          lang={quiz.lang}
                          loading="lazy"
                          decoding="async"
                        />
                      )}
                    </div>
                    <h2 class="wqf-quiz-card__title" {...contentLangAttributes(quiz.lang)}>
                      <a class="wqf-quiz-card__link" href={`quizzes/${quiz.slug}/index.html`}>
                        {quiz.title}
                      </a>
                    </h2>
                    {quiz.description !== "" && (
                      <p class="wqf-quiz-card__description" {...contentLangAttributes(quiz.lang)}>
                        {quiz.description}
                      </p>
                    )}
                    <ul class="wqf-meta">
                      {quiz.category !== undefined && <li>{quiz.category}</li>}
                      {quiz.difficulty !== undefined && (
                        <li>{t(`difficulty.${quiz.difficulty}` as MessageKey)}</li>
                      )}
                      {customFilters.map((filter) => {
                        const values = quiz.filters?.[filter.key];
                        return values === undefined ? null : (
                          <li key={filter.key}>
                            {t("catalog.filter.custom", {
                              label: filter.label,
                              value: values.join(", "),
                            })}
                          </li>
                        );
                      })}
                      <li>
                        {t(
                          quiz.questionCount === 1
                            ? "catalog.question.one"
                            : "catalog.question.other",
                          { count: quiz.questionCount },
                        )}
                      </li>
                      {quiz.estimatedMinutes !== undefined && (
                        <li>{t("catalog.minutes", { minutes: quiz.estimatedMinutes })}</li>
                      )}
                    </ul>
                    {quiz.tags.length > 0 && (
                      <p class="wqf-quiz-card__tags">
                        {quiz.tags.map((value) => (
                          <span key={value} class="wqf-tag">
                            {value}
                          </span>
                        ))}
                      </p>
                    )}
                    <div class="wqf-quiz-card__footer">
                      <div class="wqf-quiz-card__badges">
                        <ProgressBadge summary={summary} questionCount={quiz.questionCount} />
                        {(missed[quiz.slug] ?? 0) > 0 && (
                          <span class="wqf-badge wqf-badge--partial">
                            {t("catalog.missed", { count: missed[quiz.slug] ?? 0 })}
                          </span>
                        )}
                      </div>
                      {quiz.source !== undefined && (
                        <button
                          type="button"
                          class="wqf-button wqf-button--link wqf-quiz-card__source"
                          onClick={() => {
                            setSourceSlug(quiz.slug);
                          }}
                        >
                          {t("catalog.viewSource", {
                            format: quiz.source.format === "md" ? "Markdown" : "JSON",
                          })}
                        </button>
                      )}
                      <span class="wqf-quiz-card__cta" aria-hidden="true">
                        {callToAction}
                        <Icon name="arrow-right" />
                      </span>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      {sourceQuiz?.source !== undefined && (
        <Modal
          labelledBy="wqf-source-title"
          class="wqf-source-dialog"
          onClose={() => {
            setSourceSlug(null);
          }}
        >
          <DialogHeader
            titleId="wqf-source-title"
            title={t("catalog.sourceTitle", { title: sourceQuiz.title })}
            closeLabel={t("settings.close")}
            onClose={() => {
              setSourceSlug(null);
            }}
            closeIcon={<Icon name="close" />}
          />
          <pre class="wqf-source-dialog__code" tabIndex={0}>
            <code>{sourceQuiz.source.text}</code>
          </pre>
        </Modal>
      )}
    </div>
  );
}
