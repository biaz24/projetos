import denunciaService from "../services/denunciaService.js";
import logModeracaoModel from "../models/logModeracaoModel.js";
import ideiaService from "../services/ideiaService.js";
import { textoComLimite, idPositivo } from "../utils/validacao.js";
import { podeVerIdeia } from "../utils/ideiaPublica.js";
import { registrarErro } from "../utils/registro.js";

const JUSTIFICATIVA_MAX = 2000;
const TEXTO_CURTO_MAX = 100;

// Confere o ID da URL. Devolve o número ou null (e já responde 400).
function lerIdDaUrl(valor, res, mensagem = "ID inválido") {
  const id = idPositivo(valor);
  if (!id) res.status(400).json({ erro: mensagem });
  return id;
}

async function criarDenuncia(req, res) {
  try {
    const body = req.body ?? {};
    const usuarioId = req.user.id;

    const ideiaId = idPositivo(body.ideiaId);
    const motivo = textoComLimite(body.motivo, { min: 1, max: 100, linhaUnica: true }); // coluna MOTIVO: 100
    const descricao =
      body.descricao === undefined || body.descricao === null || body.descricao === ""
        ? null
        : textoComLimite(body.descricao, { min: 1, max: 2000 });

    if (!ideiaId || !motivo) {
      return res.status(400).json({
        erro: "Ideia e motivo são obrigatórios (motivo com até 100 caracteres)",
      });
    }

    if (body.descricao && descricao === null) {
      return res.status(400).json({
        erro: "A descrição da denúncia pode ter no máximo 2000 caracteres",
      });
    }

    // Quem não consegue abrir a ideia (oculta pela moderação) também não consegue denunciá-la.
    const ideiaVisivel = await ideiaService.buscarIdeiaPorId(ideiaId);

    if (!podeVerIdeia(ideiaVisivel, req.user)) {
      return res.status(404).json({
        erro: "Ideia não encontrada",
      });
    }

    const ideia = await denunciaService.buscarAutorDaIdeia(ideiaId);

    if (!ideia) {
      return res.status(404).json({
        erro: "Ideia não encontrada",
      });
    }

    if (Number(ideia.USUARIOS_ID) === Number(usuarioId)) {
      return res.status(403).json({
        erro: "Você não pode denunciar sua própria ideia",
      });
    }

    // Contra spam: uma denúncia em aberto por pessoa em cada ideia.
    if (await denunciaService.buscarDenunciaAbertaDoUsuario(ideiaId, usuarioId)) {
      return res.status(409).json({
        erro: "Você já denunciou esta ideia. A denúncia está em análise.",
      });
    }

    const resultado = await denunciaService.criarDenuncia(
      ideiaId,
      usuarioId,
      motivo,
      descricao || null,
    );

    return res.status(201).json({
      mensagem: "Denúncia registrada com sucesso",
      denunciaId: resultado.insertId,
    });
  } catch (erro) {
    registrarErro("Erro ao criar denúncia:", erro);

    return res.status(500).json({
      erro: "Erro ao registrar denúncia",
    });
  }
}

const MSG_PROPRIA_IDEIA =
  "Você não pode analisar uma denúncia sobre a sua própria ideia. Peça a outro administrador.";

// A denúncia é sobre uma ideia do próprio administrador que está logado?
function ehPropriaIdeia(denuncia, adminId) {
  return (
    denuncia?.AUTOR_ID !== null &&
    denuncia?.AUTOR_ID !== undefined &&
    Number(denuncia.AUTOR_ID) === Number(adminId)
  );
}

async function listarDenuncias(req, res) {
  try {
    const denuncias = await denunciaService.listarDenuncias();

    // PROPRIA_IDEIA deixa o site desativar os botões de decisão
    return res.status(200).json(
      denuncias.map((d) => ({ ...d, PROPRIA_IDEIA: ehPropriaIdeia(d, req.user.id) })),
    );
  } catch (erro) {
    registrarErro("Erro ao listar denúncias:", erro);

    return res.status(500).json({
      erro: "Erro ao listar denúncias",
    });
  }
}

