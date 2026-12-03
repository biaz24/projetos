import React, { useEffect, useId } from "react";
import { createPortal } from "react-dom";
import { Presenca } from "./Presenca";

/**
 * Janela de confirmação do próprio site (no lugar do aviso feio do navegador, o window.confirm).
 * Reaproveita o visual da janela "Deseja sair da sua conta?", com animação e tema escuro.
 * Esc, clique no fundo ou "Cancelar" fecham; "enviando" trava os botões durante a ação.
 */
interface ConfirmarModalProps {
  aberto: boolean;
  titulo: string;
  mensagem: string;
  textoConfirmar?: string;
  icone?: string; // classe do Font Awesome, ex.: "fa-trash"
  perigo?: boolean;
  enviando?: boolean;
  aoConfirmar: () => void;
  aoCancelar: () => void;
}

export const ConfirmarModal: React.FC<ConfirmarModalProps> = ({
  aberto,
  titulo,
  mensagem,
  textoConfirmar = "Confirmar",
  icone = "fa-trash",
  perigo = false,
  enviando = false,
  aoConfirmar,
  aoCancelar,
}) => {
  const id = useId();
  const tituloId = `${id}-titulo`;
  const descricaoId = `${id}-descricao`;

  useEffect(() => {
    if (!aberto) return undefined;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !enviando) aoCancelar();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberto, enviando, aoCancelar]);

  // Vai para o <body>: assim nenhum cartão ou área com "transform" prende a janela, e o clique
  // dentro dela não "vaza" para o bloco da ideia (que abre a ideia ao ser clicado).
  return createPortal(
    <div onClick={(e) => e.stopPropagation()}>
      <Presenca aberto={aberto} tipo="modal">
        <div className="logout-modal-overlay" onClick={() => !enviando && aoCancelar()}>
          <div
            className="logout-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={tituloId}
            aria-describedby={descricaoId}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="logout-modal-close"
              onClick={aoCancelar}
              disabled={enviando}
              aria-label="Fechar confirmação"
            >
              <i aria-hidden="true" className="fa-solid fa-xmark"></i>
            </button>

            <div className="logout-modal-icon">
              <i aria-hidden="true" className={`fa-solid ${icone}`}></i>
            </div>

            <h2 id={tituloId}>{titulo}</h2>
            <p id={descricaoId}>{mensagem}</p>

            <div className="logout-modal-actions">
              <button type="button" className="logout-modal-cancel" onClick={aoCancelar} disabled={enviando} autoFocus>
                Cancelar
              </button>
              <button
                type="button"
                className={`logout-modal-confirm${perigo ? " perigo" : ""}`}
                onClick={aoConfirmar}
                disabled={enviando}
              >
                <i aria-hidden="true" className={`fa-solid ${icone}`}></i>
                {enviando ? "Excluindo..." : textoConfirmar}
              </button>
            </div>
          </div>
        </div>
      </Presenca>
    </div>,
    document.body,
  );
};
