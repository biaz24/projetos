import curtidaService from "../services/curtidaService.js";
import ideiaService from "../services/ideiaService.js";
import { idPositivo } from "../utils/validacao.js";
import { podeVerIdeia, ideiaEhAnonima } from "../utils/ideiaPublica.js";
import { registrarErro } from "../utils/registro.js";

// Só ideias que existem e estão visíveis podem receber curtidas.
async function ideiaExisteEVisivel(ideiaId) {
  const ideia = await ideiaService.buscarIdeiaPorId(ideiaId);
  return Boolean(ideia && (!ideia.VISIBILIDADE || ideia.VISIBILIDADE === "Publica"));
}

async function curtirIdeia(req, res) {
  try {
    const ideiaId = idPositivo((req.body ?? {}).ideiaId);
    const usuarioId = req.user.id;

    if (!ideiaId) {
      return res.status(400).json({
        erro: "ID da ideia é obrigatório",
      });
    }

    if (!(await ideiaExisteEVisivel(ideiaId))) {
      return res.status(404).json({ erro: "Ideia não encontrada" });
    }

    // Regra do projeto: uma curtida por usuário em cada ideia.
    // Curtir de novo não dá erro, só devolve o total atual.
    const jaCurtiu = await curtidaService.usuarioJaCurtiu(ideiaId, usuarioId);

    if (!jaCurtiu) {
      try {
        await curtidaService.curtirIdeia(ideiaId, usuarioId);
      } catch (erroDeInsercao) {
        // Dois cliques ao mesmo tempo: a segunda inserção bate na regra de unicidade do banco.
        if (erroDeInsercao.code !== "ER_DUP_ENTRY") {
          throw erroDeInsercao;
        }
      }
    }

    const total = await curtidaService.contarCurtidas(ideiaId);

    return res.status(201).json({
      mensagem: "Ideia curtida com sucesso",
      curtido: true,
      total,
    });
  } catch (erro) {
    registrarErro("Erro ao curtir ideia:", erro);

    return res.status(500).json({
      erro: "Erro ao curtir ideia",
    });
  }
}

async function descurtirIdeia(req, res) {
  try {
    const ideiaId = idPositivo(req.params.ideiaId);
    const usuarioId = req.user.id;

    if (!ideiaId) {
      return res.status(400).json({ erro: "ID da ideia inválido" });
    }

    await curtidaService.descurtirIdeia(ideiaId, usuarioId);

    const total = await curtidaService.contarCurtidas(ideiaId);

    return res.status(200).json({
      mensagem: "Curtida removida com sucesso",
      curtido: false,
      total,
    });
  } catch (erro) {
    registrarErro("Erro ao remover curtida:", erro);

    return res.status(500).json({
      erro: "Erro ao remover curtida",
    });
  }
}

// Quem não pode abrir a ideia (oculta pela moderação) também não vê curtidas dela.
// Devolve a ideia, ou null depois de já ter respondido 404.
async function carregarIdeiaVisivel(req, res, ideiaId) {
  const ideia = await ideiaService.buscarIdeiaPorId(ideiaId);

  if (!podeVerIdeia(ideia, req.user)) {
    res.status(404).json({ erro: "Ideia não encontrada" });
    return null;
  }

  return ideia;
}

async function verificarCurtida(req, res) {
  try {
    const ideiaId = idPositivo(req.params.ideiaId);
    const usuarioId = req.user.id;

    if (!ideiaId) {
      return res.status(400).json({ erro: "ID da ideia inválido" });
    }

    if (!(await carregarIdeiaVisivel(req, res, ideiaId))) return undefined;

    const curtido = await curtidaService.usuarioJaCurtiu(ideiaId, usuarioId);

    return res.status(200).json({
      curtido,
    });
  } catch (erro) {
    registrarErro("Erro ao verificar curtida:", erro);

    return res.status(500).json({
      erro: "Erro ao verificar curtida",
    });
  }
}

async function listarQuemCurtiu(req, res) {
  try {
    const ideiaId = idPositivo(req.params.ideiaId);

    if (!ideiaId) {
      return res.status(400).json({ erro: "ID da ideia inválido" });
    }

    const ideia = await carregarIdeiaVisivel(req, res, ideiaId);
    if (!ideia) return undefined;

    let usuarios = await curtidaService.listarQuemCurtiu(ideiaId);

    // Se o autor de uma ideia anônima curtir a própria ideia, o nome dele
    // na lista acabaria com o anonimato. Só ele mesmo se enxerga ali.
    if (ideiaEhAnonima(ideia) && Number(ideia.USUARIOS_ID) !== Number(req.user.id)) {
      usuarios = usuarios.filter((u) => Number(u.ID) !== Number(ideia.USUARIOS_ID));
    }

    return res.status(200).json(usuarios);
  } catch (erro) {
    registrarErro("Erro ao listar curtidas:", erro);

    return res.status(500).json({
      erro: "Erro ao buscar quem curtiu",
    });
  }
}

async function contarCurtidas(req, res) {
  try {
    const ideiaId = idPositivo(req.params.ideiaId);

    if (!ideiaId) {
      return res.status(400).json({ erro: "ID da ideia inválido" });
    }

    if (!(await carregarIdeiaVisivel(req, res, ideiaId))) return undefined;

    const total = await curtidaService.contarCurtidas(ideiaId);

    return res.status(200).json({
      total,
    });
  } catch (erro) {
    registrarErro("Erro ao contar curtidas:", erro);

    return res.status(500).json({
      erro: "Erro ao contar curtidas",
    });
  }
}

export default {
  curtirIdeia,
  descurtirIdeia,
  verificarCurtida,
  listarQuemCurtiu,
  contarCurtidas,
};
