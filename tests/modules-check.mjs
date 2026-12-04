// Confere se todos os módulos de src/js carregam juntos: sintaxe válida, caminhos de import
// que existem, nomes importados que o outro arquivo realmente exporta e nenhum ciclo novo.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, relative, resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const root = resolve(import.meta.dirname, "..");
const srcDir = resolve(root, "src/js");
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
const packages = new Set(
  Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }),
);

const listJs = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) return listJs(path);
    return entry.name.endsWith(".js") ? [path] : [];
  });

const files = listJs(srcDir);
const show = (file) => relative(root, file);
const problems = [];

// Tira comentários antes de procurar imports, para não confundir exemplos com código.
const sourceCache = new Map();
const sourceOf = (file) => {
  if (!sourceCache.has(file)) {
    const text = readFileSync(file, "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    sourceCache.set(file, text);
  }
  return sourceCache.get(file);
};

const namesIn = (list) =>
  list
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const [name, alias] = item.split(/\s+as\s+/);
      return { name: name.trim(), alias: (alias ?? name).trim() };
    });

const exportCache = new Map();
function exportsOf(file, seen = new Set()) {
  if (exportCache.has(file)) return exportCache.get(file);
  if (seen.has(file)) return new Set();
  seen.add(file);
  const text = sourceOf(file);
  const names = new Set();
  for (const m of text.matchAll(
    /export\s+(?:async\s+)?(?:const|let|var|function\s*\*?|class)\s+([\w$]+)/g,
  ))
    names.add(m[1]);
  for (const m of text.matchAll(/export\s+(?:const|let|var)\s*\{([^}]*)\}/g))
    for (const { alias } of namesIn(m[1].replace(/:\s*[\w$]+/g, "")))
      names.add(alias);
  for (const m of text.matchAll(/export\s*\{([^}]*)\}/g))
    for (const { alias } of namesIn(m[1])) names.add(alias);
  if (/export\s+default\b/.test(text)) names.add("default");
  for (const m of text.matchAll(/export\s*\*\s*from\s*['"]([^'"]+)['"]/g)) {
    const target = resolve(dirname(file), m[1]);
    if (existsSync(target))
      for (const name of exportsOf(target, seen))
        if (name !== "default") names.add(name);
  }
  exportCache.set(file, names);
  return names;
}

// Import relativo precisa apontar para um arquivo; import sem caminho precisa ser um pacote instalado.
function resolveSpecifier(file, specifier) {
  if (specifier.startsWith(".")) {
    // Sufixos do Vite como ?raw e ?url não fazem parte do nome do arquivo.
    const target = resolve(dirname(file), specifier.split("?")[0]);
    if (!existsSync(target))
      problems.push(`${show(file)}: o arquivo "${specifier}" não existe.`);
    return existsSync(target) ? target : null;
  }
  const name = specifier.startsWith("@")
    ? specifier.split("/").slice(0, 2).join("/")
    : specifier.split("/")[0];
  if (!packages.has(name))
    problems.push(
      `${show(file)}: "${specifier}" não é um caminho relativo nem um pacote do package.json.`,
    );
  return null;
}

const syntaxErrors = new Map();
const concurrency = Math.min(12, Math.max(4, availableParallelism()));
let nextIndex = 0;
await Promise.all(
  Array.from({ length: Math.min(concurrency, files.length) }, async () => {
    while (nextIndex < files.length) {
      const file = files[nextIndex++];
      try {
        await execFileAsync(process.execPath, ["--check", file], {
          encoding: "utf8",
        });
      } catch (error) {
        const stderr = typeof error?.stderr === "string" ? error.stderr : "";
        const reason =
          stderr.split("\n").find((line) => /Error/.test(line)) ??
          "erro de sintaxe";
        syntaxErrors.set(file, reason.trim());
      }
    }
  }),
);

for (const file of files) {
  if (syntaxErrors.has(file)) {
    problems.push(`${show(file)}: ${syntaxErrors.get(file)}`);
    continue;
  }

  const text = sourceOf(file);
  for (const m of text.matchAll(
    /(?:import|export)\s*([^'";]*?)\s*from\s*['"]([^'"]+)['"]/g,
  )) {
    const [, clause, specifier] = m;
    const target = resolveSpecifier(file, specifier);
    if (!target || !target.endsWith(".js")) continue;
    const available = exportsOf(target);
    const wanted = [];
    const braces = clause.match(/\{([^}]*)\}/);
    if (braces) wanted.push(...namesIn(braces[1]).map(({ name }) => name));
    if (/^import\s*[\w$]+/.test(m[0]) && !/^import\s*\*/.test(m[0]))
      wanted.push("default");
    for (const name of wanted)
      if (!available.has(name))
        problems.push(
          `${show(file)}: "${name}" não é exportado por ${show(target)}.`,
        );
  }
  for (const m of text.matchAll(/import\s*\(\s*['"]([^'"]+)['"]\s*\)/g))
    resolveSpecifier(file, m[1]);
  for (const m of text.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm))
    resolveSpecifier(file, m[1]);
}

// Ciclo entre imports estáticos pode deixar um export indefinido na hora da carga.
// Os ciclos que já existiam ficam em known-cycles.json; um import novo que feche ciclo falha.
// Para regravar a lista: node tests/modules-check.mjs --update-cycles
const posix = (file) => show(file).replaceAll("\\", "/");
const graph = new Map(
  files.map((file) => [
    file,
    [
      ...sourceOf(file).matchAll(
        /^\s*(?:import|export)\s+(?:[^'";]*?\s+from\s+)?['"](\.[^'"]+)['"]/gm,
      ),
    ]
      .map((m) => resolve(dirname(file), m[1]))
      .filter((target) => target.endsWith(".js") && existsSync(target)),
  ]),
);
const reaches = (from, to, seen = new Set()) => {
  if (from === to) return true;
  if (seen.has(from)) return false;
  seen.add(from);
  return (graph.get(from) ?? []).some((next) => reaches(next, to, seen));
};
const cycleImports = [
  ...new Set(
    files.flatMap((file) =>
      graph
        .get(file)
        .filter((target) => reaches(target, file))
        .map((target) => `${posix(file)} -> ${posix(target)}`),
    ),
  ),
].sort();
const knownFile = resolve(root, "tests/known-cycles.json");
if (process.argv.includes("--update-cycles"))
  writeFileSync(knownFile, `${JSON.stringify(cycleImports, null, 2)}\n`);
const known = new Set(JSON.parse(readFileSync(knownFile, "utf8")));
for (const edge of cycleImports)
  if (!known.has(edge)) problems.push(`import novo fecha um ciclo: ${edge}`);

assert.ok(files.length > 0, "Nenhum módulo encontrado em src/js.");
assert.deepEqual(problems, [], `Módulos com problema:\n${problems.join("\n")}`);
console.log(
  `Módulos ok: ${files.length} arquivos de src/js carregam sem erro de sintaxe, de import ou ciclo novo.`,
);
