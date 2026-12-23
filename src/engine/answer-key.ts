import type {
  AnswerKey,
  CompiledQuestion,
  CompiledQuiz,
  PublicQuestion,
  PublicQuiz,
  QuestionKey,
  PasswordSettings,
  PublicPasswordSettings,
} from "../schema";
import { shuffleMatchingValues, shuffleOrderingItems } from "./shuffle";

/** Drops `undefined` values so split output stays minimal JSON. */
function defined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter((entry) => entry[1] !== undefined)) as T;
}

function splitQuestion(
  question: CompiledQuestion,
  quizSlug: string,
): { question: PublicQuestion; key: QuestionKey } {
  // A fixed seed keeps builds reproducible; it only scrambles public order.
  const seed = `${quizSlug}:${question.id}:public`;
  const { explanation, ...rest } = question;
  switch (rest.type) {
    case "single-choice":
    case "terminal-output": {
      const { correctOptionId, ...visible } = rest;
      return {
        question: visible,
        key: defined({ type: rest.type, correctOptionId, explanation }),
      };
    }
    case "multi-select": {
      const { correctOptionIds, ...visible } = rest;
      return {
        question: visible,
        key: defined({ type: rest.type, correctOptionIds, explanation }),
      };
    }
    case "true-false": {
      const { correctAnswer, ...visible } = rest;
      return { question: visible, key: defined({ type: rest.type, correctAnswer, explanation }) };
    }
    case "short-answer": {
      const { acceptedAnswers, regexPattern, ...visible } = rest;
      return {
        question: visible,
        key: defined({ type: rest.type, acceptedAnswers, regexPattern, explanation }),
      };
    }
    case "long-answer": {
      const { sampleAnswer, rubric, keywords, ...visible } = rest;
      return {
        question: visible,
        key: defined({ type: rest.type, sampleAnswer, rubric, keywords, explanation }),
      };
    }
    case "ordering": {
      const { correctOrder: authored, ...visible } = rest;
      // Without `correctOrder` the authored item order is the answer, so the
      // public items are scrambled and the key always names the order.
      const correctOrder = authored ?? rest.items.map((item) => item.id);
      return {
        question: { ...visible, items: shuffleOrderingItems(rest.items, correctOrder, seed) },
        key: defined({ type: rest.type, correctOrder, explanation }),
      };
    }
    case "matching": {
      const { pairs, distractors, ...visible } = rest;
      return {
        question: {
          ...visible,
          pairs: pairs.map((pair) => ({ id: pair.id, left: pair.left })),
          choices: shuffleMatchingValues(pairs, distractors, seed),
        },
        key: defined({
          type: rest.type,
          rights: Object.fromEntries(pairs.map((pair) => [pair.id, pair.right])),
          explanation,
        }),
      };
    }
    case "cloze": {
      const { blanks, ...visible } = rest;
      return {
        question: {
          ...visible,
          blanks: blanks.map(({ acceptedAnswers: _secret, ...blank }) => blank),
        },
        key: defined({
          type: rest.type,
          acceptedAnswers: Object.fromEntries(
            blanks.map((blank) => [blank.id, blank.acceptedAnswers]),
          ),
          explanation,
        }),
      };
    }
  }
}

function splitPasswordSettings(password: PasswordSettings | undefined): {
  publicPassword: PublicPasswordSettings | undefined;
  passwordSecret: string | undefined;
} {
  if (password === undefined) {
    return {
      publicPassword: undefined,
      passwordSecret: undefined,
    };
  }
  const { secret, ...publicPassword } = password;
  return {
    publicPassword,
    passwordSecret: secret,
  };
}

/**
 * Splits a compiled quiz into what a learner may see before answering and the
 * answer key that grades it.
 */
