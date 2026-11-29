// Confere, lendo os arquivos de rotas, se cada rota está protegida como deveria (tópicos 5 e 10).
// Uso:  npm run seguranca:rotas
//  - toda rota exige login (autenticarToken), exceto as da lista PUBLICAS abaixo;
//  - toda rota cujo caminho tem "/admin" (ou é da lista SO_ADMIN) exige verificarAdmin.
// Se alguém criar uma rota nova e esquecer a proteção, este comando acusa.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Rotas que PRECISAM ser abertas (login, cadastro, recuperação de senha...).
export const PUBLICAS = new Set([
  "POST /usuarios",
  "POST /auth/login",
  "POST /auth/refresh",
  "POST /auth/logout",
  "POST /auth/confirmar-email",
  "POST /auth/reenviar-confirmacao",
  "POST /esqueci-senha",
  "GET /redefinir-senha/validar",
  "POST /redefinir-senha",
]);

// Rotas que NÃO são POST mas também precisam de limite próprio (pedem senha ou disparam e-mail).
export const PRECISA_LIMITE = new Set([
  "PUT /usuarios/me/senha",
  "PUT /usuarios/:id",
  "DELETE /usuarios/:id",
]);

// POST que não precisam de limite próprio (o limite geral de escritas já vale), com o motivo.
export const POST_SEM_LIMITE_PROPRIO = new Set([
  "POST /auth/logout", // só encerra a sessão de quem chama
]);

// Rotas de administrador que não têm "/admin" no caminho.
export const SO_ADMIN = new Set([
  "GET /usuarios",
  "GET /denuncias",
  "GET /denuncias/:id",
  "GET /ideias/:ideiaId/denuncias",
  "PATCH /denuncias/:id/status",
  "PUT /denuncias/:id/rascunho",
  "GET /denuncias/:id/rascunho",
  "PATCH /denuncias/:id/concluir",
]);

export function listarRotas(codigo) {
  const rotas = [];
  const regex = /router\.(get|post|put|patch|delete)\(\s*["'`]([^"'`]+)["'`]([\s\S]*?)\);/g;
  let m;
  while ((m = regex.exec(codigo))) {
    const [, metodo, caminho, resto] = m;
    rotas.push({
      id: `${metodo.toUpperCase()} ${caminho}`,
      caminho,
      login: /\bautenticarToken\b/.test(resto),
      admin: /\bverificarAdmin\b/.test(resto),
      limite: /Limiter\b/.test(resto),
    });
  }
  return rotas;
}

export function analisarRotas(rotas) {
  const problemas = [];
  for (const r of rotas) {
    if (!r.login && !PUBLICAS.has(r.id)) problemas.push(`${r.id}: está aberta (sem login) e não está na lista de rotas públicas.`);
    if (r.login && PUBLICAS.has(r.id)) problemas.push(`${r.id}: está na lista de públicas mas exige login (atualize a lista).`);
    const deveSerAdmin = /(^|\/)admin(\/|$)/.test(r.caminho) || SO_ADMIN.has(r.id);
    if (deveSerAdmin && !r.admin) problemas.push(`${r.id}: é rota de administrador mas NÃO usa verificarAdmin.`);
    if (deveSerAdmin && !r.login) problemas.push(`${r.id}: é rota de administrador mas NÃO exige login.`);
    const precisaLimite = (r.id.startsWith("POST ") && !POST_SEM_LIMITE_PROPRIO.has(r.id)) || PRECISA_LIMITE.has(r.id);
    if (precisaLimite && !r.limite) problemas.push(`${r.id}: não tem limite de tentativas (use um "...Limiter" de middlewares/rateLimiter.js).`);
  }
  return problemas;
}

function principal() {
  const pasta = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "routes");
  const todas = [];
  for (const arquivo of fs.readdirSync(pasta).filter((f) => f.endsWith(".js"))) {
    todas.push(...listarRotas(fs.readFileSync(path.join(pasta, arquivo), "utf8")));
  }

  const problemas = analisarRotas(todas);
  const admins = todas.filter((r) => r.admin).length;
  const publicas = todas.filter((r) => !r.login).length;
  console.log(`${todas.length} rotas: ${publicas} públicas, ${admins} só de administrador, ${todas.length - publicas} exigem login.`);

  if (problemas.length === 0) {
    console.log("OK: todas as rotas estão protegidas como deveriam.");
  } else {
    console.log("\nPROBLEMAS:");
    problemas.forEach((p) => console.log("  ✗", p));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
