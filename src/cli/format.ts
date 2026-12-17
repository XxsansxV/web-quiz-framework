import type { Diagnostic } from "../parsers/diagnostics";
import type { Styler } from "./style";

export function formatDiagnosticStyled(diagnostic: Diagnostic, style: Styler): string {
  const location =
    diagnostic.file === undefined
      ? undefined
      : style.path(
          [diagnostic.file, diagnostic.line, diagnostic.column]
            .filter((part) => part !== undefined)
            .join(":"),
        );

  let severity;
  switch (diagnostic.severity) {
    case "error":
      severity = style.error(diagnostic.severity);
      break;
    case "warning":
      severity = style.warning(diagnostic.severity);
      break;
    case "info":
      severity = style.dim(diagnostic.severity);
      break;
  }

  const code = style.dim(`[${diagnostic.code}]`);
  const path = diagnostic.path === undefined ? undefined : style.path(diagnostic.path);

  const heading = [location, severity, code, path]
    .filter((part) => part !== undefined && part !== "")
    .join("  ");

  return `${heading}\n  ${diagnostic.message}`;
}

/**
 * Renders a one-line CLI error such as `wqf build: message`, with the
 * `wqf <command>:` prefix in the error style. Includes the trailing newline.
 */
export function formatCliError(command: string, message: string, style: Styler): string {
  return `${style.error(`wqf ${command}:`)} ${message}\n`;
}
