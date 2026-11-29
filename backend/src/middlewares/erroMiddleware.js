import { registrarErro } from "../utils/registro.js";

// Último filtro de erros da API: a pessoa só recebe mensagens curtas e fixas (tópico 12).
export function tratarErros(err, req, res, next) {
  // JSON quebrado ou grande demais enviado pelo cliente: não é erro do servidor.
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ erro: "JSON inválido" });
  }

  if (err?.type === "entity.too.large") {
    return res.status(413).json({ erro: "Conteúdo muito grande" });
  }

  // Resposta já começou (ex.: envio de arquivo interrompido): o Express encerra a conexão.
  if (res.headersSent) {
    return next(err);
  }

  // Outros erros do cliente vindos das bibliotecas (pedido cortado, codificação estranha...):
  // resposta curta e fixa; o texto original da biblioteca não vai para a pessoa.
  const status = Number(err?.status ?? err?.statusCode);
  if (Number.isInteger(status) && status >= 400 && status < 500) {
    return res.status(status).json({ erro: "Requisição inválida" });
  }

  // O detalhe do erro fica só no log do servidor, nunca na resposta.
  registrarErro("Erro interno", err);
  res.status(500).json({ erro: "Erro interno do servidor" });
}
