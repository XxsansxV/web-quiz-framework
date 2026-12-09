import type { ComponentChildren, JSX } from "preact";
import { createContext } from "preact";
import { useContext } from "preact/hooks";
import { useQuiz, type UseQuizOptions, type UseQuizResult } from "./useQuiz";

const QuizContext = createContext<UseQuizResult | null>(null);

export interface QuizProviderProps extends UseQuizOptions {
  children: ComponentChildren;
}

/** Shares one `useQuiz` instance with any descendant components. */
export function QuizProvider({ children, ...options }: QuizProviderProps): JSX.Element {
  const value = useQuiz(options);
  return <QuizContext.Provider value={value}>{children}</QuizContext.Provider>;
}

/** Access the nearest `QuizProvider` state. */
export function useQuizContext(): UseQuizResult {
  const context = useContext(QuizContext);
  if (context === null) {
    throw new Error("useQuizContext must be used inside a QuizProvider");
  }
  return context;
}
