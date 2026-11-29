import React, { useState } from "react";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import "../../css/home.css";
import "../../css/transicao.css";

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Um só botão (na barra de cima) abre e recolhe o menu.
  const alternarSidebar = () => {
    if (window.matchMedia("(max-width: 768px)").matches) {
      setMobileSidebarOpen((aberto) => !aberto);
    } else {
      setSidebarOpen((aberto) => !aberto);
    }
  };

  return (
    <div className="home-container">
      <a
        className="pular-conteudo"
        href="#conteudo"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("conteudo")?.focus();
        }}
      >
        Pular para o conteúdo
      </a>

      <Sidebar
        desktopOpen={sidebarOpen}
        mobileOpen={mobileSidebarOpen}
        onCloseDesktop={() => setSidebarOpen(false)}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <main id="conteudo" tabIndex={-1} className="main-content" style={{ overflowY: "auto" }}>
        <Topbar
          desktopSidebarOpen={sidebarOpen}
          mobileSidebarOpen={mobileSidebarOpen}
          onToggleSidebar={alternarSidebar}
        />
        {children}
      </main>
    </div>
  );
};