async function listarDenunciasPorIdeia(req, res) {
  try {
    const ideiaId = lerIdDaUrl(req.params.ideiaId, res, "ID da ideia inválido");
    if (!ideiaId) return undefined;

    const denuncias = await denunciaService.listarDenunciasPorIdeia(ideiaId);

    return res.status(200).json(denuncias);
  } catch (erro) {
    registrarErro("Erro ao listar histórico de denúncias da ideia:", erro);

    return res.status(500).json({
      erro: "Erro ao buscar histórico de denúncias da ideia",
    });
  }
}

async function buscarDenunciaPorId(req, res) {
  try {
    const id = lerIdDaUrl(req.params.id, res, "ID da denúncia inválido");
    if (!id) return undefined;

    const denuncia = await denunciaService.buscarDenunciaPorId(id);

    if (!denuncia) {
      return res.status(404).json({
        erro: "Denúncia não encontrada",
      });
    }

    if (denuncia.STATUS === "Pendente" && !ehPropriaIdeia(denuncia, req.user.id)) {
      await denunciaService.atualizarStatus(id, "Em análise");
      denuncia.STATUS = "Em análise";
    }

    return res
      .status(200)
      .json({ ...denuncia, PROPRIA_IDEIA: ehPropriaIdeia(denuncia, req.user.id) });
  } catch (erro) {
    registrarErro("Erro ao buscar denúncia:", erro);

    return res.status(500).json({
      erro: "Erro ao buscar denúncia",
    });
  }
}

async function atualizarStatus(req, res) {
  try {
    const id = lerIdDaUrl(req.params.id, res, "ID da denúncia inválido");
    if (!id) return undefined;

    const { status } = req.body ?? {};

    const statusPermitidos = ["Pendente", "Em análise", "Resolvida"];

    if (!statusPermitidos.includes(status)) {
      return res.status(400).json({
        erro: "Status inválido. Use Pendente, Em análise ou Resolvida.",
      });
    }

    // "Resolvida" só existe pelo botão "Concluir análise" (que exige resultado,
    // medida e justificativa e registra quem decidiu). Sem isso, o status serviria
    // para encerrar uma denúncia sem análise nenhuma.
    if (status === "Resolvida") {
      return res.status(400).json({
        erro: 'Para resolver a denúncia use "Concluir análise".',
      });
    }

    const denuncia = await denunciaService.buscarDenunciaPorId(id);

    if (!denuncia) {
      return res.status(404).json({
        erro: "Denúncia não encontrada",
      });
    }

    if (ehPropriaIdeia(denuncia, req.user.id)) {
      return res.status(403).json({ erro: MSG_PROPRIA_IDEIA });
    }

    if (denuncia.STATUS === "Resolvida") {
      return res.status(409).json({
        erro: "Esta denúncia já foi resolvida e não pode ser reaberta.",
      });
    }

    const resultado = await denunciaService.atualizarStatus(id, status);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        erro: "Denúncia não encontrada",
      });
    }

    await logModeracaoModel.registrar(req.user.id, "denuncia_status", {
      denunciaId: Number(id),
      ideiaId: denuncia.IDEIAS_ID,
      detalhe: `Status alterado para "${status}"`,
    });

    return res.status(200).json({
      mensagem: "Status da denúncia atualizado com sucesso",
    });
  } catch (erro) {
    registrarErro("Erro ao atualizar denúncia:", erro);

    return res.status(500).json({
      erro: "Erro ao atualizar denúncia",
    });
  }
}

async function salvarRascunho(req, res) {
  try {
    const id = lerIdDaUrl(req.params.id, res, "ID da denúncia inválido");
    if (!id) return undefined;

    const adminId = req.user.id;

    const { resultado, medidaAplicada, justificativa } = req.body ?? {};

    for (const texto of [resultado, medidaAplicada]) {
      if (texto != null && (typeof texto !== "string" || texto.length > TEXTO_CURTO_MAX)) {
        return res.status(400).json({ erro: "Dados do rascunho inválidos" });
      }
    }

    if (justificativa != null && (typeof justificativa !== "string" || justificativa.length > JUSTIFICATIVA_MAX)) {
      return res.status(400).json({
        erro: `A justificativa pode ter no máximo ${JUSTIFICATIVA_MAX} caracteres`,
      });
    }

    // Confirma se a denúncia existe
    const denuncia = await denunciaService.buscarDenunciaPorId(id);

    if (!denuncia) {
      return res.status(404).json({
        erro: "Denúncia não encontrada",
      });
    }

    if (ehPropriaIdeia(denuncia, adminId)) {
      return res.status(403).json({ erro: MSG_PROPRIA_IDEIA });
    }

    const resposta = await denunciaService.salvarRascunho(
      id,
      adminId,
      resultado || null,
      medidaAplicada || null,
      justificativa || null,
    );

    return res.status(200).json({
      mensagem: "Rascunho salvo com sucesso",
      atualizado: resposta,
    });
  } catch (erro) {
    registrarErro("Erro ao salvar rascunho:", erro);

    return res.status(500).json({
      erro: "Erro ao salvar rascunho",
    });
  }
}

