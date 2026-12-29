import React, { useEffect } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";

export default function AdminLogin({ isLogged, user, openAuth }) {
  const location = useLocation();
  const params = new URLSearchParams(location.search || "");
  const target = params.get("redirect");
  const redirect = /^\/admin(?:\/settings-audit|\/manage\/(?:users|products|chats|stores|ads|promotions))?$/.test(target) ? target : "/admin";
  const isAdmin = Boolean(user?.isAdmin);

  useEffect(() => {
    if (!isLogged) openAuth?.("Acceso Admin: inicia sesión con una cuenta administradora.");
  }, [isLogged, openAuth]);

  if (isLogged && isAdmin) return <Navigate to={redirect} replace />;

  return (
    <div className="admin-login">
      <div className="admin-login-card">
        <h2>Admin</h2>
        {!isLogged && <>
        <p>Inicia sesión para administrar la plataforma.</p>
        <button className="primary-btn" type="button" onClick={() => openAuth?.("Acceso Admin: inicia sesión con una cuenta administradora.")}>
          Iniciar sesión
        </button>
        </>}
        {isLogged && !isAdmin ? <div className="admin-denied">Tu cuenta no tiene permisos de administrador.</div> : null}
        <Link to="/">Volver a MAQUETI</Link>
      </div>
    </div>
  );
}
