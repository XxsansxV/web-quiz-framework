import type { CompiledQuiz } from "../schema";
import { verifyQuizPassword } from "../engine";

/**
 * Where passwords are verified.
 *
 * @experimental Implementing your own verifier is not yet covered by semver:
 * before the protected mode ships (docs/PLAN.md, Phase 10). Using the default
 * local verifier is stable.
 */
export interface PasswordVerifier {
  verify(candidate: string): Promise<boolean>;
  readonly local: boolean;
}

export function createLocalPasswordVerifier(quiz: CompiledQuiz): PasswordVerifier {
  const secret = quiz.settings.password?.secret;
  return {
    local: true,
    verify: (candidate) =>
      Promise.resolve(secret === undefined || verifyQuizPassword(candidate, secret)),
  };
}