async function buscarRascunho(req, res) {
  try {
    const id = lerIdDaUrl(req.params.id, res, "ID da denúncia inválido");
    if (!id) return undefined;

    const adminId = req.user.id;

    // Confirma se a denúncia existe
    const denuncia = await denunciaService.buscarDenunciaPorId(id);

    if (!denuncia) {
      return res.status(404).json({
        erro: "Denúncia não encontrada",
      });
    }

    const rascunho = await denunciaService.buscarRascunho(id, adminId);

    return res.status(200).json(rascunho);
  } catch (erro) {
    registrarErro("Erro ao buscar rascunho:", erro);

    return res.status(500).json({
      erro: "Erro ao buscar rascunho",
    });
  }
}
async function concluirAnalise(req, res) {
  try {
    const id = lerIdDaUrl(req.params.id, res, "ID da denúncia inválido");
    if (!id) return undefined;

    const adminId = req.user.id;

    const { resultado, medidaAplicada, justificativa } = req.body ?? {};

    const resultadosPermitidos = ["Procedente", "Improcedente"];

    const medidasPermitidas = ["Aviso", "Ocultar ideia", "Excluir ideia"];

    if (!resultadosPermitidos.includes(resultado)) {
      return res.status(400).json({
        erro: "Selecione um resultado válido para a análise.",
      });
    }

    if (
      resultado === "Procedente" &&
      !medidasPermitidas.includes(medidaAplicada)
    ) {
      return res.status(400).json({
        erro: "Uma denúncia procedente precisa ter uma medida aplicada válida.",
      });
    }

    if (resultado === "Improcedente" && medidaAplicada !== "Nenhuma") {
      return res.status(400).json({
        erro: "Uma denúncia improcedente não pode receber uma medida punitiva.",
      });
    }

    if (typeof justificativa !== "string" || !justificativa.trim()) {
      return res.status(400).json({
        erro: "A justificativa é obrigatória.",
      });
    }

    if (justificativa.trim().length > JUSTIFICATIVA_MAX) {
      return res.status(400).json({
        erro: `A justificativa pode ter no máximo ${JUSTIFICATIVA_MAX} caracteres.`,
      });
    }

    const resposta = await denunciaService.concluirAnalise(
      id,
      adminId,
      resultado,
      medidaAplicada,
      justificativa.trim(),
    );

    if (resposta.affectedRows === 0) {
      return res.status(404).json({
        erro: "Não foi possível concluir a denúncia.",
      });
    }

    await logModeracaoModel.registrar(adminId, "denuncia_concluida", {
      denunciaId: Number(id),
      detalhe: `${resultado} / ${medidaAplicada}: ${justificativa.trim()}`,
    });

    return res.status(200).json({
      mensagem: "Denúncia concluída com sucesso!",
      status: "Resolvida",
    });
  } catch (erro) {
    if (erro.status === 403) {
      return res.status(403).json({ erro: erro.message });
    }

    registrarErro("Erro ao concluir análise:", erro);

    if (erro.message === "Denúncia não encontrada.") {
      return res.status(404).json({
        erro: erro.message,
      });
    }

    if (erro.message === "Esta denúncia já foi resolvida.") {
      return res.status(409).json({
        erro: erro.message,
      });
    }

    return res.status(500).json({
      erro: "Erro interno ao concluir a denúncia.",
    });
  }
}

export default {
  criarDenuncia,
  listarDenuncias,
  buscarDenunciaPorId,
  listarDenunciasPorIdeia,
  atualizarStatus,
  buscarRascunho,
  salvarRascunho,
  concluirAnalise,
};
