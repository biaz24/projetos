import React, { useEffect, useState } from "react";
import {
  EVENTO_TAMANHO,
  NIVEIS_TAMANHO,
  TAMANHO_PADRAO,
  lerTamanho,
  salvarTamanho,
} from "../utils/tamanhoTexto";
import "./SeletorTema.css";
import "./TamanhoTexto.css";

export const TamanhoTexto: React.FC = () => {
  const [tamanho, setTamanho] = useState<number>(lerTamanho);
  const indice = NIVEIS_TAMANHO.indexOf(tamanho as (typeof NIVEIS_TAMANHO)[number]);

  // se o tamanho for mudado nos botões da barra superior, este cartão acompanha
  useEffect(() => {
    const sincronizar = (e: Event) => setTamanho((e as CustomEvent<number>).detail ?? lerTamanho());
    window.addEventListener(EVENTO_TAMANHO, sincronizar);
    return () => window.removeEventListener(EVENTO_TAMANHO, sincronizar);
  }, []);

  const mudar = (novo: number) => {
    setTamanho(novo);
    salvarTamanho(novo);
  };

  const menor = () => indice > 0 && mudar(NIVEIS_TAMANHO[indice - 1]);
  const maior = () => indice < NIVEIS_TAMANHO.length - 1 && mudar(NIVEIS_TAMANHO[indice + 1]);

  return (
    <section className="tm-card" aria-labelledby="tt-titulo">
      <div className="tm-texto">
        <h3 id="tt-titulo">Tamanho do texto</h3>
        <p>Aumente ou diminua o site inteiro. A escolha fica salva neste aparelho.</p>
      </div>

      <div className="tt-controles">
        <button
          type="button"
          className="tt-botao"
          onClick={menor}
          disabled={indice <= 0}
          aria-label="Diminuir o tamanho do texto"
        >
          <span aria-hidden="true" className="tt-menor">A−</span>
        </button>

        <output className="tt-valor" aria-live="polite">
          {tamanho}%
        </output>

        <button
          type="button"
          className="tt-botao"
          onClick={maior}
          disabled={indice >= NIVEIS_TAMANHO.length - 1}
          aria-label="Aumentar o tamanho do texto"
        >
          <span aria-hidden="true" className="tt-maior">A+</span>
        </button>

        <button
          type="button"
          className="tt-restaurar"
          onClick={() => mudar(TAMANHO_PADRAO)}
          disabled={tamanho === TAMANHO_PADRAO}
        >
          Voltar ao normal
        </button>
      </div>
    </section>
  );
};
