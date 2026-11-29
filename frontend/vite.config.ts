import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command }) => ({
  plugins: [react()],
  build: {
    // O site publicado não leva o código-fonte original junto (tópico 11).
    sourcemap: false,
  },
  esbuild: {
    // No site publicado, console.log/debug/info são removidos (o dev continua com tudo).
    pure: command === "build" ? ["console.log", "console.debug", "console.info"] : [],
    drop: command === "build" ? ["debugger"] : [],
  },
  server: {
    port: 5173,
    proxy: {
      "/auth": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },

      "/usuarios": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },

      "/ideias": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },

      "/comentarios": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },

      "/favoritos": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },

      "/rascunhos": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },

      "/curtidas": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },

      "/denuncias": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },

      "/contatos": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },

      "/notificacoes": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },

      "/admin": {
        target: "http://localhost:3000",
        changeOrigin: true,
        bypass(req) {
          // Ao recarregar a página /admin/denuncias no navegador, quem responde
          // é o React (index.html); só as chamadas da API vão para o backend.
          if (req.headers.accept?.includes("text/html")) {
            return "/index.html";
          }
        },
      },

      "/uploads": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },

      "/esqueci-senha": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },

      "/redefinir-senha": {
        target: "http://localhost:3000",
        changeOrigin: true,
        bypass(req) {
          // Se for uma navegação para abrir a página,
          // deixa o React/Vite entregar o index.html.
          if (req.headers.accept?.includes("text/html")) {
            return "/index.html";
          }
        },
      },
    },
  },
}));
