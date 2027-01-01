import React,{useEffect,useState} from "react";
import {Copy} from "lucide-react";
import {muniSettings,muniAction} from "../services/api";
import {rateLabel} from "../services/promotions";
import "./muni.css";

export function MuniSettings({onSaved}){
  const [config,set]=useState(null);
  const [message,tell]=useState("");
  const [busy,lock]=useState(false);
  useEffect(()=>{muniSettings().then(set).catch(e=>tell(e.message));},[]);
  const change=patch=>{set({...config,...patch});tell("");};
  async function save(e){
    e.preventDefault();
    if(config.enabled && !window.confirm("¿Mostrar este destino de pago en las nuevas reservas? Comprueba el número y el beneficiario."))return;
    lock(true);
    try{set(await muniSettings({...config,beneficiary:config.beneficiary.trim()}));onSaved(config.enabled);tell("Configuración guardada.");}
    catch(err){tell(err.message);}finally{lock(false);}
  }
  return <section className="admin-panel">
    <h3>Muni Dinero · Pago manual</h3>
    {config && <form className="muni" onSubmit={save}>
      <label>Número receptor (+240)<input type="tel" inputMode="numeric" pattern="[0-9]{9}" placeholder="9 cifras" required={config.enabled} value={config.phone} onChange={e=>change({phone:e.target.value.replace(/\D/g,"")})}/></label>
      <label>Beneficiario<input required={config.enabled} maxLength={90} value={config.beneficiary} onChange={e=>change({beneficiary:e.target.value})}/></label>
      <label>Reserva en minutos<input required type="number" min="5" max="1440" value={config.minutes} onChange={e=>change({minutes:e.target.value===""?"":Number(e.target.value)})}/></label>
      <label><input type="checkbox" checked={config.enabled} onChange={e=>change({enabled:e.target.checked})}/> Permitir nuevas reservas</label>
      <small>Los cambios no modifican las reservas existentes.</small>
      <button disabled={busy || (config.enabled&&!config.beneficiary.trim())}>Guardar Muni Dinero</button>
    </form>}
    <p role="status">{message}</p>
  </section>;
}

export function MuniPayment({p,admin=false,refresh,notes,demo=false}){
  const m=p.muni;
  const [message,tell]=useState("");
  const [busy,lock]=useState(false);
  const [now,tick]=useState(Date.now);
  useEffect(()=>{
    if(m?.state!=="reserved")return;
    const timer=setInterval(()=>tick(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[m?.state]);
  const expired=m && Date.parse(m.expires_at)<=now;
  async function run(action,fields){
    if(demo)return tell("Simulación local. No se ha enviado nada.");
    lock(true);tell("");
    try{await muniAction(p,action,fields);await refresh();}
    catch(e){tell(e.message);}finally{lock(false);}
  }
  function submit(e){
    e.preventDefault();
    const fields=Object.fromEntries(new FormData(e.currentTarget));
    if(admin){
      fields.p_amount=Number(fields.p_amount);
      if(!window.confirm("¿Has comprobado en la cuenta receptora el ingreso de "+rateLabel(p)+" para "+m.reference+"? Esto activará el anuncio."))return;
    }
    run(admin?"verify":"report",fields);
  }
  function copy(value){
    return <button type="button" aria-label={"Copiar "+value} title="Copiar" onClick={async()=>{
      try{await navigator.clipboard.writeText(value);tell("Copiado.");}catch{tell("Copia manualmente el valor.");}
    }}><Copy size={16}/></button>;
  }
  const reserved=m?.state==="reserved";
  return <div className="muni">
    <strong>Muni Dinero · {rateLabel(p)}</strong>
    {!m && !admin && <button disabled={busy} onClick={()=>run("reserve")}>Reservar plaza y ver datos de pago</button>}
    {m && <>
      <div>Referencia MAQUETI <b>{m.reference}</b> {copy(m.reference)}</div>
      {(admin || (reserved&&!expired)) && <div>{m.beneficiary} · +240 {m.receiver} {copy(m.receiver)}</div>}
      {reserved && (expired ? <>
        <small>Reserva vencida. Si ya pagaste, comunícalo sin repetir el envío.</small>
        {!admin && <button disabled={busy} onClick={()=>run("reserve")}>No he pagado · Renovar reserva</button>}
      </> : <small>Plaza reservada hasta {new Date(m.expires_at).toLocaleString("es-ES")}. { !admin && "Comprueba el beneficiario antes de enviar el dinero."}</small>)}
      {m.state==="reported" && <strong>Ingreso comunicado · Pendiente de verificación</strong>}
      {m.state==="verified" && <strong>Verificado · {new Date(m.verified_at).toLocaleString("es-ES")}</strong>}
      {m.feedback && <p>{m.feedback} No vuelvas a pagar.</p>}
      {admin && m.sender && <p>Remitente: +240 {m.sender} · Operación: {m.operation} · Aviso: {new Date(m.reported_at).toLocaleString("es-ES")}</p>}
      {p.status==="approved" && (admin?m.state==="reported":reserved||m.state==="correction") &&
        <form onSubmit={submit}>
          <strong>{admin?"Contrastar con el ingreso recibido":"Ya he pagado"}</strong>
          <label>Teléfono del remitente (+240)<input name="p_phone" type="tel" inputMode="numeric" required pattern="[0-9]{9}" placeholder="9 cifras"/></label>
          <label>Referencia de operación Muni Dinero<input name="p_operation" required minLength={3} maxLength={64} autoComplete="off"/></label>
          {admin && <label>Importe recibido (FCFA)<input name="p_amount" type="number" min="1" required/></label>}
          <small>{admin?"Verifica el movimiento en la cuenta del negocio. Un aviso no demuestra el pago.":"No escribas tu PIN, códigos de autorización ni el mensaje completo."}</small>
          <button disabled={busy}>{admin?"Verificar ingreso y activar":"Enviar para verificar"}</button>
          {admin && <button type="button" disabled={busy} onClick={()=>run("correct",{p_reason:notes})}>Solicitar corrección con el mensaje al vendedor</button>}
        </form>}
    </>}
    {message && <span role="status">{message}</span>}
  </div>;
}
