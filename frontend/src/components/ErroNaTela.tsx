import React from "react";

type Estado = { falhou: boolean };

// Se alguma tela quebrar por um erro inesperado, a pessoa vê esta mensagem simples
// em vez de uma tela em branco. O detalhe técnico NÃO aparece (fica só no console do navegador).
export class ErroNaTela extends React.Component<{ children: React.ReactNode }, Estado> {
  state: Estado = { falhou: false };

  static getDerivedStateFromError(): Estado {
    return { falhou: true };
  }

  componentDidCatch(erro: unknown) {
    if (import.meta.env.DEV) console.error(erro);
  }

  render() {
    if (!this.state.falhou) return this.props.children;

    return (
      <main
        role="alert"
        style={{
          minHeight: "calc(100vh / var(--zoom-letra, 1))",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "12px",
          padding: "24px",
          textAlign: "center",
          fontFamily: "sans-serif",
        }}
      >
        <h1 style={{ margin: 0, fontSize: "1.4rem" }}>Algo deu errado</h1>
        <p style={{ margin: 0, maxWidth: "420px" }}>
          Não foi possível mostrar esta página. Recarregue para tentar de novo.
        </p>
        <button
          type="button"
          onClick={() => window.location.assign("/")}
          style={{ width: "auto", height: "44px", padding: "0 24px", cursor: "pointer" }}
        >
          Voltar ao início
        </button>
      </main>
    );
  }
}
