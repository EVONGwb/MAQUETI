import {MuniPayment} from "../components/Muni";
import {muniAvailable} from "../services/api";
import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { fetchMyPromotions, fetchPromotionConfig, requestProductPromotion } from "../services/api";
import {Editor} from "../components/Editor";
import {ItemChoice} from "../components/ShopEditor";
import { zones, rateLabel } from "../services/promotions";

const names=Object.fromEntries(Object.entries(zones).map(([id,[label]])=>[id,label]));
const states={pending_review:"En revisión",approved:"Aprobada",active:"Activa",paused:"En pausa",rejected:"Rechazada",canceled:"Cancelada",expired:"Finalizada"};
const current=p=>p.endsAt && p.endsAt<=Date.now() && !["rejected","canceled"].includes(p.status)?"expired":p.status;
const hoursLabel = (h) => {
  const n = Number(h);
  if (!Number.isFinite(n) || !n) return "";
  if (n % 24 === 0) {
    const d = n / 24;
    return d === 1 ? "1 día" : `${d} días`;
  }
  return `${n}h`;
};

export default function PromoteProductPage({ token, myProducts }) {
  const navigate = useNavigate();
  const location = useLocation();
  const params = new URLSearchParams(location.search || "");
  const defaultProductId = params.get("productId") || "";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [config, setConfig] = useState(null);
  const [muni,setMuni]=useState(false);
  const [promos, setPromos] = useState([]);
  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const [cfg, mine, enabled] = await Promise.all([fetchPromotionConfig(), fetchMyPromotions(token),muniAvailable()]);
      setMuni(enabled);
      setConfig(cfg || null);
      setPromos(Array.isArray(mine?.promotions) ? mine.promotions : []);
    } catch (e) {
      setError(e?.message || "No se pudo cargar promociones");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [token]);

  async function submit(product,promotionType){
    await requestProductPromotion(token,{
      productId:product.id,promotionType,quote:config.pricing[promotionType],
      category:promotionType==="category" ? product.category || "Otros" : undefined
    });
    navigate("/promote?history=1&sent=1",{replace:true});
    await load();
  }
  if(!token || loading || error)return <div className="empty-state">{!token?"Inicia sesión":error || "Cargando…"}</div>;
  return (<div className="view-container">
    {params.has("history") ? <>
      {params.has("sent") && <p role="status">Solicitud enviada. No se ha realizado ningún cobro.</p>}
      <button className="pf-mini" onClick={()=>navigate("/profile")}>Volver al perfil</button>
    </> : config?.enabled===false ? <p>Promociones no disponibles.</p> :
      <PromotionEditor products={(myProducts || []).filter(item=>item.status==="published" && (item.stock??1)>0 && !promos.some(p=>String(p.productId)===String(item.id) && ["pending_review","approved","paused","active"].includes(current(p))))} config={config} initialId={defaultProductId} close={()=>navigate("/profile")} save={submit}/>}
      <div className="store-block" style={{ marginTop: 18 }}>
        <div className="store-block-head">
          <h3>Mis promociones</h3>
          <p>Estado de tus solicitudes.</p>
        </div>
        <div className="inventory-list" style={{ marginTop: 10 }}>
          {promos.map((p) => (
            <div key={p.id} className="inventory-item" style={{ alignItems: "flex-start" }}>
              <div className="inv-info">
                <h4>{myProducts?.find(item=>String(item.id)===String(p.productId))?.title || "Anuncio #"+p.productId}</h4>
                <strong>{states[current(p)]} · {names[p.promotionType]}</strong>
                <p>#{p.id} · {hoursLabel(p.durationHours)} · {rateLabel(p)}</p>
                {p.response && <p>Equipo MAQUETI: {p.response}</p>}
                {p.endsAt && <p>Fin: {new Date(p.endsAt).toLocaleString("es-ES")}</p>}
                {current(p)==="approved" && (p.priceCents>0 ?
                  (p.muni || (muni && p.currency==="xaf")) ? <MuniPayment p={p} refresh={load}/> :
                  <a href={"mailto:soporte@maqueti.es?subject=Promocion%20"+p.id}>Consultar disponibilidad y pago con MAQUETI</a> : <p>Pendiente de activación gratuita</p>)}
              </div>
            </div>
          ))}
          {!promos.length ? <div className="empty-state">Aún no tienes promociones.</div> : null}
        </div>
      </div>
    </div>
  );
}

export function PromotionEditor({products,config,initialId,close,save,demo}){
  const [id,select]=useState(initialId);
  const [type,choose]=useState("home");
  const product=products.find(p=>String(p.id)===String(id));
  const pricing=config?.pricing || {};
  function validate(step){
    if(!product)throw Error("Elige un anuncio.");
    if(step && (!pricing[type] || config.limits?.[type]===0))throw Error("Elige una promoción disponible.");
  }
  return <Editor title="Destacar anuncio" labels={["Anuncio","Ubicación","Resumen"]} {...{close,demo,validate}}
    save={()=>save(product,type)} action="Solicitar revisión">
    {(step,go)=><>
      {!products.length && <p>No tienes anuncios para destacar.</p>}
      {(step?[product].filter(Boolean):products).map(p=><ItemChoice key={p.id} product={p} selected={p===product} onClick={()=>step?go(0):select(p.id)}/>)}
      {!!step && Object.entries(names).map(([key,name])=>{
        const plan=pricing[key];
        if(!plan || config.limits?.[key]===0 || (step===2 && key!==type))return null;
        return <button className="mq-choice" key={key} aria-pressed={type===key} onClick={()=>step===2?go(1):choose(key)}>
          <span>{key==="category" ? product?.category || name : name}
            <small>{zones[key][1]}</small>
            <small>{hoursLabel(plan.durationHours)}</small>
          </span><strong>{rateLabel(plan)}</strong>
        </button>;
      })}
      {step===2 && <p><strong>Primero revisamos tu anuncio.</strong> Consulta la respuesta en Perfil › Mis promociones. No hay cobro automático. El plazo comienza al activar la promoción y sigue durante las pausas. Editar el contenido requiere otra revisión.</p>}
    </>}
  </Editor>;
}

