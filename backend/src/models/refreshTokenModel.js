import { createHash } from "node:crypto";
import connection from "../database/connection.js";

function gerarHashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

async function salvarRefreshToken(usuarioId, token, expiresAt) {
  const tokenHash = gerarHashToken(token);

  await connection.query(
    `INSERT INTO REFRESH_TOKENS (USUARIOS_ID, TOKEN_HASH, EXPIRES_AT)
     VALUES (?, ?, ?)`,
    [usuarioId, tokenHash, expiresAt],
  );

  // Faxina da conta: tokens já trocados há mais de 1 minuto e os vencidos não servem mais...
  await connection.query(
    `DELETE FROM REFRESH_TOKENS
      WHERE USUARIOS_ID = ?
        AND ((REVOKED_AT IS NOT NULL AND REVOKED_AT < NOW() - INTERVAL 1 MINUTE)
             OR EXPIRES_AT < NOW())`,
    [usuarioId],
  );

  // ...e cada conta guarda no máximo 10 dispositivos/navegadores logados ao mesmo tempo
  // (o mais antigo sai), para ninguém encher o banco criando sessões sem parar.
  await connection.query(
    `DELETE FROM REFRESH_TOKENS
      WHERE USUARIOS_ID = ?
        AND ID NOT IN (
          SELECT ID FROM (
            SELECT ID FROM REFRESH_TOKENS WHERE USUARIOS_ID = ? ORDER BY ID DESC LIMIT 10
          ) AS recentes
        )`,
    [usuarioId, usuarioId],
  );
}

async function buscarPorToken(token) {
  const tokenHash = gerarHashToken(token);

  const [linhas] = await connection.query(
    `SELECT *, TIMESTAMPDIFF(SECOND, REVOKED_AT, NOW()) AS SEGUNDOS_DESDE_TROCA
       FROM REFRESH_TOKENS WHERE TOKEN_HASH = ?`,
    [tokenHash],
  );

  return linhas[0];
}

// "Gasta" o token na renovação de forma atômica: só UMA requisição consegue (a primeira).
// Duas abas renovando ao mesmo tempo não derrubam mais a sessão uma da outra.
async function marcarComoTrocado(token) {
  const tokenHash = gerarHashToken(token);

  const [resultado] = await connection.query(
    "UPDATE REFRESH_TOKENS SET REVOKED_AT = NOW() WHERE TOKEN_HASH = ? AND REVOKED_AT IS NULL",
    [tokenHash],
  );

  return resultado.affectedRows === 1;
}

async function apagarPorToken(token) {
  const tokenHash = gerarHashToken(token);

  await connection.query("DELETE FROM REFRESH_TOKENS WHERE TOKEN_HASH = ?", [
    tokenHash,
  ]);
}

async function apagarTodosDoUsuario(usuarioId) {
  await connection.query("DELETE FROM REFRESH_TOKENS WHERE USUARIOS_ID = ?", [
    usuarioId,
  ]);
}

export default {
  salvarRefreshToken,
  buscarPorToken,
  marcarComoTrocado,
  apagarPorToken,
  apagarTodosDoUsuario,
};
