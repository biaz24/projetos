import rateLimit from "express-rate-limit";

const base = {
  standardHeaders: true,
  legacyHeaders: false,
};

// Login: máximo 10 tentativas ERRADAS a cada 15 minutos por IP.
// Logins que deram certo não contam (evita bloquear várias pessoas na mesma rede).
export const loginLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  message: {
    erro: "Muitas tentativas de login. Por favor, tente novamente em 15 minutos.",
  },
});

// A conta (e-mail) também tem limite, não só o IP: um robô que troca de IP a cada tentativa
// continua esbarrando aqui ao tentar adivinhar a senha de UMA conta.
function chaveDoEmail(req) {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  return email ? `email:${email.slice(0, 254)}` : "sem-email";
}

export const loginPorEmailLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 15,
  skipSuccessfulRequests: true,
  keyGenerator: chaveDoEmail,
  message: {
    erro: "Muitas tentativas de login. Por favor, tente novamente em 15 minutos.",
  },
});

// Evita encher a caixa de e-mail de alguém com pedidos de recuperação.
export const recuperacaoPorEmailLimiter = rateLimit({
  ...base,
  windowMs: 60 * 60 * 1000,
  limit: 3,
  keyGenerator: chaveDoEmail,
  message: {
    erro: "Muitas solicitações de recuperação de senha. Por favor, tente novamente mais tarde.",
  },
});

export const refreshLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 100,
  message: { erro: "Muitas requisições. Aguarde alguns minutos e tente novamente." },
});

// Banir/excluir/desbanir: pede a senha do administrador, então limita tentativas.
export const penalidadeLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: {
    erro: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
  },
});

// Cadastro: máximo 5 cadastros por hora por IP
export const cadastroLimiter = rateLimit({
  ...base,
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: {
    erro: "Muitas tentativas de cadastro. Por favor, tente novamente em 1 hora.",
  },
});

// Recuperação de senha: máximo 5 solicitações a cada 15 minutos por IP
export const recuperacaoSenhaLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: {
    erro: "Muitas solicitações de recuperação de senha. Por favor, tente novamente em 15 minutos.",
  },
});

// Limite geral para o site inteiro (protege contra robôs e inundação de requisições).
// O valor é alto de propósito: uma página do site faz várias chamadas à API.
export const geralLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 1500,
  message: {
    erro: "Muitas requisições. Aguarde alguns minutos e tente novamente.",
  },
});

// Limite só para quem ESCREVE (criar ideia, comentar, curtir, denunciar, enviar arquivo...).
// Protege contra spam. Se a turma toda usar a mesma rede na apresentação e
// estourar o limite, aumente o número abaixo.
const limiteDeEscritaPorIp = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 300,
  message: {
    erro: "Você está fazendo muitas ações em pouco tempo. Aguarde alguns minutos.",
  },
});

const METODOS_DE_LEITURA = new Set(["GET", "HEAD", "OPTIONS"]);

export function limitarEscritas(req, res, next) {
  if (METODOS_DE_LEITURA.has(req.method)) {
    return next();
  }

  return limiteDeEscritaPorIp(req, res, next);
}

// Trocar a senha pede a senha atual: limita tentativas por usuário logado (não por IP).
export const trocaSenhaLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `usuario:${req.user?.id ?? "x"}`,
  message: { erro: "Muitas tentativas de troca de senha. Tente novamente em 15 minutos." },
});

// Clicar no link do e-mail: limite por IP para ninguém ficar adivinhando links.
export const confirmarEmailLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 30,
  message: { erro: "Muitas tentativas. Aguarde alguns minutos e tente novamente." },
});

// Reenviar o e-mail de confirmação: não pode virar máquina de spam na caixa de alguém.
export const reenvioConfirmacaoLimiter = rateLimit({
  ...base,
  windowMs: 60 * 60 * 1000,
  limit: 10,
  message: { erro: "Muitos pedidos de reenvio. Tente novamente mais tarde." },
});

export const reenvioPorEmailLimiter = rateLimit({
  ...base,
  windowMs: 60 * 60 * 1000,
  limit: 3,
  keyGenerator: chaveDoEmail,
  message: { erro: "Muitos pedidos de reenvio para este e-mail. Tente novamente mais tarde." },
});


// Limite POR CONTA (e não por IP): vale para quem está logado, então um robô com vários IPs
// continua limitado e várias pessoas na mesma rede (sala de aula) não se atrapalham.
// Usar SEMPRE depois de autenticarToken.
function limitePorConta(prefixo, { janelaMin, limite, mensagem, soErros = false }) {
  return rateLimit({
    ...base,
    windowMs: janelaMin * 60 * 1000,
    limit: limite,
    skipSuccessfulRequests: soErros,
    keyGenerator: (req) => `${prefixo}:${req.user?.id ?? "anonimo"}`,
    validate: { keyGeneratorIpFallback: false },
    message: { erro: mensagem },
  });
}

// Envio de arquivos: para ninguém encher o disco do servidor.
export const uploadLimiter = limitePorConta("upload", {
  janelaMin: 60,
  limite: 30,
  mensagem: "Você enviou muitos arquivos em pouco tempo. Tente novamente mais tarde.",
});

export const criarIdeiaLimiter = limitePorConta("ideia", {
  janelaMin: 60,
  limite: 20,
  mensagem: "Você publicou muitas ideias em pouco tempo. Tente novamente mais tarde.",
});

export const comentarioLimiter = limitePorConta("comentario", {
  janelaMin: 15,
  limite: 40,
  mensagem: "Você comentou muito em pouco tempo. Aguarde alguns minutos.",
});

export const rascunhoLimiter = limitePorConta("rascunho", {
  janelaMin: 60,
  limite: 40,
  mensagem: "Você criou muitos rascunhos em pouco tempo. Tente novamente mais tarde.",
});

// Curtir e favoritar são cliques rápidos; o limite só impede robô.
export const reacaoLimiter = limitePorConta("reacao", {
  janelaMin: 10,
  limite: 120,
  mensagem: "Você está reagindo rápido demais. Aguarde alguns minutos.",
});

export const denunciaLimiter = limitePorConta("denuncia", {
  janelaMin: 60,
  limite: 15,
  mensagem: "Você enviou muitas denúncias em pouco tempo. Tente novamente mais tarde.",
});

// Pedido de contato chega como notificação para outra pessoa: limite menor, contra assédio/spam.
export const pedidoContatoLimiter = limitePorConta("pedido-contato", {
  janelaMin: 60,
  limite: 20,
  mensagem: "Você enviou muitos pedidos de contato em pouco tempo. Tente novamente mais tarde.",
});

export const mensagemLimiter = limitePorConta("mensagem", {
  janelaMin: 10,
  limite: 100,
  mensagem: "Você enviou muitas mensagens em pouco tempo. Aguarde alguns minutos.",
});

// Editar nome/e-mail: trocar o e-mail dispara e-mails, então não pode virar máquina de spam.
export const editarPerfilLimiter = limitePorConta("perfil", {
  janelaMin: 60,
  limite: 10,
  mensagem: "Você alterou o perfil muitas vezes. Tente novamente mais tarde.",
});

// Excluir a conta pede a senha: só as tentativas ERRADAS contam (quem já tem a sessão
// de outra pessoa não consegue ficar adivinhando a senha dela).
export const excluirContaLimiter = limitePorConta("excluir-conta", {
  janelaMin: 15,
  limite: 5,
  soErros: true,
  mensagem: "Muitas tentativas. Tente novamente em 15 minutos.",
});
