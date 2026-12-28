import React, { useEffect, useRef, useState } from "react";
import { GoogleLogin } from "@react-oauth/google";
import { Eye, EyeOff, X } from "lucide-react";

export default function AuthPrompt({ open, message, onClose, onGoogleSuccess, onGoogleError, onEmailLogin, onEmailRegister, error, clearError }) {
  const ref = useRef(null);
  const [register, setRegister] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    setRegister(false);
    setShowPassword(false);
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  const submit = async e => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const fields = Object.fromEntries(new FormData(e.currentTarget));
      await (register ? onEmailRegister : onEmailLogin)(fields);
    } finally { setSubmitting(false); }
  };

  if (!open) return null;
  return (
    <dialog className="access-dialog" ref={ref} aria-labelledby="access-heading" onCancel={onClose}
      onClick={event => { if (event.target === ref.current) onClose(); }}>
      <div>
        <div className="market-heading">
          <h2 id="access-heading">{register ? "Crear cuenta" : "Iniciar sesión"}</h2>
          <button type="button" className="icon-action" onClick={onClose} aria-label="Cerrar"><X size={20}/></button>
        </div>
        {!register && <p>{message}</p>}
        <form className="filter-fields" onSubmit={submit}>
          {register && <label>Nombre<input name="name" autoComplete="name" required maxLength={70}/></label>}
          <label>Correo electrónico<input name="email" type="email" autoComplete="email" required/></label>
          <label>Contraseña
            <span className="password-field">
              <input name="password" type={showPassword ? "text" : "password"} required minLength={register ? 6 : undefined}
                autoComplete={register ? "new-password" : "current-password"}/>
              <button type="button" className="icon-action" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}>
                {showPassword ? <EyeOff size={19}/> : <Eye size={19}/>}
              </button>
            </span>
          </label>
          {error && <span role="alert">{error}</span>}
          <button className="market-primary" type="submit" disabled={submitting}>
            {submitting ? "Procesando…" : register ? "Crear cuenta" : "Entrar"}
          </button>
        </form>
        {import.meta.env.VITE_GOOGLE_CLIENT_ID && <div className="access-provider"><GoogleLogin onSuccess={onGoogleSuccess} onError={onGoogleError}/></div>}
        <div className="access-switch">
          {register ? "¿Ya tienes cuenta?" : "¿No tienes cuenta?"}
          <button type="button" disabled={submitting} onClick={() => {clearError(); setShowPassword(false); setRegister(!register);}}>
            {register ? "Inicia sesión" : "Regístrate"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
