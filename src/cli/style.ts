// src/cli/style.ts -- styles cli output.
// This is handwritten code. Though, it's not exactly mine. this wasn't something i came up myselves. The idea was, tho.

// using styleText from node:util since it means we wouldn't need to add more deps.
import { styleText } from "node:util";

export interface ColorInputs {
  noColorFlag: boolean;
  env: Record<string, string | undefined>;
  isTTY: boolean | undefined;
}

//
export function shouldUseColor(inputs: ColorInputs): boolean {
  const { noColorFlag, env, isTTY } = inputs;

  if (noColorFlag) return false;

  if (env.NO_COLOR !== undefined && env.NO_COLOR !== "") return false;

  if (env.FORCE_COLOR !== undefined && env.FORCE_COLOR !== "0") return true;

  if (isTTY === true && env.TERM !== "dumb") return true;

  return false;
}

export type StyleRole = "error" | "warning" | "path" | "dim" | "success";

export type Styler = Record<StyleRole, (text: string) => string>;

const FORMATS = {
  error: "red",
  warning: "yellow",
  path: "cyan",
  info: "dim",
  success: "green",
} as const;

export const plainStyler: Styler = {
  error: (text) => text,
  warning: (text) => text,
  path: (text) => text,
  dim: (text) => text,
  success: (text) => text,
};

export function createStyler(useColor: boolean): Styler {
  if (!useColor) return plainStyler;
  return {
    error: (text) => styleText(FORMATS.error, text, { validateStream: false }),
    warning: (text) => styleText(FORMATS.warning, text, { validateStream: false }),
    path: (text) => styleText(FORMATS.path, text, { validateStream: false }),
    dim: (text) => styleText(FORMATS.info, text, { validateStream: false }),
    success: (text) => styleText(FORMATS.success, text, { validateStream: false }),
  };
}

export interface StyleStream {
  isTTY?: boolean | undefined;
}

export function stylerFor(
  stream: StyleStream,
  noColorFlag: boolean,
  env: Record<string, string | undefined> = process.env,
): Styler {
  return createStyler(shouldUseColor({ isTTY: stream.isTTY, noColorFlag, env }));
}
