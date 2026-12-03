// Tamanho do texto (A− / A+): amplia o site inteiro, como o zoom do navegador, mas com botões.
// A escolha fica salva neste aparelho (localStorage; se o navegador bloquear, só não é lembrada).

export const NIVEIS_TAMANHO = [100, 112, 125, 150] as const;
export const TAMANHO_PADRAO = 100;

const CHAVE = "ideiafutura:tamanho-texto";

export function lerTamanho(): number {
  try {
    const salvo = Number(localStorage.getItem(CHAVE));
    if ((NIVEIS_TAMANHO as readonly number[]).includes(salvo)) return salvo;
  } catch {
    /* sem armazenamento: usa o padrão */
  }
  return TAMANHO_PADRAO;
}

export const EVENTO_TAMANHO = "ideiafutura:tamanho-texto-mudou";

export function aplicarTamanho(porcento: number): void {
  const raiz = document.documentElement;
  if (porcento === TAMANHO_PADRAO) {
    raiz.style.removeProperty("zoom");
    raiz.style.removeProperty("--zoom-letra");
  } else {
    raiz.style.setProperty("zoom", `${porcento}%`);
    // alturas em "vh" não acompanham o zoom; o CSS divide por este fator para as janelas continuarem cabendo na tela
    raiz.style.setProperty("--zoom-letra", String(porcento / 100));
  }
}

export function salvarTamanho(porcento: number): void {
  aplicarTamanho(porcento);
  try {
    if (porcento === TAMANHO_PADRAO) localStorage.removeItem(CHAVE);
    else localStorage.setItem(CHAVE, String(porcento));
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
  // avisa os outros botões A− / A+ da tela (barra superior e Meu perfil) para ficarem iguais
  window.dispatchEvent(new CustomEvent(EVENTO_TAMANHO, { detail: porcento }));
}
