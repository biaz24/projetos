#!/usr/bin/env node
// Tópico 20 — "testa como um estranho": age como alguém SEM LOGIN (e como um site malicioso)
// contra o servidor LIGADO e confere se ele se defende. Serve para o seu computador e, depois,
// para o site publicado.
//
// Uso (com o servidor rodando):
//   npm run seguranca:estranho                                  -> http://localhost:3000
//   npm run seguranca:estranho -- https://meu-site.exemplo.com --front=https://meu-site.exemplo.com
//   npm run seguranca:estranho -- --limites                     -> também testa o bloqueio por excesso de tentativas
//
// Segurança do teste: nunca usa login nem dados reais; as rotas são chamadas com um número de
// ID que não existe (999999999) e corpo vazio. Se uma rota estiver aberta por engano, o máximo que
// acontece é um "não encontrado". Só o teste --limites deixa o SEU IP bloqueado de login por 15 min.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { listarRotas, PUBLICAS } from "./verificar-rotas.mjs";

const ID_FALSO = "999999999";
const PADRAO_VAZAMENTO = /DB_PASSWORD|JWT_(ACCESS|REFRESH)_SECRET|EMAIL_PASSWORD|BEGIN [A-Z ]*PRIVATE KEY|CREATE TABLE|SQLSTATE|mysql2?\.|require\(["']express/i;
const PADRAO_DETALHE_INTERNO = /\bat [^\n]*\.(js|mjs|ts):\d+|node_modules|ER_[A-Z_]{4,}|SQLSTATE|You have an error in your SQL|sqlMessage|Cannot read prop|is not a function/i;
const ARQUIVOS_SENSIVEIS = [
  "/.env", "/backend/.env", "/.env.example", "/.git/config", "/.git/HEAD", "/package.json",
  "/src/app.js", "/src/config/env.js", "/node_modules/express/package.json", "/codigo_banco.txt",
  "/src/database/migration_auth.sql", "/migration_auth.sql", "/refresh_tokens.sql", "/scripts/verificar-segredos.mjs",
];

function lerRotasDoProjeto() {
  const pasta = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "routes");
  return fs.readdirSync(pasta).filter((f) => f.endsWith(".js")).flatMap((f) => listarRotas(fs.readFileSync(path.join(pasta, f), "utf8")));
}

export async function executar({ base, front, limites = false, rotas = lerRotasDoProjeto(), fetchImpl = fetch }) {
  base = base.replace(/\/+$/, "");
  const resultados = [];
  const ok = (grupo, nome, passou, detalhe = "") => resultados.push({ grupo, nome, ok: passou, detalhe });

  async function chamar(caminho, { metodo = "GET", headers = {}, corpo, aceitar } = {}) {
    const h = { ...headers };
    if (aceitar) h.accept = aceitar;
    let body;
    if (corpo !== undefined) {
      body = typeof corpo === "string" ? corpo : JSON.stringify(corpo);
      h["content-type"] ??= "application/json";
    }
    const inicio = Date.now();
    const resposta = await fetchImpl(base + caminho, {
      method: metodo, headers: h, body, redirect: "manual", signal: AbortSignal.timeout(10000),
    });
    const texto = await resposta.text().catch(() => "");
    return { status: resposta.status, headers: resposta.headers, texto, ms: Date.now() - inicio };
  }

  // 0) o servidor responde?
  try {
    await chamar("/ideias");
  } catch (erro) {
    ok("Servidor", "O servidor está no ar", false, `não consegui conectar em ${base} (${erro.cause?.code || erro.message}). Ligue com "npm run dev" e tente de novo.`);
    return resultados;
  }
  ok("Servidor", "O servidor está no ar", true, base);

  // 1) cabeçalhos
  const ehHttps = base.startsWith("https://");
  const ehLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(base);
  const r401 = await chamar("/ideias");
  const h = r401.headers;
  ok("Cabeçalhos", "Não revela a tecnologia (sem X-Powered-By)", !h.get("x-powered-by"), h.get("x-powered-by") || "");
  ok("Cabeçalhos", "X-Content-Type-Options: nosniff", h.get("x-content-type-options") === "nosniff");
  ok("Cabeçalhos", "Política de conteúdo (CSP) ativa", /default-src 'self'/.test(h.get("content-security-policy") || ""));
  ok("Cabeçalhos", "Proteção contra iframe (clickjacking)", /frame-ancestors 'none'/.test(h.get("content-security-policy") || "") || /DENY|SAMEORIGIN/i.test(h.get("x-frame-options") || ""));
  ok("Cabeçalhos", "Referrer-Policy definido", Boolean(h.get("referrer-policy")));
  ok("Cabeçalhos", "Permissions-Policy desliga câmera/microfone/localização", /camera=\(\)/.test(h.get("permissions-policy") || ""));
  ok("Cabeçalhos", "Respostas da API não ficam em cache", /no-store|no-cache|private/.test(h.get("cache-control") || ""));
  if (ehHttps) ok("Cabeçalhos", "HSTS (só acessar por https)", /max-age=\d{6,}/.test(h.get("strict-transport-security") || ""));
  else if (!ehLocal) ok("Cabeçalhos", "Site publicado usa https", false, "o endereço começa com http:// — login por cookie seguro exige https");

  // 2) rotas protegidas
  const protegidas = rotas.filter((r) => r.login && !PUBLICAS.has(r.id));
  const furadas = [];
  for (const r of protegidas) {
    const metodo = r.id.split(" ")[0];
    const caminho = r.caminho.replace(/:[A-Za-z]+/g, ID_FALSO);
    const resp = await chamar(caminho, { metodo, corpo: metodo === "GET" || metodo === "DELETE" ? undefined : {} });
    if (resp.status !== 401) furadas.push(`${r.id} respondeu ${resp.status}`);
  }
  ok("Sem login", `As ${protegidas.length} rotas que exigem login recusam um estranho (401)`, furadas.length === 0, furadas.slice(0, 5).join("; "));

  // 3) arquivos enviados e arquivos do projeto
  const f1 = await chamar(`/uploads/${crypto.randomUUID()}.png`);
  ok("Arquivos", "Anexos não abrem sem login", f1.status === 401, `status ${f1.status}`);
  const trav = [];
  for (const c of ["/uploads/..%2f..%2f.env", "/uploads/%2e%2e/%2e%2e/.env", "/uploads/..%5c..%5c.env", "/uploads/%00.png"]) {
    const r = await chamar(c);
    if (r.status === 200 || PADRAO_VAZAMENTO.test(r.texto)) trav.push(`${c} → ${r.status}`);
  }
  ok("Arquivos", "Tentativas de sair da pasta uploads (../) falham", trav.length === 0, trav.join("; "));
  const vazou = [];
  for (const c of ARQUIVOS_SENSIVEIS) {
    for (const aceitar of ["*/*", "text/html"]) {
      const r = await chamar(c, { aceitar });
      if (PADRAO_VAZAMENTO.test(r.texto)) vazou.push(`${c} (${r.status}) mostra conteúdo interno`);
      else if (r.status === 200 && aceitar === "*/*" && !/<!doctype html|<html/i.test(r.texto)) vazou.push(`${c} respondeu 200`);
    }
  }
  ok("Arquivos", `${ARQUIVOS_SENSIVEIS.length} arquivos internos (.env, .git, código, .sql) não são entregues`, vazou.length === 0, vazou.slice(0, 4).join("; "));

  // 4) CORS e CSRF
  const MAU = "https://site-malicioso.example";
  const pre = (origem) => chamar("/auth/login", { metodo: "OPTIONS", headers: { origin: origem, "access-control-request-method": "POST", "access-control-request-headers": "content-type" } });
  const preMau = await pre(MAU);
  const acaoMau = preMau.headers.get("access-control-allow-origin");
  ok("CORS", "Site malicioso NÃO recebe permissão de CORS", !acaoMau, acaoMau ? `liberou: ${acaoMau}` : "");
  const preNull = await pre("null");
  ok("CORS", "Origem 'null' (arquivo local/iframe isolado) não recebe permissão", !preNull.headers.get("access-control-allow-origin"));
  const getMau = await chamar("/ideias", { headers: { origin: MAU } });
  ok("CORS", "Nunca responde 'Access-Control-Allow-Origin: *'", getMau.headers.get("access-control-allow-origin") !== "*" && preMau.headers.get("access-control-allow-origin") !== "*");
  if (front) {
    const preOk = await pre(front);
    ok("CORS", "O site oficial (frontend) tem permissão, com cookies", preOk.headers.get("access-control-allow-origin") === front && preOk.headers.get("access-control-allow-credentials") === "true", `permissão recebida: ${preOk.headers.get("access-control-allow-origin") || "nenhuma"}`);
  }
  const csrf = await chamar("/auth/login", { metodo: "POST", headers: { origin: MAU }, corpo: { email: "a@a.com", senha: "x" } });
  ok("CORS", "Login enviado por site malicioso é recusado (403)", csrf.status === 403, `status ${csrf.status}`);
  const csrf2 = await chamar(`/ideias/${ID_FALSO}`, { metodo: "DELETE", headers: { "sec-fetch-site": "cross-site" } });
  ok("CORS", "Pedido que altera dados marcado 'cross-site' pelo navegador é recusado", csrf2.status === 403 || csrf2.status === 401, `status ${csrf2.status}`);

  // 5) entradas maliciosas nas rotas públicas
  const ataques = [
    ["JSON quebrado", { corpo: "{email:" }],
    ["e-mail como objeto (injeção NoSQL/SQL)", { corpo: { email: { $ne: 1, a: 1 }, senha: "x" } }],
    ["e-mail com SQL", { corpo: { email: "' OR '1'='1' --", senha: "' OR '1'='1" } }],
    ["senha como lista", { corpo: { email: "a@a.com", senha: ["a", "b"] } }],
    ["texto com bytes nulos e tags", { corpo: { email: "a\u0000@a.com<script>alert(1)</script>", senha: "x" } }],
  ];
  const quebrou = [];
  for (const [nome, extra] of ataques) {
    const r = await chamar("/auth/login", { metodo: "POST", ...extra });
    if (r.status >= 500 || r.status === 200 || PADRAO_DETALHE_INTERNO.test(r.texto)) quebrou.push(`${nome} → ${r.status}`);
  }
  ok("Entradas maliciosas", "Login resiste a JSON quebrado, objetos, SQL e scripts (sem erro 500/200)", quebrou.length === 0, quebrou.join("; "));
  const grande = await chamar("/auth/login", { metodo: "POST", corpo: { email: "a@a.com", senha: "x".repeat(300000) } });
  ok("Entradas maliciosas", "Corpo gigante (300 KB) é recusado (413)", grande.status === 413, `status ${grande.status}`);
  const longa = await chamar("/auth/login", { metodo: "POST", corpo: { email: "a@a.com", senha: "x".repeat(5000) } });
  ok("Entradas maliciosas", "Senha enorme não trava o servidor (resposta rápida e sem 500)", longa.status < 500 && longa.ms < 3000, `status ${longa.status}, ${longa.ms} ms`);
  const busca = await chamar("/redefinir-senha/validar?token=%27%20OR%201%3D1%20--%20&token=%5B%5D&x=%27%3B%20DROP%20TABLE%20USUARIOS%3B--");
  ok("Entradas maliciosas", "Rota pública com SQL na URL não gera erro 500", busca.status < 500 && !PADRAO_DETALHE_INTERNO.test(busca.texto), `status ${busca.status}`);
  const naoExiste = await chamar("/rota-que-nao-existe-" + crypto.randomBytes(3).toString("hex"));
  ok("Entradas maliciosas", "Rota inexistente responde 404 sem detalhes internos", naoExiste.status === 404 && !PADRAO_DETALHE_INTERNO.test(naoExiste.texto), `status ${naoExiste.status}`);
  const emailRec = await chamar("/esqueci-senha", { metodo: "POST", corpo: { email: `ninguem-${crypto.randomBytes(4).toString("hex")}@teste.invalid` } });
  const emailRec2 = await chamar("/esqueci-senha", { metodo: "POST", corpo: { email: `outro-${crypto.randomBytes(4).toString("hex")}@teste.invalid` } });
  ok("Entradas maliciosas", "Recuperar senha não revela se o e-mail existe (respostas iguais)", emailRec.status === emailRec2.status && emailRec.status < 500, `status ${emailRec.status}/${emailRec2.status}`);

  // 6) limite de tentativas (opcional)
  if (limites) {
    let bloqueou = false;
    for (let i = 0; i < 14 && !bloqueou; i++) {
      const r = await chamar("/auth/login", { metodo: "POST", corpo: { email: `estranho-${crypto.randomBytes(4).toString("hex")}@teste.invalid`, senha: crypto.randomBytes(6).toString("hex") } });
      bloqueou = r.status === 429;
    }
    ok("Limites", "Muitas tentativas de login erradas são bloqueadas (429)", bloqueou, "seu IP ficou bloqueado de login por ~15 min (normal)");
  }

  return resultados;
}

function imprimir(resultados) {
  let grupo = "";
  for (const r of resultados) {
    if (r.grupo !== grupo) { grupo = r.grupo; console.log(`\n${grupo}`); }
    console.log(`  ${r.ok ? "✅" : "❌"} ${r.nome}${!r.ok && r.detalhe ? `\n       → ${r.detalhe}` : ""}`);
  }
  const falhas = resultados.filter((r) => !r.ok).length;
  console.log(falhas === 0 ? `\n✅ Passou em ${resultados.length} verificações: um estranho não conseguiu nada.` : `\n❌ ${falhas} de ${resultados.length} verificações falharam. Corrija antes de publicar.`);
  return falhas;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const base = args.find((a) => /^https?:\/\//.test(a)) || `http://localhost:${process.env.PORT || 3000}`;
  const front = (args.find((a) => a.startsWith("--front=")) || "").slice(8) || (base.includes("localhost") ? "http://localhost:5173" : base);
  console.log(`Testando ${base} como um estranho (sem login)...`);
  const resultados = await executar({ base, front, limites: args.includes("--limites") });
  process.exitCode = imprimir(resultados) ? 1 : 0;
}
