/**
 * Records everything the README's "API Stability" section promises to keep
 * stable, in one readable file: tests/api/public-surface.txt.
 *
 * A change to the public surface fails this test until the snapshot is
 * updated on purpose (`npx vitest run tests/api -u`). The diff then shows
 * what changed, so the change can be reviewed and listed in CHANGELOG.md:
 * removing or renaming anything here is a breaking change from 1.0.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { EN_MESSAGES } from "../../src/client/i18n";
import { generateConfigJsonSchema } from "../../src/schema/export-json-schema";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const ENTRY_POINTS = {
  "web-quiz-framework (and ./client)": "src/client/index.ts",
  "web-quiz-framework/engine": "src/engine/public.ts",
  "web-quiz-framework/schema": "src/schema/public.ts",
} as const;

const FORMAT =
  ts.TypeFormatFlags.NoTruncation |
  ts.TypeFormatFlags.UseFullyQualifiedType |
  ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope;

function createProgram(files: readonly string[]): ts.Program {
  const config = ts.readConfigFile(join(ROOT, "tsconfig.json"), (path) => ts.sys.readFile(path));
  const options = ts.parseJsonConfigFileContent(config.config, ts.sys, ROOT).options;
  return ts.createProgram(
    files.map((file) => join(ROOT, file)),
    options,
  );
}

/** One line per value export (with its type), and the shape of each type export. */
function describeExports(program: ts.Program, file: string): string[] {
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(join(ROOT, file));
  const moduleSymbol = source === undefined ? undefined : checker.getSymbolAtLocation(source);
  if (moduleSymbol === undefined) {
    throw new Error(`Cannot read the exports of ${file}`);
  }
  const lines: string[] = [];
  const exports = [...checker.getExportsOfModule(moduleSymbol)].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  for (const exported of exports) {
    const symbol =
      exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    const declaration = symbol.declarations?.[0];
    if (exported.name in SUMMARIZED) {
      lines.push(SUMMARIZED[exported.name]!);
      continue;
    }
    if (symbol.flags & ts.SymbolFlags.Value && declaration !== undefined) {
      const written = writtenSignature(declaration);
      const type = checker.getTypeOfSymbolAtLocation(symbol, declaration);
      lines.push(
        `value ${exported.name}: ${written ?? clean(checker.typeToString(type, undefined, FORMAT))}`,
      );
      continue;
    }
    const type = checker.getDeclaredTypeOfSymbol(symbol);
    const properties = type.isUnion() || type.isIntersection() ? [] : type.getProperties();
    if (properties.length === 0) {
      lines.push(`type ${exported.name} = ${clean(checker.typeToString(type, undefined, FORMAT))}`);
      continue;
    }
    lines.push(`type ${exported.name} {`);
    for (const property of properties) {
      const optional = property.flags & ts.SymbolFlags.Optional ? "?" : "";
      const propertyType =
        declaration === undefined
          ? "unknown"
          : clean(
              checker.typeToString(
                checker.getTypeOfSymbolAtLocation(property, declaration),
                undefined,
                FORMAT,
              ),
            );
      lines.push(`  ${property.name}${optional}: ${propertyType}`);
    }
    lines.push("}");
  }
  return lines;
}

/** Exports whose full type is long and already listed in another section. */
const SUMMARIZED: Record<string, string> = {
  EN_MESSAGES: 'value EN_MESSAGES: { readonly [key in MessageKey]: string } (see "Message keys")',
  MessageKey: 'type MessageKey = one of the keys under "Message keys"',
};

/**
 * A function's signature as written in the source (`(quiz: ScoredQuiz) =>
 * SessionState`), which keeps type names instead of expanding them.
 * Destructured parameters print as `props`. Undefined for non-functions.
 */
function writtenSignature(declaration: ts.Declaration): string | undefined {
  let fn: ts.SignatureDeclaration | undefined;
  if (ts.isFunctionDeclaration(declaration)) {
    fn = declaration;
  } else if (
    ts.isVariableDeclaration(declaration) &&
    declaration.initializer !== undefined &&
    (ts.isArrowFunction(declaration.initializer) ||
      ts.isFunctionExpression(declaration.initializer))
  ) {
    fn = declaration.initializer;
  }
  if (fn === undefined || fn.parameters.some((parameter) => parameter.type === undefined)) {
    return undefined;
  }
  const source = declaration.getSourceFile();
  const typeParameters =
    fn.typeParameters === undefined
      ? ""
      : `<${fn.typeParameters.map((parameter) => parameter.getText(source)).join(", ")}>`;
  const parameters = fn.parameters.map((parameter) => {
    const name = ts.isIdentifier(parameter.name) ? parameter.name.text : "props";
    const optional = parameter.questionToken !== undefined || parameter.initializer !== undefined;
    const rest = parameter.dotDotDotToken === undefined ? "" : "...";
    return `${rest}${name}${optional ? "?" : ""}: ${parameter.type!.getText(source)}`;
  });
  const returns = fn.type?.getText(source) ?? "(inferred)";
  return `${typeParameters}(${parameters.join(", ")}) => ${returns}`.replace(/\s+/g, " ");
}

