// Procura, no código, consultas SQL montadas de um jeito que permite injeção (tópico 16).
// Uso:  npm run seguranca:sql
// Regra: o texto do SQL (1º argumento de .query) só pode ser texto fixo. Valores entram sempre
// pelos "?" (parâmetros). Se alguém escrever  `... WHERE EMAIL = '${email}'`  ou  "..." + email,
// este comando acusa. As poucas interpolações seguras (pedaços de SQL fixos do próprio código)
// ficam na lista PERMITIDAS, com o motivo.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// expressão dentro de ${...}  →  por que é segura
export const PERMITIDAS = new Map([
  ["COLUNAS_CONTATO", "constante com lista fixa de colunas"],
  ["JUNCOES", "constante com JOINs fixos"],
  ["coluna", "uma de duas colunas escritas no código (AUTOR_LIDO_ATE / INTERESSADO_LIDO_ATE), nunca vem do usuário"],
  ["whereSQL", "montado só com condições fixas + '?' (valores vão em params)"],
  ['statusPermitidos.map(() => "?").join(",")', "gera apenas '?,?,?'"],
  ["tabela", "nome de tabela passado por chamadas internas fixas (auto-migração)"],
  ["definicao", "definição de coluna passada por chamadas internas fixas (auto-migração)"],
]);

// Retorna o texto do primeiro argumento de uma chamada, a partir do "(".
export function primeiroArgumento(codigo, posAbre) {
  let i = posAbre + 1;
  let profundidade = 0;
  let inicio = i;

  while (i < codigo.length) {
    const c = codigo[i];

    if (c === '"' || c === "'") {
      i++;
      while (i < codigo.length && codigo[i] !== c) i += codigo[i] === "\\" ? 2 : 1;
    } else if (c === "`") {
      i++;
      while (i < codigo.length && codigo[i] !== "`") {
        if (codigo[i] === "\\") i += 2;
        else if (codigo[i] === "$" && codigo[i + 1] === "{") {
          let n = 1;
          i += 2;
          while (i < codigo.length && n > 0) {
            if (codigo[i] === "{") n++;
            else if (codigo[i] === "}") n--;
            i++;
          }
        } else i++;
      }
    } else if ("([{".includes(c)) profundidade++;
    else if (")]}".includes(c)) {
      if (profundidade === 0) break;
      profundidade--;
    } else if (c === "," && profundidade === 0) break;
    i++;
  }

  return codigo.slice(inicio, i);
}

// Tira o conteúdo de strings e templates, deixando só o "esqueleto" de código (para achar "+" fora de texto).
function esqueleto(arg) {
  return arg
    .replace(/`(?:\\.|\$\{(?:[^}]*)\}|[^`\\])*`/gs, "T")
    .replace(/"(?:\\.|[^"\\])*"/g, "T")
    .replace(/'(?:\\.|[^'\\])*'/g, "T");
}

export function analisarArquivo(codigo, nome) {
  const problemas = [];
  const regex = /\.(?:query|execute)\(/g;
  let m;

  while ((m = regex.exec(codigo))) {
    const arg = primeiroArgumento(codigo, m.index + m[0].length - 1).trim();
    const linha = codigo.slice(0, m.index).split("\n").length;
    const onde = `${nome}:${linha}`;

    const apenasVariavel = /^[A-Za-z_$][\w$]*$/.test(arg);
    if (apenasVariavel) {
      // query(sql, ...) com variável: a variável precisa ser uma constante de texto fixo.
      const decl = new RegExp(`const\\s+${arg}\\s*=\\s*(["'\`])`).test(codigo);
      if (!decl) problemas.push(`${onde}: SQL vem da variável "${arg}" (não é uma constante de texto fixo)`);
      continue;
    }

    for (const e of arg.matchAll(/\$\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
      const expr = e[1].trim();
      if (!PERMITIDAS.has(expr)) problemas.push(`${onde}: \${${expr}} dentro do SQL (use "?" e passe o valor em parâmetros)`);
    }

    if (esqueleto(arg).includes("+")) problemas.push(`${onde}: SQL montado com "+" (use "?" e passe o valor em parâmetros)`);
  }

  return problemas;
}

function listarJs(pasta) {
  const achados = [];
  for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
    const caminho = path.join(pasta, item.name);
    if (item.isDirectory()) achados.push(...listarJs(caminho));
    else if (item.name.endsWith(".js")) achados.push(caminho);
  }
  return achados;
}

function principal() {
  const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
  const arquivos = listarJs(raiz);
  const problemas = [];
  let consultas = 0;

  for (const arquivo of arquivos) {
    const codigo = fs.readFileSync(arquivo, "utf8");
    consultas += (codigo.match(/\.(?:query|execute)\(/g) || []).length;
    problemas.push(...analisarArquivo(codigo, path.relative(raiz, arquivo)));
  }

  console.log(`${consultas} consultas SQL em ${arquivos.length} arquivos analisadas.`);

  if (problemas.length === 0) {
    console.log("OK: nenhuma consulta monta SQL com texto vindo de fora.");
  } else {
    console.log("\nPROBLEMAS:");
    problemas.forEach((p) => console.log("  ✗", p));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
