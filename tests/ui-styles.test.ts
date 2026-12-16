import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import test from "node:test";
import postcss from "postcss";
import ts from "typescript";

const files = ["app", "src"].flatMap((dir) =>
  readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((name) => /\.(css|tsx?)$/.test(name))
    .map((name) => join(dir, name)),
);

test("화면에서 직접 참조하는 CSS 모듈 클래스가 실제 스타일시트에 존재한다", () => {
  const modules = new Map<string, Set<string>>();
  const missing: string[] = [];
  for (const file of files.filter((name) => name.endsWith(".module.css"))) {
    const names = new Set<string>();
    postcss.parse(readFileSync(file, "utf8"), { from: file }).walkRules((rule) => {
      for (const match of rule.selector.matchAll(/\.([\w-]+)/g)) names.add(match[1]);
    });
    modules.set(file, names);
  }
  for (const file of files.filter((name) => /\.tsx?$/.test(name))) {
    const text = readFileSync(file, "utf8");
    if (!text.includes(".module.css")) continue;
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const imports = new Map<string, Set<string>>();
    for (const node of tree.statements) {
      if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier)) continue;
      const name = node.importClause?.name;
      const path = node.moduleSpecifier.text;
      if (!name || !path.endsWith(".module.css")) continue;
      const key = path.startsWith("@/") ? join("src", path.slice(2)) : join(dirname(file), path);
      const names = modules.get(normalize(key));
      assert.ok(names, `${file} → ${path}`);
      imports.set(name.text, names);
    }
    const visit = (node: ts.Node) => {
      if ((ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) &&
          ts.isIdentifier(node.expression)) {
        const names = imports.get(node.expression.text);
        const key = ts.isPropertyAccessExpression(node) ? node.name.text
          : ts.isStringLiteral(node.argumentExpression) ? node.argumentExpression.text : undefined;
        if (names && key && !names.has(key)) {
          const { line } = tree.getLineAndCharacterOfPosition(node.getStart());
          missing.push(`${file}:${line + 1} ${node.getText()}`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(tree);
  }
  assert.deepEqual(missing, []);
});
