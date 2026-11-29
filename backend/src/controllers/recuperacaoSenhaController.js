import recuperacaoSenhaService from "../services/recuperacaoSenhaService.js";
import { registrarErro } from "../utils/registro.js";

async function solicitarRecuperacao(req, res) {
  try {
    const { email } = req.body ?? {};

    if (typeof email !== "string" || !email.trim() || email.length > 254) {
      return res.status(400).json({
        erro: "Informe um e-mail válido.",
      });
    }

    await recuperacaoSenhaService.solicitarRecuperacao(email.trim());

    return res.status(200).json({
      mensagem:
        "Se o e-mail estiver cadastrado, você receberá as instruções para redefinir sua senha.",
    });
  } catch (erro) {
    registrarErro("Erro ao solicitar recuperação de senha:", erro);

    return res.status(500).json({
      erro: "Não foi possível processar a solicitação.",
    });
  }
}

async function validarToken(req, res) {
  try {
    const token = req.query.token;

    if (typeof token !== "string" || !token.trim() || token.length > 200) {
      return res.status(400).json({
        valido: false,
        erro: "Token não informado.",
      });
    }

    const ehValido = await recuperacaoSenhaService.validarToken(token);

    if (!ehValido) {
      return res.status(400).json({
        valido: false,
        erro: "O link de recuperação é inválido ou expirou.",
      });
    }

    return res.status(200).json({
      valido: true,
      mensagem: "Token válido.",
    });
  } catch (erro) {
    registrarErro("Erro ao validar token:", erro);

    return res.status(500).json({
      valido: false,
      erro: "Erro interno ao validar o link de recuperação.",
    });
  }
}

async function redefinirSenha(req, res) {
  try {
    const { token, novaSenha } = req.body ?? {};

    if (
      typeof token !== "string" ||
      !token.trim() ||
      token.length > 200 ||
      typeof novaSenha !== "string" ||
      novaSenha.length < 8 ||
      Buffer.byteLength(novaSenha, "utf8") > 72 ||
      !/[A-Z]/.test(novaSenha) ||
      !/[0-9]/.test(novaSenha) ||
      !/[^A-Za-z0-9]/.test(novaSenha)
    ) {
      return res.status(400).json({
        erro: "A senha deve ter pelo menos 8 caracteres, uma letra maiúscula, um número e um caractere especial.",
      });
    }

    const resultado = await recuperacaoSenhaService.redefinirSenha(
      token,
      novaSenha,
    );

    return res.status(200).json(resultado);
  } catch (erro) {
    if (erro.message === "Token inválido ou expirado.") {
      return res.status(400).json({
        erro: "O link de recuperação é inválido ou expirou.",
      });
    }

    registrarErro("Erro ao redefinir senha:", erro);

    return res.status(500).json({
      erro: "Não foi possível redefinir a senha.",
    });
  }
}

export default {
  solicitarRecuperacao,
  validarToken,
  redefinirSenha,
};
