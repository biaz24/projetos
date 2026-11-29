import { Router } from "express";
import comentarioController from "../controllers/comentarioController.js";
import autenticarToken from "../middlewares/authMiddleware.js";
import { comentarioLimiter } from "../middlewares/rateLimiter.js";

const router = Router();

router.post("/comentarios", autenticarToken, comentarioLimiter, comentarioController.criarComentario);
// Regra do projeto: só quem está logado vê os comentários.
router.get("/ideias/:id/comentarios", autenticarToken, comentarioController.listarComentariosPorIdeia);
router.put("/comentarios/:id", autenticarToken, comentarioController.atualizarComentario);
router.delete("/comentarios/:id", autenticarToken, comentarioController.deletarComentario);

export default router;
