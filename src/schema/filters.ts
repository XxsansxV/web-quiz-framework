import { z } from "zod";

/** A custom catalog filter's key: lowercase, used in quiz files (`filters.grade`). */
export const FILTER_KEY_PATTERN = /^[a-z][a-z0-9-]*$/;

/** Keys the catalog already uses for its built-in filters and search. */
export const RESERVED_FILTER_KEYS = ["category", "difficulty", "tag", "tags", "search"] as const;

/**
 * One filter value. YAML reads `grade: 7` as a number, so numbers are
 * accepted and kept as text ("7").
 */
export const FilterValueSchema = z
  .union([z.string().trim().min(1, "A filter value must not be empty"), z.number()])
  .transform(String);

const FilterKeySchema = z
  .string()
  .regex(
    FILTER_KEY_PATTERN,
    "A filter key must be lowercase letters, digits, and hyphens, starting with a letter (e.g. grade)",
  );

/**
 * A quiz's values for the site's custom catalog filters (`catalogFilters` in
 * `quiz.config.json`): `{ grade: "7" }` or `{ grade: ["7", "8"] }`. Always
 * stored as lists.
 */
export const QuizFiltersSchema = z
  .record(
    z.string(),
    z
      .union([FilterValueSchema, z.array(FilterValueSchema).min(1)])
      .transform((value) => (Array.isArray(value) ? [...new Set(value)] : [value])),
  )
  .superRefine((filters, ctx) => {
    // Checked here rather than on the record key, so the message names the key.
    for (const key of Object.keys(filters)) {
      if (!FILTER_KEY_PATTERN.test(key)) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `Filter key "${key}" must be lowercase letters, digits, and hyphens, starting with a letter (e.g. grade)`,
          params: { diagnosticCode: "E_INVALID_FILTER_KEY" },
        });
      }
    }
  });

/** A custom catalog filter declared in `quiz.config.json`. */
export const CatalogFilterSchema = z
  .object({
    /** The name quizzes use under `filters` (e.g. `grade`). */
    key: FilterKeySchema.refine(
      (key) => !(RESERVED_FILTER_KEYS as readonly string[]).includes(key),
      { message: `This key is used by a built-in filter (${RESERVED_FILTER_KEYS.join(", ")})` },
    ),
    /** The dropdown's label in the catalog, in the site's language (e.g. "Grade"). */
    label: z.string().trim().min(1),
    /**
     * The allowed values, in the order the dropdown lists them. Without it,
     * any value is allowed and the dropdown sorts them (numbers by value).
     */
    values: z
      .array(FilterValueSchema)
      .min(1)
      .refine((values) => new Set(values).size === values.length, {
        message: "Filter values must be unique",
      })
      .optional(),
  })
  .strict();

export const CatalogFiltersSchema = z
  .array(CatalogFilterSchema)
  .refine((filters) => new Set(filters.map((filter) => filter.key)).size === filters.length, {
    message: "Each catalog filter needs its own key",
  });

export type QuizFilters = z.infer<typeof QuizFiltersSchema>;
export type CatalogFilter = z.infer<typeof CatalogFilterSchema>;
