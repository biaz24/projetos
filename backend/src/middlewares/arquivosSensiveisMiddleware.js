/**
 * Tópico 2 — ".env nunca exposto".
 * Mesmo que alguém copie arquivos errados para a pasta do site, estes endereços
 * respondem 404 (como se não existissem) e nunca entregam o conteúdo:
 *   /.env  /.git/config  /backup.sql  /chave.pem  /package.json  /qualquer/.escondido
 * Exceção: /.well-known/ (usado por certificados HTTPS).
 */
const EXTENSOES_PROIBIDAS = /\.(env|sql|sqlite|db|bak|backup|old|orig|log|pem|key|p12|pfx|crt|cer|pub|map|ini|yml|yaml|lock)$/i;
const NOMES_PROIBIDOS = new Set([
  "package.json",
  "package-lock.json",
  "composer.json",
  "dockerfile",
  "docker-compose.yml",
  "id_rsa",
  "id_ed25519",
]);

export function caminhoSensivel(caminho) {
  let decodificado;
  try {
    // %2e%65%6e%76 = ".env": decodifica antes de conferir (e de novo, contra codificação dupla)
    decodificado = decodeURIComponent(decodeURIComponent(String(caminho)));
  } catch {
    return true; // caminho malformado: trata como suspeito
  }

  const limpo = decodificado.replace(/\\/g, "/").split("?")[0];
  if (limpo.includes("\0")) return true;

  const partes = limpo.split("/").filter(Boolean);
  if (partes.includes("..")) return true;
  if (partes[0] === ".well-known") return false;

  // qualquer pasta/arquivo que comece com ponto (.env, .git, .htaccess, .DS_Store...)
  if (partes.some((parte) => parte.startsWith("."))) return true;

  const ultimo = (partes[partes.length - 1] || "").toLowerCase();
  if (NOMES_PROIBIDOS.has(ultimo)) return true;

  // Só bloqueia por extensão fora da API e dos anexos (esses têm regras próprias).
  if (EXTENSOES_PROIBIDAS.test(ultimo) && !/^\/(uploads)\//.test(limpo)) return true;

  return false;
}

export function bloquearArquivosSensiveis(req, res, next) {
  if (caminhoSensivel(req.path)) {
    return res.status(404).json({ erro: "Não encontrado" });
  }
  return next();
}