/** Drops absolute import paths that TypeScript prints for types from other files. */
function clean(text: string): string {
  return text.replace(/import\("[^"]*"\)\./g, "");
}

/** Every `parseArgs` option of every CLI command, read from the CLI source. */
function describeCli(program: ts.Program): string[] {
  const source = program.getSourceFile(join(ROOT, "src/cli/index.ts"));
  if (source === undefined) {
    throw new Error("Cannot read src/cli/index.ts");
  }
  const lines: string[] = [];
  const commands = [...source.text.matchAll(/^\s+case "([a-z]+)":/gm)].map((match) => match[1]);
  lines.push(`commands: ${commands.join(", ")}`);
  const visit = (node: ts.Node, command: string | undefined): void => {
    if (ts.isFunctionDeclaration(node) && node.name !== undefined) {
      command = node.name.text;
    }
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "parseArgs"
    ) {
      const argument = node.arguments[0];
      const options =
        argument !== undefined && ts.isObjectLiteralExpression(argument)
          ? argument.properties.find(
              (property): property is ts.PropertyAssignment =>
                ts.isPropertyAssignment(property) && property.name.getText(source) === "options",
            )
          : undefined;
      if (options !== undefined && ts.isObjectLiteralExpression(options.initializer)) {
        const flags = options.initializer.properties.map((property) => {
          const name = property.name?.getText(source).replace(/"/g, "") ?? "?";
          const body = ts.isPropertyAssignment(property)
            ? property.initializer.getText(source)
            : "";
          const short = /short: "(\w)"/.exec(body)?.[1];
          const type = /type: "(\w+)"/.exec(body)?.[1] ?? "?";
          return `--${name}${short === undefined ? "" : ` (-${short})`} ${type}`;
        });
        lines.push(`${command ?? "?"}: ${flags.join(", ")}`);
      }
    }
    ts.forEachChild(node, (child) => visit(child, command));
  };
  visit(source, undefined);
  return lines;
}

function listCss(): { tokens: string[]; layers: string } {
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(path);
      } else if (entry.name.endsWith(".css")) {
        files.push(path);
      }
    }
  };
  walk(join(ROOT, "src/client/styles"));
  const css = files.map((file) => readFileSync(file, "utf8")).join("\n");
  const tokens = new Set([...css.matchAll(/(--wqf-[a-z0-9-]+)\s*:/g)].map((match) => match[1]!));
  const layers = /@layer (wqf-[a-z-]+(?:, wqf-[a-z-]+)+);/.exec(css)?.[1] ?? "?";
  return { tokens: [...tokens].sort(), layers };
}

function listGeneratedSite(program: ts.Program): string[] {
  const read = (file: string): string => program.getSourceFile(join(ROOT, file))?.text ?? "";
  const events = read("src/client/events.ts");
  const storage = read("src/client/storage.ts");
  const templates = read("src/generator/templates.ts");
  const eventNames = [...events.matchAll(/type: "([a-z-]+)";/g)].map((match) => `wqf:${match[1]}`);
  const storageKeys = [...storage.matchAll(/storageKey\((["`])([^"`]*)\1\)/g)]
    .map((match) => match[2]!.replace(/\$\{\w+\}/g, "<slug>"))
    .filter((key) => key !== "");
  const dataBlocks = [...templates.matchAll(/id="(wqf-[a-z-]+-data|wqf-quiz-key)"/g)].map(
    (match) => match[1]!,
  );
  return [
    `events: ${[...new Set(eventNames)].join(", ")}`,
    `storage keys (prefix "wqf:" or "wqf@<namespace>:"): ${[...new Set(storageKeys)].sort().join(", ")}`,
    `data blocks: ${[...new Set(dataBlocks)].sort().join(", ")}`,
  ];
}

describe("public API surface", () => {
  it("matches tests/api/public-surface.txt", async () => {
    const program = createProgram([...Object.values(ENTRY_POINTS), "src/cli/index.ts"]);
    const sections: string[] = [
      "# Public API surface",
      "# Generated by tests/api/public-surface.test.ts. Update with: npx vitest run tests/api -u",
    ];
    for (const [name, file] of Object.entries(ENTRY_POINTS)) {
      sections.push("", `## Exports: ${name}`, ...describeExports(program, file));
    }
    sections.push("", "## CLI", ...describeCli(program));

    const config = JSON.parse(generateConfigJsonSchema()) as { properties: object };
    sections.push("", "## Site config fields", Object.keys(config.properties).join(", "));

    sections.push("", "## Message keys", ...Object.keys(EN_MESSAGES).sort());

    const css = listCss();
    sections.push("", "## CSS", `layers: ${css.layers}`, ...css.tokens);

    sections.push("", "## Generated site", ...listGeneratedSite(program));

    await expect(`${sections.join("\n")}\n`).toMatchFileSnapshot("./public-surface.txt");
  }, 60_000);
});