export function splitCompiledQuiz(quiz: CompiledQuiz): { quiz: PublicQuiz; key: AnswerKey } {
  const { publicPassword, passwordSecret } = splitPasswordSettings(quiz.settings.password);
  const publicSettings = {
    ...quiz.settings,
    ...(publicPassword === undefined ? {} : { password: publicPassword }),
  };
  const questions: PublicQuestion[] = [];
  const keys: Record<string, QuestionKey> = {};
  for (const question of quiz.questions) {
    const split = splitQuestion(question, quiz.slug);
    questions.push(split.question);
    keys[question.id] = split.key;
  }
  return {
    quiz: { ...quiz, settings: publicSettings, questions },
    key: defined({ quizSlug: quiz.slug, questions: keys, passwordSecret }),
  };
}

function joinQuestion(question: PublicQuestion, key: QuestionKey | undefined): CompiledQuestion {
  if (key === undefined || key.type !== question.type) {
    throw new Error(`The answer key has no entry for question "${question.id}"`);
  }
  const explanation = key.explanation === undefined ? {} : { explanation: key.explanation };
  switch (question.type) {
    case "single-choice":
    case "terminal-output":
      if (key.type === "single-choice" || key.type === "terminal-output") {
        return { ...question, ...explanation, correctOptionId: key.correctOptionId };
      }
      break;
    case "multi-select":
      if (key.type === "multi-select") {
        return { ...question, ...explanation, correctOptionIds: key.correctOptionIds };
      }
      break;
    case "true-false":
      if (key.type === "true-false") {
        return { ...question, ...explanation, correctAnswer: key.correctAnswer };
      }
      break;
    case "short-answer":
      if (key.type === "short-answer") {
        return defined({
          ...question,
          ...explanation,
          acceptedAnswers: key.acceptedAnswers,
          regexPattern: key.regexPattern,
        });
      }
      break;
    case "long-answer":
      if (key.type === "long-answer") {
        return defined({
          ...question,
          ...explanation,
          sampleAnswer: key.sampleAnswer,
          rubric: key.rubric,
          keywords: key.keywords,
        });
      }
      break;
    case "ordering":
      if (key.type === "ordering") {
        return { ...question, ...explanation, correctOrder: key.correctOrder };
      }
      break;
    case "matching":
      if (key.type === "matching") {
        const { choices, pairs, ...rest } = question;
        const remaining = [...choices];
        const joinedPairs = pairs.map((pair) => {
          const right = key.rights[pair.id] ?? "";
          const index = remaining.indexOf(right);
          if (index !== -1) {
            remaining.splice(index, 1);
          }
          return { ...pair, right };
        });
        return { ...rest, ...explanation, pairs: joinedPairs, distractors: remaining };
      }
      break;
    case "cloze":
      if (key.type === "cloze") {
        return {
          ...question,
          ...explanation,
          blanks: question.blanks.map((blank) => ({
            ...blank,
            acceptedAnswers: key.acceptedAnswers[blank.id] ?? [],
          })),
        };
      }
      break;
  }
  throw new Error(`The answer key entry for question "${question.id}" has the wrong type`);
}

function joinPasswordSettings(
  publicPassword: PublicPasswordSettings | undefined,
  passwordSecret: string | undefined,
): PasswordSettings | undefined {
  if (publicPassword === undefined && passwordSecret === undefined) {
    return undefined;
  }
  if (publicPassword === undefined || passwordSecret === undefined) {
    throw new Error("The answer key password doesn't match the public quiz");
  }
  return {
    ...publicPassword,
    secret: passwordSecret,
  };
}

/** Rebuilds the full compiled quiz from its public part and answer key. */
export function joinCompiledQuiz(quiz: PublicQuiz, key: AnswerKey): CompiledQuiz {
  if (key.quizSlug !== quiz.slug) {
    throw new Error(`The answer key belongs to "${key.quizSlug}", not "${quiz.slug}"`);
  }
  const password = joinPasswordSettings(quiz.settings.password, key.passwordSecret);
  const { password: _publicPassword, ...settingsWithoutPassword } = quiz.settings;
  const settings = {
    ...settingsWithoutPassword,
    ...(password === undefined ? {} : { password }),
  };
  return {
    ...quiz,
    settings,
    questions: quiz.questions.map((question) => joinQuestion(question, key.questions[question.id])),
  };
}
