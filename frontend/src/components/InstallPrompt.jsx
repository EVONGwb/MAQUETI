import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Download, EllipsisVertical, Share, SquarePlus, X } from "lucide-react";

function getDevice() {
  const { userAgent, platform, maxTouchPoints, userAgentData } = navigator;
  if (userAgentData?.platform === "Android" || /Android/i.test(userAgent)) return "Android";
  // iPadOS can request desktop sites with a Macintosh user agent.
  if (/iPad/i.test(userAgent) || ((platform === "MacIntel" || /Macintosh/.test(userAgent)) && maxTouchPoints > 1)) return "iPad";
  if (/iPhone|iPod/i.test(userAgent)) return "iPhone";
  return "";
}

const shouldShowAgain = () => {
  try {
    const raw = localStorage.getItem("maqueti_install_dismissed_at");
    if (!raw) return true;
    const t = Number(raw);
    if (!Number.isFinite(t)) return true;
    return Date.now() - t > 7 * 24 * 60 * 60 * 1000;
  } catch {
    return true;
  }
};

function InstallSteps({ device }) {
  if (device === "iPhone" || device === "iPad") {
    return (
      <ol>
        <li>En Safari, pulsa <Share size={17} aria-hidden="true"/> <strong>Compartir</strong> en esta página.</li>
        <li>{device === "iPad" && <>Pulsa <strong>Ver más</strong> si aparece. </>}Elige <SquarePlus size={17} aria-hidden="true"/> <strong>Añadir a pantalla de inicio</strong>.</li>
        <li>Si aparece <strong>Abrir como app web</strong>, actívalo y pulsa <strong>Añadir</strong>. Si no, pulsa <strong>Añadir</strong> directamente.</li>
      </ol>
    );
  }
  return (
    <ol>
      <li>Abre esta página en Chrome y pulsa <EllipsisVertical size={17} aria-hidden="true"/> <strong>Más</strong>.</li>
      <li>Elige <strong>Instalar y crear acceso directo</strong> o <strong>Añadir a pantalla de inicio</strong>.</li>
      <li>Confirma con <strong>Instalar</strong> o <strong>Añadir</strong>.</li>
    </ol>
  );
}

export default function InstallPrompt() {
  const { pathname } = useLocation();
  const [device] = useState(getDevice);
  const [hidden, setHidden] = useState(() => navigator.standalone || window.matchMedia("(display-mode: standalone)").matches || !shouldShowAgain());
  const [deferred, setDeferred] = useState(null);
  const [pending, setPending] = useState(false);
  const help = useRef(null);

  const dismiss = () => {
    try {
      localStorage.setItem("maqueti_install_dismissed_at", String(Date.now()));
    } catch {}
    setHidden(true);
    setDeferred(null);
  };

  useEffect(() => {
    if (hidden) return;
    // Keep this listener mounted when the user leaves Inicio. The event is single-use.
    const onBeforeInstall = event => {
      event.preventDefault();
      setDeferred(event);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", dismiss);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", dismiss);
    };
  }, [hidden]);

  const install = async () => {
    if (pending) return;
    if (!deferred) {
      help.current.showModal();
      return;
    }
    setPending(true);
    setDeferred(null);
    try {
      const result = await deferred.prompt();
      const choice = result ?? await deferred.userChoice;
      if (choice?.outcome === "accepted") dismiss();
    } catch {
      help.current?.showModal();
    } finally {
      setPending(false);
    }
  };

  if (hidden || pathname !== "/" || (!device && !deferred && !pending)) return null;
  const destination = device || "este equipo";
  return (
    <>
      <section className="market-width install-banner install-banner-inline" aria-label="Instalar MAQUETI">
        <img src="/pwa-192.png" alt="" width="44" height="44" />
        <div className="install-banner-content">
          <div className="install-banner-title">MAQUETI para {destination}</div>
          <div className="install-banner-subtitle">{device ? "En tu pantalla de inicio" : "Acceso desde el escritorio"}</div>
        </div>
        <button className="install-btn market-primary" type="button" onClick={install} disabled={pending}
          aria-label={"Instalar MAQUETI en " + destination} aria-haspopup={!deferred ? "dialog" : undefined}>
          <Download size={17} aria-hidden="true"/>Instalar
        </button>
        <button className="install-close icon-action" type="button" onClick={dismiss} aria-label="Ocultar instalación" title="Ocultar instalación">
          <X size={18}/>
        </button>
      </section>
      <dialog ref={help} className="market-dialog install-help" aria-labelledby="install-title"
        onClick={event => { if (event.target === help.current) help.current.close(); }}>
        <div>
          <div className="market-heading">
            <h2 id="install-title">Instalar en {destination}</h2>
            <button type="button" className="icon-action" onClick={() => help.current.close()} aria-label="Cerrar"><X size={20}/></button>
          </div>
          <InstallSteps device={device}/>
          <button type="button" className="market-primary" onClick={() => help.current.close()}>Entendido</button>
        </div>
      </dialog>
    </>
  );
}
