import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { fetchMyPromotions, fetchPromotionConfig, requestProductPromotion } from "../services/api";
import {Editor} from "../components/Editor";
import {ItemChoice} from "../components/ShopEditor";
import { priceLabel } from "../services/format";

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
  const [promos, setPromos] = useState([]);
  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const [cfg, mine] = await Promise.all([fetchPromotionConfig(), fetchMyPromotions(token)]);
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
      productId:product.id,promotionType,
      category:promotionType==="category" ? product.category || "Otros" : undefined
    });
    navigate("/profile");
  }
  if(!token || loading || error)return <div className="empty-state">{!token?"Inicia sesión":error || "Cargando…"}</div>;
  return (<div className="view-container">
    {config?.enabled===false ? <p>Promociones no disponibles.</p> :
      <PromotionEditor products={myProducts || []} config={config} initialId={defaultProductId} close={()=>navigate("/profile")} save={submit}/>}
      <div className="store-block" style={{ marginTop: 18 }}>
        <div className="store-block-head">
          <h3>Mis promociones</h3>
          <p>Estado de tus solicitudes.</p>
        </div>
        <div className="inventory-list" style={{ marginTop: 10 }}>
          {promos.slice(0, 10).map((p) => (
            <div key={p.id} className="inventory-item" style={{ alignItems: "flex-start" }}>
              <div className="inv-info">
                <h4 style={{ marginBottom: 4 }}>{`#${p.id} · ${p.promotionType}`}</h4>
                <p style={{ margin: 0 }}>{`Producto ${p.productId} · ${p.status} · ${p.paymentStatus}`}</p>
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
  const names={home:"Inicio",category:"Categoría",search:"Buscador",boost:"Impulso temporal"};
  const pricing=config?.pricing || {};
  function validate(step){
    if(!product)throw Error("Elige un anuncio.");
    if(step && !pricing[type])throw Error("Elige una promoción disponible.");
  }
  return <Editor title="Destacar anuncio" labels={["Anuncio","Tipo","Resumen"]} {...{close,demo,validate}}
    save={()=>save(product,type)} action="Solicitar revisión">
    {(step,go)=><>
      {!products.length && <p>No tienes anuncios para destacar.</p>}
      {(step?[product].filter(Boolean):products).map(p=><ItemChoice key={p.id} product={p} selected={p===product} onClick={()=>step?go(0):select(p.id)}/>)}
      {!!step && Object.entries(names).map(([key,name])=>{
        const plan=pricing[key];
        if(!plan || (step===2 && key!==type))return null;
        return <button className="mq-choice" key={key} aria-pressed={type===key} onClick={()=>step===2?go(1):choose(key)}>
          <span>{name}<small>{hoursLabel(plan.durationHours)}</small></span>{priceLabel(plan.priceCents/100)}
        </button>;
      })}
      {step===2 && <p>La solicitud queda pendiente de aprobación. No se realizará ningún cobro ahora.</p>}
    </>}
  </Editor>;
}

