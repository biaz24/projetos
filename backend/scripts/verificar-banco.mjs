// Confere se o usuário que o site usa no MySQL está "travado" (tópico 8).
// Uso:  npm run banco:verificar
// Não altera nada: só lê as permissões (SHOW GRANTS) e avisa o que está perigoso.

import { pathToFileURL } from "node:url";

// Permissões que o site NÃO deve ter. Cada uma é um risco diferente.
const PERIGOSAS = [
  { nome: "ALL PRIVILEGES", motivo: "dá poder total (inclui apagar tabelas e criar usuários)" },
  { nome: "DROP", motivo: "permite apagar tabelas e o banco inteiro" },
  { nome: "FILE", motivo: "permite ler e gravar arquivos no servidor do MySQL" },
  { nome: "SUPER", motivo: "controle administrativo do MySQL" },
  { nome: "PROCESS", motivo: "enxerga as consultas de outros usuários" },
  { nome: "SHUTDOWN", motivo: "pode desligar o MySQL" },
  { nome: "CREATE USER", motivo: "pode criar outros usuários" },
  { nome: "GRANT OPTION", motivo: "pode repassar permissões a outras pessoas" },
  { nome: "RELOAD", motivo: "pode recarregar configurações do MySQL" },
  { nome: "TRIGGER", motivo: "pode criar gatilhos que rodam sozinhos" },
  { nome: "CREATE ROUTINE", motivo: "pode criar procedimentos no banco" },
  { nome: "EVENT", motivo: "pode agendar tarefas dentro do banco" },
  { nome: "LOCK TABLES", motivo: "pode travar tabelas e parar o site" },
];

const DE_MIGRACAO = ["CREATE", "ALTER", "INDEX", "REFERENCES"];

// grants: array de textos do SHOW GRANTS, ex.: "GRANT SELECT, INSERT ON `projetos`.* TO `app`@`localhost`"
// Devolve { problemas: [...], avisos: [...], permissoes: [...] }
export function analisarPermissoes(grants, { usuario, banco }) {
  const problemas = [];
  const avisos = [];
  const permissoes = new Set();
  let todosOsBancos = false;
  let outroBanco = false;

  if (String(usuario).trim().toLowerCase() === "root") {
    problemas.push("O site está usando o usuário root. Crie um usuário limitado (banco/usuario-do-app.sql).");
  }

  for (const linha of grants) {
    const m = /^GRANT\s+(.+?)\s+ON\s+(.+?)\s+TO\s/is.exec(String(linha));
    if (!m) continue;

    const lista = m[1].split(",").map((p) => p.trim().toUpperCase().replace(/\s+/g, " "));
    const alvo = m[2].replace(/`/g, "").replace(/\\/g, "").trim();
    const comGrantOption = /WITH GRANT OPTION\s*$/i.test(String(linha));

    const ehTodos = alvo === "*.*";
    const ehEsteBanco = alvo === `${banco}.*` || alvo === `${banco}.%`;

    if (ehTodos) {
      // "USAGE" em *.* é o normal: significa "nenhuma permissão global".
      if (!(lista.length === 1 && lista[0] === "USAGE")) todosOsBancos = true;
    } else if (!ehEsteBanco && !alvo.startsWith(`${banco}.`)) {
      outroBanco = true;
    }

    for (const p of lista) {
      if (p === "USAGE") continue;
      permissoes.add(ehTodos ? `${p} (em todos os bancos)` : p);

      const nomePerigoso = p === "ALL" ? "ALL PRIVILEGES" : p;
      const perigosa = PERIGOSAS.find((x) => x.nome === nomePerigoso);
      if (perigosa) {
        problemas.push(
          `Tem a permissão ${perigosa.nome}${ehTodos ? " em TODOS os bancos" : ""}: ${perigosa.motivo}.`,
        );
      }
    }

    if (comGrantOption) {
      problemas.push("Tem WITH GRANT OPTION: pode repassar as próprias permissões.");
    }
  }

  if (todosOsBancos) {
    problemas.push("Tem permissões em TODOS os bancos (*.*). Deve ter só no banco do site.");
  }
  if (outroBanco) {
    avisos.push("Tem permissões em outro banco além do do site. Confira se é mesmo necessário.");
  }

  const faltando = ["SELECT", "INSERT", "UPDATE", "DELETE"].filter(
    (p) => !permissoes.has(p) && !permissoes.has("ALL PRIVILEGES") && !permissoes.has("ALL"),
  );
  if (faltando.length > 0 && problemas.length === 0) {
    avisos.push(`Faltam permissões do dia a dia: ${faltando.join(", ")}. O site pode dar erro.`);
  }

  const temMigracao = DE_MIGRACAO.some((p) => permissoes.has(p));
  if (temMigracao) {
    avisos.push(
      "Tem CREATE/ALTER/INDEX/REFERENCES. Normal enquanto o banco é criado; depois use " +
        "DB_MIGRACAO_AUTOMATICA=false e retire essas permissões (veja banco/usuario-do-app.sql).",
    );
  }

  // Remove problemas repetidos (ALL PRIVILEGES pode casar mais de uma vez).
  return { problemas: [...new Set(problemas)], avisos, permissoes: [...permissoes] };
}

async function principal() {
  const { default: env } = await import("../src/config/env.js");
  const mysql = (await import("mysql2/promise")).default;

  console.log(`Conectando em ${env.db.host} como "${env.db.user}" (banco "${env.db.database}")...\n`);

  const conexao = await mysql.createConnection(env.db);
  let codigo = 0;

  try {
    const [linhas] = await conexao.query("SHOW GRANTS FOR CURRENT_USER()");
    const grants = linhas.map((l) => Object.values(l)[0]);

    const { problemas, avisos, permissoes } = analisarPermissoes(grants, {
      usuario: env.db.user,
      banco: env.db.database,
    });

    console.log("Permissões do usuário do site:");
    permissoes.forEach((p) => console.log("  -", p));
    console.log();

    try {
      const [[ssl]] = await conexao.query("SHOW SESSION STATUS LIKE 'Ssl_cipher'");
      const criptografada = Boolean(ssl?.Value);
      const local = ["localhost", "127.0.0.1", "::1"].includes(String(env.db.host));
      if (!criptografada && !local) {
        avisos.push("A conexão com o banco NÃO está criptografada e o banco não é local. Use DB_SSL=true.");
      }
      console.log(`Conexão criptografada (SSL): ${criptografada ? "sim" : "não"}${local && !criptografada ? " (banco local, sem problema)" : ""}\n`);
    } catch {
      /* alguns bancos não permitem consultar isso: ignora */
    }

    if (problemas.length === 0) {
      console.log("OK: o usuário do site NÃO tem permissões perigosas.");
    } else {
      codigo = 1;
      console.log("PROBLEMAS (corrija antes de publicar):");
      problemas.forEach((p) => console.log("  ✗", p));
    }

    if (avisos.length > 0) {
      console.log("\nAvisos:");
      avisos.forEach((a) => console.log("  !", a));
    }
  } finally {
    await conexao.end();
  }

  process.exitCode = codigo;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch((erro) => {
    console.error("Não foi possível verificar o banco:", erro.message);
    process.exitCode = 2;
  });
}
