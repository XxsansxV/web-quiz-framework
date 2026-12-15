import { createContext } from "preact";
import { useContext } from "preact/hooks";
import { languageDirection } from "../schema/constants";

/** `lang` and `dir` attributes for an element that holds quiz text. */
export interface ContentLangAttributes {
  lang?: string;
  dir?: "ltr" | "rtl";
}

/**
 * Attributes for text written in a quiz's `lang`, or none when the quiz sets
 * none (its text then follows the page, which uses the site's `locale`).
 */
export function contentLangAttributes(lang: string | undefined): ContentLangAttributes {
  return lang === undefined ? {} : { lang, dir: languageDirection(lang) };
}

/** The current quiz's `lang`, provided by the quiz, flashcard, and shared-result apps. */
export const ContentLangContext = createContext<string | undefined>(undefined);

/**
 * Attributes for an element that holds the current quiz's text: its title,
 * prompts, options, explanations, and the learner's typed answers. Interface
 * text (buttons, labels) stays in the site's language and direction.
 */
export function useContentLang(): ContentLangAttributes {
  return contentLangAttributes(useContext(ContentLangContext));
}
