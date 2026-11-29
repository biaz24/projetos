import crypto from "node:crypto";
import dotenv from "dotenv";

dotenv.config();

// Produção = NODE_ENV=production. Se esquecerem dessa variável na hospedagem, o site NÃO pode
// ficar em modo de desenvolvimento (que mostra mais detalhes e libera endereços locais):
// as hospedagens conhecidas são reconhecidas pelas variáveis que elas mesmas criam.
const VARIAVEIS_DE_HOSPEDAGEM = [
  "RENDER",
  "RAILWAY_ENVIRONMENT",
  "RAILWAY_PROJECT_ID",
  "FLY_APP_NAME",
  "DYNO",
  "K_SERVICE",
  "KOYEB_APP_NAME",
  "WEBSITE_SITE_NAME",
  "VERCEL",
];
const estaNaHospedagem = VARIAVEIS_DE_HOSPEDAGEM.some((nome) => Boolean(process.env[nome]));
const isProduction =
  process.env.NODE_ENV === "production" ||
  (estaNaHospedagem && process.env.NODE_ENV !== "development");

if (isProduction && process.env.NODE_ENV !== "production") {
  console.warn(
    "[AVISO] Hospedagem detectada sem NODE_ENV=production: ligando o modo de produção mesmo assim. " +
      "Defina NODE_ENV=production nas variáveis da hospedagem.",
  );
}

// Senhas e segredos NUNCA têm valor padrão escrito no código (tópico 3):
// - DB_PASSWORD: obrigatória sempre. Sem ela o servidor explica o que fazer e não inicia.
// - JWT_*: em produção são obrigatórios. No seu computador, se faltarem, o servidor cria
//   segredos aleatórios e temporários (os logins caem a cada reinício) e avisa no terminal.
// Valores simples e seguros (host, usuário, nome do banco) podem ter padrão.
function lerVariavel(nome, padraoSeguro) {
  const valor = process.env[nome];

  if (valor !== undefined && valor.trim() !== "") {
    return valor;
  }

  // Em produção não existe padrão para nada: tudo vem da configuração da hospedagem.
  if (padraoSeguro === undefined || isProduction) {
    throw new Error(
      `A variável ${nome} não está configurada. ` +
        (isProduction
          ? "Configure-a no painel da hospedagem."
          : "Copie o arquivo .env.example para .env (pasta backend) e preencha."),
    );
  }

  return padraoSeguro;
}

function segredoTemporario(nome) {
  const valor = process.env[nome];
  if (valor !== undefined && valor.trim() !== "") return valor;

  if (isProduction) {
    throw new Error(
      `A variável ${nome} é obrigatória em produção. Configure-a no servidor de hospedagem.`,
    );
  }

  console.warn(
    `[AVISO] ${nome} não está no .env: usando um segredo aleatório temporário. ` +
      "Funciona, mas todo mundo precisa entrar de novo a cada reinício do servidor.",
  );
  return crypto.randomBytes(48).toString("hex");
}

// Senha do banco: aceita vazia no seu computador SE a variável existir no .env (DB_PASSWORD=).
function lerSenhaDoBanco() {
  const valor = process.env.DB_PASSWORD;
  if (!isProduction && valor !== undefined) return valor;
  return lerVariavel("DB_PASSWORD");
}

const dbPassword = lerSenhaDoBanco();
const dbUser = lerVariavel("DB_USER", "root");
const jwtAccessSecret = segredoTemporario("JWT_ACCESS_SECRET");
const jwtRefreshSecret = segredoTemporario("JWT_REFRESH_SECRET");
const frontendUrl = lerVariavel("FRONTEND_URL", "http://localhost:5173").replace(
  /\/+$/,
  "",
);

if (isProduction) {
  // Tópico 8: o site nunca deve acessar o banco como "root" (dono de tudo).
  // Use um usuário só com as permissões que o site precisa (veja banco/usuario-do-app.sql).
  if (["root", "admin", "administrator", "sa"].includes(dbUser.trim().toLowerCase())) {
    throw new Error(
      "DB_USER não pode ser root/admin em produção. Crie um usuário só com as permissões necessárias (veja banco/usuario-do-app.sql).",
    );
  }

  const senhasFracas = ["1234", "123456", "12345678", "root", "admin", "password", "senha"];
  if (senhasFracas.includes(dbPassword.toLowerCase())) {
    throw new Error("DB_PASSWORD é uma senha fraca demais para produção.");
  }

  // Segredos copiados do .env.example ou de teste são públicos e não servem.
  const pareceSegredoDeExemplo = /(_dev|troque|gere_|exemplo|example|changeme)/i;
  if (
    pareceSegredoDeExemplo.test(jwtAccessSecret) ||
    pareceSegredoDeExemplo.test(jwtRefreshSecret)
  ) {
    throw new Error(
      "Os segredos JWT parecem ser de exemplo. Gere valores aleatórios novos (veja o .env.example).",
    );
  }

  // Cookies com a opção "secure" só funcionam em HTTPS.
  if (!frontendUrl.startsWith("https://")) {
    throw new Error(
      "FRONTEND_URL precisa começar com https:// em produção (o login por cookie exige HTTPS).",
    );
  }
}

// Quantos "intermediários" (proxy/balanceador da hospedagem) existem entre o usuário e o servidor.
// Necessário para o limite de requisições enxergar o IP verdadeiro do usuário.
// Padrão: 1 em produção (a maioria das hospedagens), 0 no computador local.
const trustProxyBruto = Number.parseInt(process.env.TRUST_PROXY ?? "", 10);
const trustProxy = Number.isInteger(trustProxyBruto) && trustProxyBruto >= 0
  ? trustProxyBruto
  : isProduction
    ? 1
    : 0;

const env = {
  port: process.env.PORT || 3000,

  db: {
    host: lerVariavel("DB_HOST", "localhost"),
    user: dbUser,
    password: dbPassword,
    database: lerVariavel("DB_NAME", "projetos"),
    // Uma consulta nunca pode virar várias (parte da defesa contra injeção de SQL).
    multipleStatements: false,
    // Acentos e emojis sem erro (o padrão antigo do driver não guarda emojis).
    charset: "utf8mb4",
    connectTimeout: 10000,
    connectionLimit: 10,
    enableKeepAlive: true,
    // Bancos hospedados na nuvem normalmente exigem conexão criptografada.
    // Para ligar: DB_SSL=true
    ...(process.env.DB_SSL === "true" ? { ssl: { rejectUnauthorized: true } } : {}),
  },

  jwt: {
    accessSecret: jwtAccessSecret,
    refreshSecret: jwtRefreshSecret,
  },

  email: {
    user: process.env.EMAIL_USER,
    password: process.env.EMAIL_PASSWORD,
  },

  // Cria/ajusta tabelas sozinho ao iniciar (precisa de CREATE/ALTER no banco).
  // Depois que o banco estiver pronto, dá para colocar DB_MIGRACAO_AUTOMATICA=false e
  // tirar essas permissões do usuário do site.
  dbMigracaoAutomatica: process.env.DB_MIGRACAO_AUTOMATICA !== "false",

  frontendUrl,
  trustProxy,
  isProduction,
  dbUsuarioEhRoot: ["root"].includes(dbUser.trim().toLowerCase()),
};

export default env;
