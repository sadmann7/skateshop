import { __unstable__loadDesignSystem } from "@tailwindcss/node";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "..");
const stylesheet = path.join(root, "packages/ui/src/styles/globals.css");
const isFix = process.argv.includes("--fix");

// `rounded-lg` is `var(--radius)`, 8px here, yet Tailwind suggests it for `rounded-[4px]`.
const ignored = [/^([^:]+:)*rounded(-[a-z]+)?-\[/];

const designSystem = await __unstable__loadDesignSystem(
  readFileSync(stylesheet, "utf8"),
  { base: path.dirname(stylesheet) },
);

const canonical = new Map<string, string | null>();

function getCanonicalClass(candidate: string) {
  const cached = canonical.get(candidate);
  if (cached !== undefined) return cached;
  let result: string | null = null;
  if (
    !ignored.some((pattern) => pattern.test(candidate)) &&
    designSystem.candidatesToCss([candidate])[0]
  ) {
    const [output] = designSystem.canonicalizeCandidates([candidate], {
      rem: 16,
    });
    if (output && output !== candidate) result = output;
  }
  canonical.set(candidate, result);
  return result;
}

function isClassText(node: ts.Node) {
  return (
    ts.isStringLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node) ||
    ts.isTemplateHead(node) ||
    ts.isTemplateMiddle(node) ||
    ts.isTemplateTail(node) ||
    ts.isJsxText(node)
  );
}

const files = execFileSync("git", ["ls-files", "apps", "packages", "lint"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\n")
  .filter((file) => /\.(ts|tsx|mts)$/.test(file));

const problems: string[] = [];

for (const file of files) {
  const filePath = path.join(root, file);
  const text = readFileSync(filePath, "utf8");
  const sourceFile = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const edits: { start: number; end: number; text: string }[] = [];

  function visit(node: ts.Node) {
    if (isClassText(node) && node !== sourceFile) {
      const start = node.getStart(sourceFile);
      const raw = text.slice(start, node.end);
      for (const match of raw.matchAll(/[^\s"'`{}$]+/g)) {
        const candidate = match[0];
        const output = getCanonicalClass(candidate);
        if (!output) continue;
        const offset = start + match.index;
        const { line, character } =
          sourceFile.getLineAndCharacterOfPosition(offset);
        problems.push(
          `${file}:${line + 1}:${character + 1}  ${candidate} -> ${output}`,
        );
        edits.push({
          start: offset,
          end: offset + candidate.length,
          text: output,
        });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);

  if (isFix && edits.length > 0) {
    let next = text;
    for (const edit of edits.toSorted((a, b) => b.start - a.start)) {
      next = next.slice(0, edit.start) + edit.text + next.slice(edit.end);
    }
    writeFileSync(filePath, next);
  }
}

if (problems.length === 0) {
  console.log(`Every Tailwind class is canonical in ${files.length} files.`);
} else if (isFix) {
  console.log(problems.join("\n"));
  console.log(`Rewrote ${problems.length} classes to their canonical form.`);
} else {
  console.error(problems.join("\n"));
  console.error(
    `${problems.length} Tailwind classes have a canonical form. Run \`pnpm lint:classes --fix\`.`,
  );
  process.exitCode = 1;
}
