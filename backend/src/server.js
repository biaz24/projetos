import env from "./config/env.js";
import app from "./app.js";
import { verificarEmail } from "./services/emailService.js";
import { registrarErro } from "./utils/registro.js";

app.listen(env.port, () => {
  console.log(`Servidor rodando na porta ${env.port}`);
  void verificarEmail();
});

// Erros que escapam não devem derrubar o servidor em silêncio nem vazar detalhes.
process.on("unhandledRejection", (motivo) => {
  registrarErro("Promessa rejeitada sem tratamento", motivo);
});

process.on("uncaughtException", (erro) => {
  registrarErro("Erro fatal:", erro);
  process.exit(1);
});
