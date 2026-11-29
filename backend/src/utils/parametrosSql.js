// Proteção central contra um tipo de injeção de SQL específico do mysql2:
// com pool.query("... WHERE EMAIL = ?", [valor]), se "valor" for um OBJETO vindo do JSON da
// requisição (ex.: {"email": {"a": 1}}), o mysql2 o transforma em pedaços de SQL (`a` = 1),
// mudando o sentido da consulta. Nenhuma consulta do site precisa receber objeto ou lista
// como parâmetro, então aqui qualquer um deles é recusado antes de chegar ao banco.

export function parametrosSaoSimples(parametros) {
  if (parametros === undefined || parametros === null) return true;
  if (!Array.isArray(parametros)) return false;

  return parametros.every((valor) => {
    if (valor === null || valor === undefined) return true;
    if (valor instanceof Date) return true;
    if (Buffer.isBuffer(valor)) return true;
    return typeof valor !== "object" && typeof valor !== "function" && typeof valor !== "symbol";
  });
}

function embrulhar(alvo) {
  if (!alvo || typeof alvo.query !== "function") return alvo;
  const original = alvo.query.bind(alvo);

  alvo.query = (sql, parametros, ...resto) => {
    // query(sql) sem parâmetros é permitido; query({sql, values}) (objeto de opções) não é usado no site.
    if (typeof sql !== "string" || !parametrosSaoSimples(parametros)) {
      const erro = new Error("Parâmetro de consulta inválido");
      erro.code = "PARAMETRO_SQL_INVALIDO";
      return Promise.reject(erro);
    }
    return original(sql, parametros, ...resto);
  };

  return alvo;
}

// Aplica a regra no pool e em toda conexão tirada dele (transações usam getConnection).
export function protegerPool(pool) {
  embrulhar(pool);

  const getConnectionOriginal = pool.getConnection.bind(pool);
  pool.getConnection = async (...args) => embrulhar(await getConnectionOriginal(...args));

  return pool;
}
