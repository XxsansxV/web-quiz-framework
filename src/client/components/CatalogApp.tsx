import type { JSX } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { loadProgressSummary, type ProgressSummary } from "../storage";
import { ColorSchemeToggle } from "./ColorSchemeToggle";

export interface CatalogQuizEntry {
  slug: string;
  title: string;
  description: string;
  category?: string;
  difficulty?: string;
  tags: string[];
  estimatedMinutes?: number;
  questionCount: number;
}

export interface CatalogData {
  title: string;
  description: string;
  quizzes: CatalogQuizEntry[];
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
  if (summary === undefined) {
    return <span class="wqf-badge">Not started</span>;
  }
  if (summary.status === "completed" && summary.bestScore !== undefined) {
    return (
      <span
        class={`wqf-badge ${summary.bestScore.passed ? "wqf-badge--passed" : "wqf-badge--failed"}`}
      >
        Best {summary.bestScore.percentage}%
      </span>
    );
  }
  return (
    <span class="wqf-badge wqf-badge--progress">
      In progress · {summary.answered}/{questionCount}
    </span>
  );
}

/** Multi-quiz index with search, category/difficulty chips, tag filter, and progress badges. */
export function CatalogApp({ data }: CatalogAppProps): JSX.Element {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [difficulty, setDifficulty] = useState("all");
  const [tag, setTag] = useState("all");
  const [progress, setProgress] = useState<Record<string, ProgressSummary | undefined>>({});

  useEffect(() => {
    const next: Record<string, ProgressSummary | undefined> = {};
    for (const quiz of data.quizzes) {
      next[quiz.slug] = loadProgressSummary(quiz.slug);
    }
    setProgress(next);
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
      const haystack = `${quiz.title} ${quiz.description} ${quiz.tags.join(" ")}`.toLowerCase();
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
    return true;
  });

  const hasFilters = search !== "" || category !== "all" || difficulty !== "all" || tag !== "all";
  const clearFilters = (): void => {
    setSearch("");
    setCategory("all");
    setDifficulty("all");
    setTag("all");
  };

  return (
    <div class="wqf-root wqf-root--catalog">
      <header class="wqf-catalog-header">
        <div>
          <h1 class="wqf-catalog-header__title">{data.title}</h1>
          {data.description !== "" && (
            <p class="wqf-catalog-header__description">{data.description}</p>
          )}
        </div>
        <ColorSchemeToggle />
      </header>

      <section class="wqf-filters" aria-label="Filter quizzes">
        <label class="wqf-search">
          <span class="wqf-filter-group__label">Search</span>
          <input
            type="search"
            value={search}
            placeholder="Search by title, description, or tag"
            onInput={(event) => {
              setSearch(event.currentTarget.value);
            }}
          />
        </label>

        {categories.length > 0 && (
          <div class="wqf-filter-group" role="group" aria-label="Filter by category">
            <span class="wqf-filter-group__label">Category</span>
            <div class="wqf-filter-chips">
              <button
                type="button"
                aria-pressed={category === "all"}
                onClick={() => {
                  setCategory("all");
                }}
              >
                All
              </button>
              {categories.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={category === value}
                  onClick={() => {
                    setCategory(value);
                  }}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
        )}

        {difficulties.length > 0 && (
          <div class="wqf-filter-group" role="group" aria-label="Filter by difficulty">
            <span class="wqf-filter-group__label">Difficulty</span>
            <div class="wqf-filter-chips">
              <button
                type="button"
                aria-pressed={difficulty === "all"}
                onClick={() => {
                  setDifficulty("all");
                }}
              >
                All
              </button>
              {difficulties.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={difficulty === value}
                  onClick={() => {
                    setDifficulty(value);
                  }}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
        )}

        {tags.length > 0 && (
          <label class="wqf-filter-select">
            <span class="wqf-filter-group__label">Tag</span>
            <select
              value={tag}
              onChange={(event) => {
                setTag(event.currentTarget.value);
              }}
            >
              <option value="all">All tags</option>
              {tags.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        )}

        {hasFilters && (
          <button type="button" class="wqf-button wqf-button--link" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </section>

      <p class="wqf-catalog-count" aria-live="polite">
        {filtered.length} {filtered.length === 1 ? "quiz" : "quizzes"}
      </p>

      {filtered.length === 0 ? (
        <p class="wqf-empty">
          No quizzes match your filters.{" "}
          <button type="button" class="wqf-button wqf-button--link" onClick={clearFilters}>
            Clear filters
          </button>
        </p>
      ) : (
        <ul class="wqf-quiz-grid" aria-label="Quizzes">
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
                ? "Start quiz"
                : status === "in-progress"
                  ? "Resume quiz"
                  : "Review / retry";
            return (
              <li key={quiz.slug}>
                <article class="wqf-quiz-card">
                  <h2 class="wqf-quiz-card__title">
                    <a href={`quizzes/${quiz.slug}/index.html`}>{quiz.title}</a>
                  </h2>
                  {quiz.description !== "" && (
                    <p class="wqf-quiz-card__description">{quiz.description}</p>
                  )}
                  <ul class="wqf-quiz-card__meta">
                    {quiz.category !== undefined && <li>{quiz.category}</li>}
                    {quiz.difficulty !== undefined && <li>{quiz.difficulty}</li>}
                    <li>
                      {quiz.questionCount} {quiz.questionCount === 1 ? "question" : "questions"}
                    </li>
                    {quiz.estimatedMinutes !== undefined && <li>~{quiz.estimatedMinutes} min</li>}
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
                    <ProgressBadge summary={summary} questionCount={quiz.questionCount} />
                    <a
                      class="wqf-button wqf-button--primary"
                      href={`quizzes/${quiz.slug}/index.html`}
                    >
                      {callToAction}
                    </a>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
