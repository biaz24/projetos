// Cabeçalhos de segurança e regras de CORS do site (tópico 19), num lugar só para ficar fácil de revisar e testar.
import helmet from "helmet";

const CDN_ICONES = "https://cdnjs.cloudflare.com"; // Font Awesome (index.html do frontend)

// Política de conteúdo (CSP): diz ao navegador DE ONDE o site pode carregar cada coisa.
// Se alguém conseguir injetar um <script> numa página, o navegador se recusa a executá-lo.
export function diretivasCSP(emProducao) {
  const diretivas = {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"], // só os scripts do próprio site (nada inline, nada de outros sites)
    styleSrc: ["'self'", "'unsafe-inline'", CDN_ICONES],
    fontSrc: ["'self'", "data:", CDN_ICONES],
    imgSrc: ["'self'", "data:", "blob:"],
    connectSrc: ["'self'"], // o site só conversa com a própria API
    objectSrc: ["'none'"], // sem plugins (Flash/Java)
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"], // ninguém consegue colocar o site dentro de um iframe (clickjacking)
    frameSrc: ["'none'"],
    manifestSrc: ["'self'"],
  };
  if (emProducao) diretivas.upgradeInsecureRequests = []; // http vira https
  return diretivas;
}

export function helmetDoSite(emProducao) {
  return helmet({
    contentSecurityPolicy: { useDefaults: false, directives: diretivasCSP(emProducao) },
    // As imagens/PDF só são pedidos pelo próprio site (mesmo endereço): outros sites não podem embutir.
    crossOriginResourcePolicy: { policy: "same-site" },
    crossOriginOpenerPolicy: { policy: "same-origin" },
    referrerPolicy: { policy: "no-referrer" },
    // HSTS: depois da 1ª visita, o navegador só acessa por https (só vale quando o site está em https).
    strictTransportSecurity: { maxAge: 31536000, includeSubDomains: true },
  });
}

// Recursos do aparelho que o site NÃO usa ficam desligados (mesmo se algum script tentar).
export const POLITICA_DE_PERMISSOES =
  "camera=(), microphone=(), geolocation=(), payment=(), usb=(), accelerometer=(), gyroscope=(), magnetometer=(), interest-cohort=()";

export function permissoesDoNavegador(req, res, next) {
  res.setHeader("Permissions-Policy", POLITICA_DE_PERMISSOES);
  next();
}

// Quem acessar por http (atrás do proxy da hospedagem) é levado para https antes de enviar
// qualquer cookie ou senha. Só age quando o proxy diz que o pedido veio por http.
export function redirecionarParaHttps(emProducao) {
  return (req, res, next) => {
    if (!emProducao) return next();
    if (req.headers["x-forwarded-proto"] !== "http") return next();
    if (req.method !== "GET" && req.method !== "HEAD") {
      return res.status(426).json({ erro: "Use https para acessar este site." });
    }
    // Usa o host da própria requisição só para montar o redirecionamento (nunca em e-mails ou links gravados).
    const host = String(req.headers.host || "").replace(/[^A-Za-z0-9.:-]/g, "");
    if (!host) return next();
    return res.redirect(308, `https://${host}${req.originalUrl}`);
  };
}

// Regras do CORS: quem pode chamar a API pelo navegador e com quais métodos/cabeçalhos.
export function opcoesCors(origensPermitidas) {
  return {
    origin(origem, callback) {
      // Sem "origem" = chamada que não veio de uma página de outro site (Postman, mesma origem...).
      if (!origem || origensPermitidas.has(origem)) return callback(null, true);
      // Origem não autorizada: responde sem liberar o CORS (o navegador bloqueia).
      return callback(null, false);
    },
    credentials: true, // cookies de login
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Accept"],
    maxAge: 600, // o navegador pode guardar a "pré-checagem" por 10 min
    optionsSuccessStatus: 204,
  };
}
