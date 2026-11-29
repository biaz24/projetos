#!/usr/bin/env node
/**
 * Testa o envio de e-mail e mostra quanto tempo levou.
 *   npm run email:testar -- seu.email@gmail.com
 */
import emailService, { verificarEmail } from "../src/services/emailService.js";

const destino = process.argv[2];
if (!destino) {
  console.log("Uso: npm run email:testar -- seu.email@gmail.com");
  process.exit(1);
}

await verificarEmail();
const inicio = Date.now();
try {
  const r = await emailService.enviarEmail({
    destinatario: destino,
    assunto: "Teste do Ideia Futura",
    texto: "Se você recebeu isto, o envio de e-mails está funcionando.",
  });
  if (r?.simulado || r?.fallbackDev) {
    console.log("⚠️  Não foi enviado de verdade (modo simulado ou falha). Veja as mensagens acima.");
  } else {
    console.log(`✅ Enviado em ${Date.now() - inicio} ms. Confira a caixa de entrada e o spam.`);
  }
} catch (erro) {
  console.error("❌ Falhou:", erro.message);
}
process.exit(0);
