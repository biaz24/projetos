import env from "../config/env.js";

// Escreve erros no log do servidor SEM despejar dados das pessoas (tópicos 11 e 12).
//
// O erro do MySQL traz dentro dele o SQL completo e os valores (e-mail, hash de senha...).
// O erro do Express/JWT pode trazer pedaços do que foi enviado. No seu computador (desenvolvimento)
// mostramos tudo para facilitar o conserto; publicado, só o necessário para achar o problema.

const LIMITE = 300;

function ehErroDeBanco(erro) {
  return Boolean(erro && (erro.sqlState || erro.sqlMessage || String(erro.code || "").startsWith("ER_")));
}

export function descreverErro(erro) {
  if (!erro || typeof erro !== "object") {
    return String(erro).slice(0, LIMITE);
  }

  // Banco de dados: só os códigos (o texto contém valores gravados, como e-mails).
  if (ehErroDeBanco(erro)) {
    return `banco de dados: code=${erro.code} errno=${erro.errno} sqlState=${erro.sqlState}`;
  }

  const linhas = String(erro.stack || "").split("\n");
  const frames = linhas.filter((l) => l.trim().startsWith("at ")).slice(0, 5);
  const mensagem = String(erro.message || erro.code || "erro sem mensagem").slice(0, LIMITE);

  return [`${erro.name || "Error"}: ${mensagem}`, ...frames].join("\n");
}

export function registrarErro(contexto, erro) {
  if (env.isProduction) {
    console.error(`[ERRO] ${contexto} | ${descreverErro(erro)}`);
    return;
  }

  console.error(contexto, erro);
}
