// Funções simples de validação. Sem bibliotecas externas.

export function ehTexto(valor) {
  return typeof valor === "string";
}

// Caracteres que não são texto de verdade (tópico 14):
// - controle (inclui o byte nulo), menos tab e quebra de linha;
// - invisíveis usados para enganar: espaço de largura zero, marca de ordem de bytes;
// - "overrides" de direção, que embaralham a ordem das letras e servem para disfarçar nomes e links;
// - pedaços soltos de emoji (surrogates sem par), que o banco não aceita.
// O ZWJ (usado nos emojis compostos) e as marcas LRM/RLM (usadas em árabe/hebraico) continuam permitidos.
const CARACTERES_PERIGOSOS =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B\u2028\u2029\u202A-\u202E\u2060\u2066-\u2069\uFEFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

// Limpa o texto vindo do usuário: tira o que é perigoso/invisível, junta letras decompostas
// (é = e + ´ vira "é") e padroniza a quebra de linha. Com linhaUnica, quebras viram espaço.
export function limparTexto(valor, { linhaUnica = false } = {}) {
  let texto = String(valor)
    .replace(CARACTERES_PERIGOSOS, "")
    .replace(/\r\n?/g, "\n")
    .normalize("NFC");

  if (linhaUnica) texto = texto.replace(/\s+/g, " ");

  return texto;
}

// Valida se é texto, limpa, tira espaços das pontas e confere o tamanho.
// Retorna o texto limpo ou null se for inválido.
export function textoComLimite(valor, { min = 1, max, linhaUnica = false }) {
  if (!ehTexto(valor)) return null;
  const limpo = limparTexto(valor, { linhaUnica }).trim();
  if (limpo.length < min || limpo.length > max) return null;
  return limpo;
}

// Só letras, números e os símbolos normais de e-mail (sem espaços, aspas nem caracteres de controle).
const REGEX_EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

// Retorna o e-mail normalizado (minúsculo, sem espaços) ou null se inválido.
export function normalizarEmail(valor) {
  if (!ehTexto(valor)) return null;
  const email = valor.trim().toLowerCase();
  if (email.length > 254 || !REGEX_EMAIL.test(email)) return null;
  return email;
}

export const MENSAGEM_SENHA =
  "A senha deve ter pelo menos 8 caracteres, uma letra maiúscula, um número e um caractere especial.";

// Mesma regra já usada na redefinição de senha.
// O limite de 72 bytes existe porque o bcrypt ignora o que passar disso.
export function senhaEhForte(senha) {
  return (
    ehTexto(senha) &&
    senha.length >= 8 &&
    Buffer.byteLength(senha, "utf8") <= 72 &&
    /[A-Z]/.test(senha) &&
    /[0-9]/.test(senha) &&
    /[^A-Za-z0-9]/.test(senha)
  );
}

// Converte o parâmetro da URL em número inteiro positivo, ou null.
// Texto só é aceito se for apenas dígitos ("1e3", "0x10", "12abc", " 5 " não valem).
export function idPositivo(valor) {
  if (typeof valor === "string" && !/^[0-9]{1,10}$/.test(valor)) return null;
  if (typeof valor !== "string" && typeof valor !== "number") return null;

  const numero = Number(valor);
  return Number.isSafeInteger(numero) && numero > 0 ? numero : null;
}

// Garante que page e limit são números seguros (evita limit=1000000 e page negativa).
export function paginacaoSegura(page, limit, { limitMaximo = 50, limitPadrao = 10 } = {}) {
  let p = Number.parseInt(page, 10);
  let l = Number.parseInt(limit, 10);

  if (!Number.isInteger(p) || p < 1) p = 1;
  if (p > 100000) p = 100000;
  if (!Number.isInteger(l) || l < 1) l = limitPadrao;
  if (l > limitMaximo) l = limitMaximo;

  return { page: p, limit: l };
}

export const CATEGORIAS_VALIDAS = [
  "Tecnologia",
  "Games",
  "Sustentabilidade",
  "Educação",
  "Utilitários",
  "Geral",
];

export const STATUS_VALIDOS = ["Disponível", "Em desenvolvimento", "Concluída"];

// Escapa texto para colocar dentro de HTML (usado nos e-mails).
export function escaparHtml(texto) {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
