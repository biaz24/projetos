import favoritoService from "../services/favoritoService.js";
import { idPositivo } from "../utils/validacao.js";
import ideiaService from "../services/ideiaService.js";
import { protegerListaDeIdeias, ideiaEstaPublica } from "../utils/ideiaPublica.js";
import { registrarErro } from "../utils/registro.js";

async function toggleFavorito(req, res) {
  try {
    const usuarioId = req.user.id;
    const ideiaId = idPositivo((req.body ?? {}).ideiaId);

    if (!ideiaId) {
      return res.status(400).json({ erro: "ID da ideia é obrigatório" });
    }

    const ideia = await ideiaService.buscarIdeiaPorId(ideiaId);

    // Só dá para salvar uma ideia que existe e está visível. Se ela sumiu ou foi oculta,
    // o único efeito permitido é tirá-la dos salvos.
    if (!ideia || !ideiaEstaPublica(ideia)) {
      await favoritoService.removerFavorito(usuarioId, ideiaId);
      return res.status(404).json({ erro: "Ideia não encontrada" });
    }

    const resultado = await favoritoService.toggleFavorito(usuarioId, ideiaId);
    return res.status(200).json({
      mensagem: resultado.salvou ? "Ideia salva com sucesso" : "Ideia removida dos salvos",
      salvou: resultado.salvou,
    });
  } catch (erro) {
    registrarErro("Erro ao alterar favorito:", erro);
    return res.status(500).json({ erro: "Erro ao alterar favorito" });
  }
}

async function listarMeusFavoritos(req, res) {
  try {
    const usuarioId = req.user.id;
    const favoritos = await favoritoService.listarMeusFavoritos(usuarioId);

    // Ideias anônimas salvas também não podem revelar o autor.
    return res.status(200).json(protegerListaDeIdeias(favoritos, usuarioId));
  } catch (erro) {
    registrarErro("Erro ao listar favoritos:", erro);
    return res.status(500).json({ erro: "Erro ao buscar ideias salvas" });
  }
}

export default {
  toggleFavorito,
  listarMeusFavoritos,
};
