import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { ErroNaTela } from "./components/ErroNaTela";
import "./index.css";
import "./responsivo.css";
import "./acessibilidade.css";
import "./transicoes.css";
import "./tema-escuro.css";
import "./tema-ajustes.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErroNaTela>
      <App />
    </ErroNaTela>
  </React.StrictMode>,
);
