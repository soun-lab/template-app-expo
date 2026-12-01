#!/usr/bin/env node
// Prepara um repositório criado a partir do template de app Expo: troca os marcadores
// (nome do repositório, pasta do app, nome exibido, bundle id), renomeia a pasta do app
// e apaga o que só serve ao template (este script, o package.json da raiz e o template.yml).
//
// Uso, na raiz do repositório novo:
//   npm run init                       (pergunta cada valor)
//   npm run init -- --yes --repo meu-produto --dir meu-app --name "Meu App" \
//     --bundle com.sounprojects.meuapp --owner conta-expo --codeowner @usuario
import {
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP_DIR = "template-app";

// Ordem importa: o mais longo antes do que está contido nele.
const MARKERS = {
  repo: "template-app-expo",
  bundle: "com.sounprojects.templateapp",
  dir: APP_DIR,
  scheme: "templateapp",
  name: "Template App",
};

const TEMPLATE_ONLY = [
  "scripts/init.mjs",
  "package.json",
  ".github/workflows/template.yml",
];
const SKIP_DIRS = new Set([".git", "node_modules", ".expo", "dist"]);
const BINARY = /\.(png|jpe?g|gif|webp|ico|ttf|otf|woff2?|mp3|mp4|zip)$/i;

const RULES = {
  repo: [/^[A-Za-z0-9._-]+$/, "letras, números, ponto, hífen ou sublinhado"],
  dir: [
    /^[a-z0-9][a-z0-9-]*$/,
    "minúsculas, números e hífen (vira também o slug do Expo)",
  ],
  name: [/^\S.{0,49}$/, "até 50 caracteres"],
  bundle: [
    /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,}$/,
    "formato com.empresa.app, só minúsculas",
  ],
  owner: [/^$|^[a-z0-9_-]+$/i, "nome da conta do Expo, ou vazio"],
  codeowner: [
    /^$|^@[A-Za-z0-9-]+(\/[A-Za-z0-9_.-]+)?$/,
    "@usuario ou @org/time, ou vazio",
  ],
};

function parseArgs(argv) {
  const args = { yes: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--yes" || arg === "-y") args.yes = true;
    else if (arg.startsWith("--")) args[arg.slice(2)] = argv[++i] ?? "";
  }
  return args;
}

function fail(message) {
  console.error(`\n✖ ${message}`);
  process.exit(1);
}

function check(key, value) {
  const [regex, hint] = RULES[key];
  if (!regex.test(value))
    fail(`Valor inválido para ${key}: "${value}" (${hint}).`);
  return value;
}

const titleCase = (slug) =>
  slug.replace(
    /(^|-)([a-z0-9])/g,
    (_m, sep, c) => (sep ? " " : "") + c.toUpperCase(),
  );

async function askAll(args) {
  // Iterador de linhas: guarda as respostas que chegam antes da pergunta (stdin por pipe).
  const rl = args.yes ? null : createInterface({ input: process.stdin });
  const lines = rl?.[Symbol.asyncIterator]();
  const ask = async (key, label, fallback) => {
    if (args[key] !== undefined) return check(key, args[key].trim());
    if (!rl) return check(key, fallback);
    const [regex, hint] = RULES[key];
    for (;;) {
      process.stdout.write(`${label}${fallback ? ` [${fallback}]` : ""}: `);
      const { value, done } = await lines.next();
      if (done) fail("Entrada terminou antes de todas as respostas.");
      const answer = value.trim() || fallback;
      if (regex.test(answer)) return answer;
      console.log(`  Valor inválido (${hint}). Tente de novo.`);
    }
  };

  const repo = await ask("repo", "Nome do repositório", path.basename(ROOT));
  const dir = await ask(
    "dir",
    "Pasta do app (também slug do Expo)",
    repo
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, ""),
  );
  const name = await ask("name", "Nome exibido do app", titleCase(dir));
  const bundle = await ask(
    "bundle",
    "Bundle id (Android e iOS)",
    `com.sounprojects.${dir.replace(/-/g, "")}`,
  );
  const owner = await ask(
    "owner",
    "Conta do Expo (owner no EAS; vazio = definir depois no eas init)",
    "",
  );
  const codeowner = await ask(
    "codeowner",
    "Dono do código no GitHub (@usuario ou @org/time; vazio = depois)",
    "",
  );
  rl?.close();
  return {
    repo,
    dir,
    name,
    bundle,
    scheme: dir.replace(/-/g, ""),
    owner,
    codeowner,
  };
}

function* textFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name))
        yield* textFiles(path.join(dir, entry.name));
    } else if (entry.isFile() && !BINARY.test(entry.name)) {
      yield path.join(dir, entry.name);
    }
  }
}

function replaceMarkers(values) {
  const changed = [];
  for (const file of textFiles(ROOT)) {
    const rel = path.relative(ROOT, file).replace(/\\/g, "/");
    if (TEMPLATE_ONLY.includes(rel)) continue;
    const before = readFileSync(file, "utf8");
    if (before.includes("\u0000")) continue;
    let after = before;
    for (const [key, marker] of Object.entries(MARKERS))
      after = after.split(marker).join(values[key]);
    if (rel === "README.md") {
      after = after.replace(
        /<!-- template:inicio -->[\s\S]*?<!-- template:fim -->\n*/g,
        "",
      );
    }
    if (after !== before) {
      writeFileSync(file, after);
      changed.push(rel);
    }
  }
  return changed;
}

function setExpoOwner(appDir, owner) {
  if (!owner) return;
  const file = path.join(ROOT, appDir, "app.json");
  const json = JSON.parse(readFileSync(file, "utf8"));
  json.expo.owner = owner;
  writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
}

function setCodeowner(codeowner) {
  if (!codeowner) return;
  const file = path.join(ROOT, ".github", "CODEOWNERS");
  const text = readFileSync(file, "utf8").replace(
    /^# \* @.*$/m,
    `* ${codeowner}`,
  );
  writeFileSync(file, text);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(path.join(ROOT, APP_DIR, "package.json"))) {
    fail(`Não achei ${APP_DIR}/package.json. O init já rodou?`);
  }

  console.log(
    "Init do template de app Expo. Enter aceita o valor entre colchetes.\n",
  );
  const values = await askAll(args);
  if (values.dir !== APP_DIR && existsSync(path.join(ROOT, values.dir))) {
    fail(`A pasta ${values.dir} já existe.`);
  }

  const changed = replaceMarkers(values);
  if (values.dir !== APP_DIR)
    renameSync(path.join(ROOT, APP_DIR), path.join(ROOT, values.dir));
  setExpoOwner(values.dir, values.owner);
  setCodeowner(values.codeowner);

  for (const rel of TEMPLATE_ONLY)
    rmSync(path.join(ROOT, rel), { force: true });
  const scripts = path.join(ROOT, "scripts");
  if (
    existsSync(scripts) &&
    statSync(scripts).isDirectory() &&
    readdirSync(scripts).length === 0
  ) {
    rmSync(scripts, { recursive: true });
  }

  console.log(
    `\n✔ ${changed.length} arquivos atualizados; pasta do app: ${values.dir}/`,
  );
  console.log("\nPróximos passos (detalhes no README):");
  console.log(`  1. cd ${values.dir} && npm install && npm test`);
  console.log(
    "  2. Commit, push e as branches develop e homolog (homolog como padrão).",
  );
  console.log(
    `  3. cd ${values.dir} && npx eas-cli@latest init  (liga ao projeto no EAS)`,
  );
  console.log(
    "  4. Secrets: scripts/cadastrar-secrets.sh do soun-lab/.github.",
  );
}

await main();
