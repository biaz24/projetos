#!/usr/bin/env node
/**
 * Tópicos 1, 2, 3 e 18 — procura segredos esquecidos no projeto ANTES de você enviar ao GitHub.
 *
 * Uso (na pasta backend):
 *   npm run seguranca:segredos              -> confere os arquivos do projeto
 *   npm run seguranca:segredos -- --historico  -> confere também TODO o histórico do Git
 *
 * Sai com erro (código 1) se achar algo, então também serve de trava antes do commit.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raizBackend = path.resolve(aqui, "..");
const raizProjeto = (() => {
  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: raizBackend, encoding: "utf8" }).trim();
  } catch {
    return path.resolve(raizBackend, "..");
  }
})();

const olharHistorico = process.argv.includes("--historico");

// Padrões de segredos conhecidos (chaves de API, tokens, chaves privadas, URLs com senha).
const PADROES = [
  ["Chave privada", /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/],
  ["Chave da AWS", /\bAKIA[0-9A-Z]{16}\b/],
  ["Chave de API do Google/Firebase", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["Token do GitHub", /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ["Chave secreta Stripe", /\b[sr]k_live_[0-9A-Za-z]{16,}\b/],
  ["Token do Slack", /\bxox[abprs]-[0-9A-Za-z-]{10,}\b/],
  ["Chave de serviço Supabase/JWT longo", /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b/],
  ["URL com usuário e senha", /\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:[^\s:@/]{3,}@[^\s/]+/i],
  ["Chave de serviço (service account)", /"private_key_id"\s*:/],
  ["Chave secreta Supabase (sb_secret_)", /\bsb_secret_[A-Za-z0-9_-]{16,}\b/],
  ["Chave da API de e-mail Brevo", /\bxkeysib-[A-Za-z0-9-]{20,}\b/],
  ["Chave da API SendGrid", /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/],
  ["Chave do Cloudinary", /\bcloudinary:\/\/[^\s:@/]+:[^\s@/]+@/],
  // Variáveis VITE_ são embutidas no site e ficam visíveis para QUALQUER pessoa no navegador.
  ["Segredo em variável VITE_ (vai para o navegador)", /\bVITE_[A-Z0-9_]*(?:SECRET|PASSWORD|PASSWD|PRIVATE|API_KEY|TOKEN)[A-Z0-9_]*\b/],
];

// Atribuição de senha/segredo com valor fixo: SENHA = "abc12345"
const ATRIBUICAO = /\b([A-Za-z_]*(?:password|passwd|senha|secret|api[_-]?key|apikey|token|private[_-]?key)[A-Za-z_]*)\s*[:=]\s*["'`]([^"'`\s]{8,})["'`]/i;

const VALOR_INOFENSIVO =
  /^(cole_aqui|defina_a|seu_|sua_|troque|gere_|exemplo|example|changeme|xxx|\*{3,}|<|\$\{|process\.env|env\.|digite|your_|placeholder|undefined|null|true|false)/i;

// Arquivos que nunca devem estar no Git
const NOMES_PROIBIDOS = /(^|\/)(\.env(\.(?!example$)[^/]*)?|id_rsa|id_ed25519|serviceAccount[^/]*\.json|[^/]*firebase-adminsdk[^/]*\.json|[^/]*\.(pem|p12|pfx|key))$/i;

const IGNORAR_CAMINHO = /(^|\/)(node_modules|dist|build|uploads|package-lock\.json|\.git)(\/|$)|\.(png|jpe?g|gif|webp|ico|pdf|zip|woff2?|ttf|svg|lock)$/i;
const IGNORAR_ARQUIVO_TESTE = /(^|\/)(testes?[^/]*|[^/]*\.test\.[jt]sx?|verificar-segredos\.mjs|\.env\.example)$/i;

const achados = [];

function registrar(onde, tipo, detalhe) {
  achados.push({ onde, tipo, detalhe });
}

function analisarTexto(onde, texto, { ehExemplo }) {
  texto.split(/\r?\n/).forEach((linha, i) => {
    if (linha.length > 2000) return;
    const lugar = `${onde}:${i + 1}`;

    for (const [nome, regex] of PADROES) {
      if (regex.test(linha)) {
        if (nome === "URL com usuário e senha" && /localhost|127\.0\.0\.1|usuario:senha|user:pass|exemplo/i.test(linha)) continue;
        registrar(lugar, nome, linha.trim().slice(0, 60) + "…");
      }
    }

    if (!ehExemplo) {
      const m = ATRIBUICAO.exec(linha);
      if (m && !VALOR_INOFENSIVO.test(m[2]) && !/^[A-Z_]+$/.test(m[2])) {
        registrar(lugar, "Senha/segredo fixo no código", `${m[1]} = "${m[2].slice(0, 3)}…"`);
      }
    }
  });
}

// ---------- 1) arquivos do projeto ----------
let arquivos;
try {
  arquivos = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    cwd: raizProjeto,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
    .split("\0")
    .filter(Boolean);
} catch {
  arquivos = [];
  (function andar(pasta) {
    for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
      const completo = path.join(pasta, item.name);
      if (IGNORAR_CAMINHO.test(completo.replace(/\\/g, "/"))) continue;
      if (item.isDirectory()) andar(completo);
      else arquivos.push(path.relative(raizProjeto, completo));
    }
  })(raizProjeto);
}

for (const rel of arquivos) {
  const norm = rel.replace(/\\/g, "/");
  if (NOMES_PROIBIDOS.test(norm)) {
    // .env só é problema se o Git estiver acompanhando (o .gitignore já cuida do resto)
    registrar(norm, "Arquivo secreto no projeto", "este arquivo não pode ir para o GitHub");
    continue;
  }
  if (IGNORAR_CAMINHO.test(norm)) continue;
  let texto;
  try {
    const completo = path.join(raizProjeto, rel);
    if (fs.statSync(completo).size > 1_500_000) continue;
    texto = fs.readFileSync(completo, "utf8");
  } catch {
    continue;
  }
  analisarTexto(norm, texto, { ehExemplo: IGNORAR_ARQUIVO_TESTE.test(norm) });
}

// ---------- 2) o .env está protegido pelo .gitignore? ----------
try {
  execFileSync("git", ["check-ignore", "-q", "backend/.env"], { cwd: raizProjeto });
} catch (e) {
  if (e.status === 1) registrar(".gitignore", "O .env NÃO está protegido", 'adicione a linha ".env" ao .gitignore');
}

// ---------- 3) os valores do seu .env aparecem em algum arquivo? ----------
const caminhoEnv = path.join(raizBackend, ".env");
if (fs.existsSync(caminhoEnv)) {
  const valores = fs
    .readFileSync(caminhoEnv, "utf8")
    .split(/\r?\n/)
    .map((l) => /^\s*([A-Z0-9_]*(?:SECRET|PASSWORD|PASS|KEY|TOKEN)[A-Z0-9_]*)\s*=\s*(.+?)\s*$/.exec(l))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")])
    .filter(([, v]) => v.length >= 6);

  const pastas = [...arquivos, ...listarDist()];
  for (const rel of pastas) {
    const norm = rel.replace(/\\/g, "/");
    if (/(^|\/)(node_modules|\.git)(\/|$)/.test(norm) || /(^|\/)\.env$/.test(norm)) continue;
    let texto;
    try {
      const completo = path.isAbsolute(rel) ? rel : path.join(raizProjeto, rel);
      if (fs.statSync(completo).size > 3_000_000) continue;
      texto = fs.readFileSync(completo, "utf8");
    } catch {
      continue;
    }
    for (const [nome, valor] of valores) {
      if (texto.includes(valor)) registrar(norm, "Valor do seu .env copiado para outro arquivo", `${nome} aparece aqui`);
    }
  }
}

// ---------- 3b) o .env do front tem segredo em variável VITE_? ----------
for (const nome of [".env", ".env.local", ".env.production"]) {
  const caminho = path.join(raizProjeto, "frontend", nome);
  if (!fs.existsSync(caminho)) continue;
  for (const linha of fs.readFileSync(caminho, "utf8").split(/\r?\n/)) {
    if (/^\s*#/.test(linha)) continue;
    if (PADROES.at(-1)[1].test(linha)) {
      registrar(`frontend/${nome}`, PADROES.at(-1)[0], linha.split("=")[0].trim());
    }
  }
}

function listarDist() {
  const dist = path.join(raizProjeto, "frontend", "dist");
  const lista = [];
  if (!fs.existsSync(dist)) return lista;
  (function andar(pasta) {
    for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
      const completo = path.join(pasta, item.name);
      if (item.isDirectory()) andar(completo);
      else lista.push(completo);
    }
  })(dist);
  return lista;
}

// ---------- 4) histórico do Git (opcional) ----------
if (olharHistorico) {
  let saida = "";
  try {
    saida = execFileSync("git", ["log", "--all", "-p", "--no-color", "--format=commit %h"], {
      cwd: raizProjeto,
      encoding: "utf8",
      maxBuffer: 512 * 1024 * 1024,
    });
  } catch {
    console.log("Não consegui ler o histórico do Git (isto é um repositório Git?).");
  }
  let commit = "?";
  let arquivoAtual = "?";
  for (const linha of saida.split("\n")) {
    if (linha.startsWith("commit ")) commit = linha.slice(7);
    else if (linha.startsWith("+++ b/")) arquivoAtual = linha.slice(6);
    else if (linha.startsWith("+") && !linha.startsWith("+++")) {
      if (IGNORAR_CAMINHO.test(arquivoAtual)) continue;
      const ehEx = /(^|\/)\.env\.example$/.test(arquivoAtual);
      const l = linha.slice(1);
      for (const [nome, regex] of PADROES) {
        if (regex.test(l)) registrar(`histórico ${commit} ${arquivoAtual}`, nome, l.trim().slice(0, 60) + "…");
      }
      const m = /^\s*([A-Z0-9_]*(?:SECRET|PASSWORD|PASS|TOKEN|KEY)[A-Z0-9_]*)\s*=\s*(\S{4,})\s*$/.exec(l);
      if (m && !VALOR_INOFENSIVO.test(m[2]) && !/^(cole_|defina_|seu_)/.test(m[2])) {
        registrar(`histórico ${commit} ${arquivoAtual}`, ehEx ? "Valor real num .env.example antigo" : "Segredo no histórico", `${m[1]} = ${m[2].slice(0, 3)}…`);
      }
    }
  }
}

// ---------- resultado ----------
const unicos = [];
const vistos = new Set();
for (const a of achados) {
  const chave = `${a.onde}|${a.tipo}|${a.detalhe}`;
  if (!vistos.has(chave)) {
    vistos.add(chave);
    unicos.push(a);
  }
}

if (unicos.length === 0) {
  console.log(`✅ Nenhum segredo encontrado${olharHistorico ? " (arquivos e histórico)" : " nos arquivos"}.`);
  process.exit(0);
}

console.log(`❌ ${unicos.length} possível(is) problema(s):\n`);
for (const a of unicos) console.log(` • ${a.tipo}\n     ${a.onde}\n     ${a.detalhe}\n`);
console.log("Corrija antes de enviar ao GitHub. Se um segredo REAL já foi publicado, troque-o (gere um novo): apagar o arquivo não basta.");
process.exit(1);
