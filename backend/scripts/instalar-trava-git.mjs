// Liga a "trava" do Git neste computador: antes de cada commit, o projeto é varrido atrás de
// senhas e chaves, e o commit é bloqueado se achar alguma (tópico 18).
// Uso (uma vez em CADA computador, na pasta backend):  npm run git:trava

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url));

let raiz;
try {
  raiz = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: aqui, encoding: "utf8" }).trim();
} catch {
  console.log("Esta pasta não é um repositório Git (rode `git init` ou clone o projeto primeiro).");
  process.exit(1);
}

const hook = path.join(raiz, ".githooks", "pre-commit");
if (!fs.existsSync(hook)) {
  console.log("Não encontrei .githooks/pre-commit na raiz do projeto. Copie a pasta .githooks da atualização.");
  process.exit(1);
}

try {
  fs.chmodSync(hook, 0o755); // no Windows não faz diferença; no Linux/Mac é obrigatório
} catch {
  // ignora: em alguns sistemas de arquivos não é possível
}

execFileSync("git", ["config", "core.hooksPath", ".githooks"], { cwd: raiz });
console.log("✅ Trava ligada: a partir de agora, `git commit` confere se há senhas/chaves no projeto.");
console.log("   (Cada computador precisa rodar este comando uma vez.)");
