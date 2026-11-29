import React, { useEffect, useRef, useState } from "react";

/**
 * Faz o que abre E fecha com transição suave.
 *
 * Sem isto, `{aberto && <Janela />}` some do site no mesmo instante em que fecha.
 * Aqui o conteúdo continua na tela por alguns instantes só para a animação de saída
 * terminar (e fica "inert": sem clique e sem foco), e só então é removido.
 *
 * tipo: "modal" (janela com fundo escuro), "menu" (lista suspensa), "painel" e "bloco"
 * (área que expande/recolhe, como os comentários).
 * Quem recebe uma função como filho ganha o `saindo` para aplicar a própria animação.
 */
type Tipo = "modal" | "menu" | "painel" | "bloco";

interface PresencaProps {
  aberto: boolean;
  tipo?: Tipo;
  duracao?: number;
  children: React.ReactNode | ((saindo: boolean) => React.ReactNode);
}

type Fase = "entrando" | "estavel" | "saindo";

function prefereMenosMovimento(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export const Presenca: React.FC<PresencaProps> = ({ aberto, tipo = "modal", duracao = 200, children }) => {
  const [montado, setMontado] = useState(aberto);
  const [fase, setFase] = useState<Fase>(aberto ? "estavel" : "saindo");
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tempo = prefereMenosMovimento() ? 0 : duracao;

    if (aberto) {
      setMontado(true);
      setFase("entrando");
      const t = window.setTimeout(() => setFase("estavel"), tempo + 60);
      return () => window.clearTimeout(t);
    }

    setFase("saindo");
    const t = window.setTimeout(() => setMontado(false), tempo);
    return () => window.clearTimeout(t);
  }, [aberto, duracao]);

  // Durante a saída o conteúdo não recebe clique nem foco
  useEffect(() => {
    const el = raiz.current;
    if (!el) return;
    if (fase === "saindo") el.setAttribute("inert", "");
    else el.removeAttribute("inert");
  }, [fase, montado]);

  // Ao abrir, já mostra o conteúdo na mesma renderização (quem abriu pode precisar focá-lo
  // logo) e já com a classe de entrada, para não piscar antes da animação começar.
  if (!montado && !aberto) return null;

  const faseAtual: Fase = aberto && !montado ? "entrando" : fase;
  const saindo = faseAtual === "saindo";
  const classe = `presenca presenca-${tipo} ${faseAtual === "estavel" ? "" : `presenca-${faseAtual}`}`.trim();

  return (
    <div ref={raiz} className={classe}>
      {typeof children === "function" ? children(saindo) : children}
    </div>
  );
};
