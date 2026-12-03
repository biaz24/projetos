import React, { useEffect, useState } from "react";
import { EVENTO_TAMANHO, NIVEIS_TAMANHO, lerTamanho, salvarTamanho } from "../utils/tamanhoTexto";

/**
 * Botões A− / A+ na barra superior: aumentam ou diminuem tudo no site (letras, botões e espaços),
 * para quem enxerga mal. É o mesmo ajuste do cartão "Tamanho do texto" em Meu perfil: os dois
 * usam a mesma escolha, guardada no navegador, e ficam sempre iguais.
 */
export const TamanhoLetra: React.FC = () => {
  const [nivel, setNivel] = useState<number>(lerTamanho);

  useEffect(() => {
    const sincronizar = (e: Event) => setNivel((e as CustomEvent<number>).detail ?? lerTamanho());
    window.addEventListener(EVENTO_TAMANHO, sincronizar);
    return () => window.removeEventListener(EVENTO_TAMANHO, sincronizar);
  }, []);

  const niveis = NIVEIS_TAMANHO as readonly number[];
  const indice = niveis.indexOf(nivel);
  // lê o valor salvo na hora do clique, para cliques rápidos nunca usarem um número desatualizado
  const diminuir = () => salvarTamanho(niveis[Math.max(0, niveis.indexOf(lerTamanho()) - 1)]);
  const aumentar = () => salvarTamanho(niveis[Math.min(niveis.length - 1, niveis.indexOf(lerTamanho()) + 1)]);

  return (
    <div className="tamanho-letra" role="group" aria-label="Tamanho da letra">
      <button
        type="button"
        className="tamanho-letra-botao"
        onClick={diminuir}
        disabled={indice <= 0}
        aria-label="Diminuir o tamanho da letra"
        title="Diminuir letra"
      >
        <span aria-hidden="true" className="tl-menor">A</span>
        <span aria-hidden="true">−</span>
      </button>
      <button
        type="button"
        className="tamanho-letra-botao"
        onClick={aumentar}
        disabled={indice >= niveis.length - 1}
        aria-label="Aumentar o tamanho da letra"
        title="Aumentar letra"
      >
        <span aria-hidden="true" className="tl-maior">A</span>
        <span aria-hidden="true">+</span>
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        Tamanho da letra {nivel}%
      </span>
    </div>
  );
};
