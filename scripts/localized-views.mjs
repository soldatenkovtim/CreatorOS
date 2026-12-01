// Compile the same UI sources for each supported language. Only authored copy
// is replaced: values read from the database, URLs and API commands stay intact.
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
const root = process.cwd();
const generated = "generated/i18n";
const locales = ["en", "es", "fr", "de", "pt"];
function walk(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((f) =>
      f.isDirectory() ? walk(path.join(dir, f.name)) : [path.join(dir, f.name)],
    );
}
function save(file, content) {
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === content) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}
const normalize = (text) => text.replace(/\s+/gu, " ").trim();
export function generateViews() {
  const entries = Object.assign(
    {},
    ...["studio", "viewer", "live", "demo", "business"].map((f) =>
      JSON.parse(
        fs.readFileSync(path.join(root, "lib/i18n", f + ".json"), "utf8"),
      ),
    ),
  );
  const keys = [
    "Не удалось загрузить страницу",
    "Попробуйте ещё раз.",
    "Повторить",
  ];
  const boundary = Object.fromEntries(
    ["ru", ...locales].map((lang, i) => [
      lang,
      keys.map((key) => (i === 0 ? key : entries[key][i - 1])),
    ]),
  );
  save(
    path.join(generated, "boundary.ts"),
    "export const boundaryMessages = " +
      JSON.stringify(boundary) +
      " as const;\n",
  );
  const files = [
    ...walk("components").filter(
      (f) => /\.tsx?$/.test(f) && !f.endsWith("BrowserLanguage.tsx"),
    ),
    "lib/demo.ts",
    "lib/navigation.ts",
    "lib/server/trust.ts",
  ];
  const local = new Set(
    files.map((f) => f.replace(/\.tsx?$/, "").replace(/\/index$/, "")),
  );
  const missing = new Set();
  for (const file of files) {
    const contents = fs.readFileSync(file, "utf8"),
      source = ts.createSourceFile(
        file,
        contents,
        ts.ScriptTarget.Latest,
        true,
      );
    const edits = [];
    function edit(start, end, values) {
      edits.push({ start, end, values });
    }
    function imported(spec) {
      const target = spec.startsWith("@/")
        ? spec.slice(2)
        : spec.startsWith(".")
          ? path.normalize(path.join(path.dirname(file), spec))
          : null;
      if (!target) return null;
      return locales.map(
        (lang) =>
          "@/" +
          (local.has(target.replace(/\/index$/, ""))
            ? generated + "/" + lang + "/"
            : "") +
          target,
      );
    }
    function visit(n) {
      if (
        ts.isStringLiteralLike(n) ||
        ts.isJsxText(n) ||
        ts.isTemplateHead(n) ||
        ts.isTemplateMiddle(n) ||
        ts.isTemplateTail(n)
      ) {
        if (ts.isPropertyAssignment(n.parent) && n.parent.name === n) return;
        const raw = n.text,
          key = normalize(raw),
          start = n.getStart(source),
          end = n.end;
        if (
          ts.isImportDeclaration(n.parent) ||
          ts.isExportDeclaration(n.parent)
        ) {
          const list = imported(raw);
          if (list)
            edit(
              start,
              end,
              list.map((s) => JSON.stringify(s)),
            );
          return;
        }
        if (
          key === "ru-RU" ||
          (key === "ru" &&
            /PluralRules|toLocaleLowerCase/.test(n.parent.getText(source)))
        ) {
          edit(
            start,
            end,
            locales.map((lang) =>
              JSON.stringify(lang === "pt" ? "pt-BR" : lang),
            ),
          );
          return;
        }
        const translations = Object.hasOwn(entries, key)
          ? entries[key]
          : undefined;
        if (!translations) {
          if (/[А-Яа-яЁё]/.test(key)) missing.add(file + ": " + key);
          return;
        }
        // Explicit option values are part of the submitted form, independent of display language.
        if (
          ts.isJsxAttribute(n.parent) &&
          n.parent.name.getText(source) === "value"
        )
          return;
        const lead = raw.match(/^\s*/)[0],
          trail = raw.match(/\s*$/)[0];
        if (ts.isJsxText(n)) {
          edit(
            n.pos,
            end,
            locales.map(
              (_, i) =>
                lead +
                translations[i]
                  .replaceAll("&", "&amp;")
                  .replaceAll("<", "&lt;")
                  .replaceAll("{", "&#123;") +
                trail,
            ),
          );
        } else if (
          ts.isTemplateHead(n) ||
          ts.isTemplateMiddle(n) ||
          ts.isTemplateTail(n)
        ) {
          const left = contents[start],
            right = ts.isTemplateTail(n) ? "`" : "${";
          edit(
            start,
            end,
            locales.map(
              (_, i) =>
                left +
                lead +
                translations[i]
                  .replace(/[`\\]/g, "\\$&")
                  .replaceAll("${", "\\${") +
                trail +
                right,
            ),
          );
        } else if (ts.isJsxAttribute(n.parent)) {
          edit(
            start,
            end,
            locales.map(
              (_, i) =>
                "{" + JSON.stringify(lead + translations[i] + trail) + "}",
            ),
          );
        } else
          edit(
            start,
            end,
            locales.map((_, i) =>
              JSON.stringify(lead + translations[i] + trail),
            ),
          );
      }
      ts.forEachChild(n, visit);
    }
    visit(source);
    edits.sort((a, b) => a.start - b.start);
    locales.forEach((lang, i) => {
      let last = 0,
        result = "";
      for (const e of edits) {
        result += contents.slice(last, e.start) + e.values[i];
        last = e.end;
      }
      save(path.join(generated, lang, file), result + contents.slice(last));
    });
  }
  if (missing.size)
    throw Error("Missing UI translations:\n" + [...missing].join("\n"));
}
