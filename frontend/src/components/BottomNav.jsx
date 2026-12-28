import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Home, MessageCircle, Plus, Search, User } from "lucide-react";

export default function BottomNav({ isLogged, openAuth, resetCatalog }) {
  const location = useLocation();
  const navigate = useNavigate();
  const activePath = location.pathname;
  const isPostActive = activePath === "/add";

  return (
    <nav className="bottom-nav" aria-label="Navegación principal">
      <button className={`nav-item ${activePath === "/" ? "active" : ""}`} type="button" aria-current={activePath === "/" ? "page" : undefined} onClick={() => {resetCatalog(); navigate("/");}}>
        <Home size={22} />
        <span>Inicio</span>
      </button>

      <button className={`nav-item ${activePath === "/explore" ? "active" : ""}`} type="button" aria-current={activePath === "/explore" ? "page" : undefined} onClick={() => navigate("/explore")}>
        <Search size={22} />
        <span>Explorar</span>
      </button>

      <button
        className={`nav-item nav-fab ${isPostActive ? "active" : ""}`}
        type="button"
        aria-label="Publicar"
        aria-current={isPostActive ? "page" : undefined}
        onClick={() => (isLogged ? navigate("/add") : openAuth("Regístrate o inicia sesión para publicar productos.", "/add"))}
      >
        <div className="nav-fab-circle">
          <Plus size={24} />
        </div>
        <span className="nav-fab-label">Publicar</span>
      </button>

      <button className={`nav-item ${activePath.startsWith("/chats") ? "active" : ""}`} type="button" aria-current={activePath.startsWith("/chats") ? "page" : undefined} onClick={() => (isLogged ? navigate("/chats") : openAuth("Regístrate o inicia sesión para chatear.", "/chats"))}>
        <MessageCircle size={22} />
        <span>Chat</span>
      </button>

      <button className={`nav-item ${activePath === "/profile" ? "active" : ""}`} type="button" aria-current={activePath === "/profile" ? "page" : undefined} onClick={() => (isLogged ? navigate("/profile") : openAuth("Regístrate o inicia sesión para acceder a tu perfil.", "/profile"))}>
        <User size={22} />
        <span>Perfil</span>
      </button>
    </nav>
  );
}
