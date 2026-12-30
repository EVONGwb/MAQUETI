import React, { useEffect, useRef, useState } from "react";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { Eye, EyeOff, X } from "lucide-react";
import { googleAvailable, requireSupabase } from "../services/supabase";

const labels = {
  done: ["Contraseña actualizada"],
  login: ["Iniciar sesión", "Entrar"],
  signup: ["Crear cuenta", "Crear cuenta"],
  forgot: ["Recuperar contraseña", "Enviar enlace"],
  resend: ["Confirmar mi correo", "Reenviar confirmación"],
  recovery: ["Nueva contraseña", "Guardar contraseña"],
};

function describeError(error) {
  if (error?.status === 429) return "Demasiados intentos. Espera unos minutos antes de volver a intentarlo.";
  switch (error?.code) {
    case "invalid_credentials": return "El correo o la contraseña no coinciden. Si tenías una cuenta anterior, regístrate con el mismo correo y confírmalo.";
    case "email_not_confirmed": return "Confirma tu correo para entrar.";
    case "same_password": return "Elige una contraseña distinta de la anterior.";
    case "weak_password": return "Elige una contraseña más segura, con letras y números.";
    case "user_already_exists": return "Prueba a iniciar sesión o a recuperar la contraseña.";
    case "email_address_invalid": return "Revisa la dirección de correo electrónico.";
    case "otp_expired": return "El enlace ha caducado. Solicita otro.";
    case "user_banned": return "Esta cuenta está suspendida.";
    default:
      if (/email|smtp/i.test(error?.message)) return "No se pudo enviar el correo. Inténtalo más tarde.";
      return "No se pudo completar la solicitud. Comprueba tu conexión e inténtalo de nuevo.";
  }
}

export default function AuthPrompt({ initialMode, message, onClose, error, clearError }) {
  const ref = useRef(null);
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [feedback, setFeedback] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [google, setGoogle] = useState(false);
  const register = mode === "signup";
  const recovery = mode === "recovery";
  const login = mode === "login";
  const [heading, action] = labels[mode];

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    const controller = new AbortController();
    googleAvailable(controller.signal).then(setGoogle).catch(() => {});
    return () => { controller.abort(); dialog.close(); };
  }, []);

  const switchMode = (next, notice) => {
    clearError();
    setFeedback({ notice });
    setShowPassword(false);
    setMode(next);
  };

  const submit = async ({ name, password, confirm, credential }) => {
    if (submitting) return;
    if (register && !credential && !name?.trim()) return setFeedback({ error: "Indica tu nombre." });
    if (recovery && password !== confirm) return setFeedback({ error: "Las contraseñas no coinciden." });
    setSubmitting(true);
    clearError();
    setFeedback({});
    try {
      const auth = requireSupabase().auth;
      const address = email.trim().toLowerCase();
      const options = { emailRedirectTo: window.location.origin };
      let result;
      if (credential) result = await auth.signInWithIdToken({ provider: "google", token: credential });
      else if (login) result = await auth.signInWithPassword({ email: address, password });
      else if (register) result = await auth.signUp({ email: address, password, options: { ...options, data: { name: name.trim() } } });
      else if (mode === "resend") result = await auth.resend({ type: "signup", email: address, options });
      else if (mode === "forgot") result = await auth.resetPasswordForEmail(address, { redirectTo: window.location.origin });
      else result = await auth.updateUser({ password });
      if (result.error) throw result.error;
      if (recovery) switchMode("done", "Contraseña actualizada. Ya puedes continuar.");
      else if (mode === "forgot") switchMode("login", "Si el correo está registrado, recibirás un enlace para cambiar la contraseña.");
      else if (!result.data?.session && (register || mode === "resend")) {
        switchMode("login", "Si tu cuenta está pendiente de confirmación, revisa tu correo y la carpeta de spam.");
      }
    } catch (e) {
      setFeedback({ error: describeError(e) });
    } finally { setSubmitting(false); }
  };

  return (
    <dialog className="access-dialog" ref={ref} aria-labelledby="access-heading"
      onCancel={event => { event.preventDefault(); if (!submitting) onClose(); }}
      onClick={event => { if (!submitting && event.target === ref.current) onClose(); }}>
      <div>
        <div className="market-heading">
          <img width="44" height="44" src="/pwa-192.png" alt="MAQUETI"/>
          <h2 id="access-heading">{heading}</h2>
          <button type="button" className="icon-action" disabled={submitting} onClick={onClose} aria-label="Cerrar"><X size={20}/></button>
        </div>
        {(mode==="forgot" || recovery) && <strong className="mq-stage">{recovery?"2 de 2 · Nueva contraseña":"1 de 2 · Verifica tu correo"}</strong>}
        {login && !feedback.notice && <p>{message}</p>}
        {register && <p>Si ya usabas MAQUETI, confirma el mismo correo para recuperar tus anuncios y tu tienda.</p>}
        {(login || register) && <LegalLinks />}
        {feedback.notice && <p role="status">{feedback.notice}</p>}
        {mode === "done" ? <button className="market-primary" type="button" onClick={onClose}>Continuar</button> : <>
        <form className="filter-fields" key={mode} onSubmit={event => {
          event.preventDefault();
          submit(Object.fromEntries(new FormData(event.currentTarget)));
        }}>
          {register && <label>Nombre<input name="name" autoComplete="name" required maxLength={70}/></label>}
          {!recovery && <label>Correo electrónico<input name="email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)}/></label>}
          {(login || register || recovery) && <label>{recovery ? "Nueva contraseña" : "Contraseña"}
            <span className="password-field">
              <input name="password" type={showPassword ? "text" : "password"} required minLength={login ? undefined : 8}
                autoComplete={login ? "current-password" : "new-password"}/>
              <button type="button" className="icon-action" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}>
                {showPassword ? <EyeOff size={19}/> : <Eye size={19}/>}
              </button>
            </span>
            {!login && <small>Mínimo 8 caracteres</small>}
          </label>}
          {recovery && <label>Repetir contraseña<input name="confirm" type="password" required minLength={8} autoComplete="new-password"/></label>}
          {(error || feedback.error) && <span role="alert">{error || feedback.error}</span>}
          <button className="market-primary" type="submit" disabled={submitting}>{submitting ? "Procesando…" : action}</button>
        </form>
        {(login || register) && google && !submitting && <div className="access-provider">
          <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
            <GoogleLogin onSuccess={result => submit(result)} onError={() => setFeedback({ error: "No se pudo iniciar sesión con Google." })}/>
          </GoogleOAuthProvider>
        </div>}
        {login && <div className="access-switch">
          <button type="button" disabled={submitting} onClick={() => switchMode("forgot")}>¿Olvidaste tu contraseña?</button>
          <button type="button" disabled={submitting} onClick={() => switchMode("resend")}>Reenviar confirmación</button>
        </div>}
        {!recovery && <div className="access-switch">
          {login ? "¿No tienes cuenta?" : ""}
          <button type="button" disabled={submitting} onClick={() => switchMode(login ? "signup" : "login")}>
            {login ? "Regístrate" : "Volver al inicio de sesión"}
          </button>
        </div>}
        </>}
      </div>
    </dialog>
  );
}
import LegalLinks from "./LegalLinks";
