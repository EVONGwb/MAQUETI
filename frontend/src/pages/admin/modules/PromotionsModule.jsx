import {MuniSettings,MuniPayment} from "../../../components/Muni";
import {muniAvailable,muniSummary} from "../../../services/api";
import {useList,Pager,Back,Status} from "../AdminList";
import React, { useEffect, useMemo, useState } from "react";
import { adminFetchPromotions, adminGetPromotionConfig, adminPatchPromotion, adminPatchPromotionConfig } from "../../../services/api.js";
import {rateLabel,rateFcfa,zones} from "../../../services/promotions";

const hoursLabel = (h) => {
  const n = Number(h);
  if (!Number.isFinite(n) || !n) return "—";
  if (n % 24 === 0) {
    const d = n / 24;
    return d === 1 ? "1 día" : `${d} días`;
  }
  return `${n}h`;
};

export default function PromotionsModule({ token }) {
  const [summary,setSummary]=useState(null);
  const [muni,setMuni]=useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState(new URLSearchParams(location.search).get("status")==="pending_review"?"pending_review":"");
  const [typeFilter, setTypeFilter] = useState("");
  const [promotions, setPromotions] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [notes, setNotes] = useState("");

  const [config, setConfig] = useState(null);
  const [notice,notify]=useState("");
  const selected = useMemo(() => promotions.find((p) => String(p.id) === String(selectedId)) || null, [promotions, selectedId]);

  const list=useList([token,statusFilter,typeFilter],load,selectedId);
  async function load(next=1){
    const request=list.start(next);
    if (!token) {
      setError("Token requerido");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [list, cfg, enabled, totals] = await Promise.all([
        adminFetchPromotions(token, {...request.options, status: statusFilter || undefined, promotionType: typeFilter || undefined }),
        adminGetPromotionConfig(token),muniAvailable(),muniSummary(),
      ]);
      if(!request.receive(list))return;
      setMuni(enabled);
      setSummary(totals);
      setSelectedId(null);
      setPromotions(Array.isArray(list?.promotions) ? list.promotions : []);
      setConfig(old=>old??{
        limits:{boost:3,...cfg.limits},
        pricing:Object.fromEntries(Object.entries(cfg.pricing).map(([key,plan])=>
          [key,{...plan,priceCents:rateFcfa(plan),currency:"xaf"}]))
      });
    } catch (e) {
      if(!request.current())return;
      setError(e?.message || "No se pudo cargar promociones");
    } finally {
      if(request.current())setLoading(false);
    }
  };



  useEffect(() => {
    if (!selected) {
      setNotes("");
      return;
    }
    setNotes("");
  }, [selectedId]);

  const patchOne = async (action) => {
    if (!selected || saving) return;
    if (action === "activate" && selected.priceCents>0) {
      const amount = rateLabel(selected);
      if (!window.confirm("¿Has verificado el pago de " + amount + " para el producto " + selected.productId + "? Se marcará como pagado y se activará la promoción. Esta acción no cobra al cliente.")) return;
    }
    setSaving(true);
    setError("");
    try {
      await adminPatchPromotion(token, selected.id, { action, version:selected.version, notes: notes.trim() || null });
      await load(list.page);
    } catch (e) {
      setError(e?.message || "No se pudo actualizar");
    } finally {
      setSaving(false);
    }
  };

  const saveConfig = async () => {
    if (!token) return;
    setSaving(true);
    setError("");
    try {
      await adminPatchPromotionConfig(token, config);
      notify("Configuración guardada.");
    } catch (e) {
      setError(e?.message || "No se pudo guardar configuración");
    } finally {
      setSaving(false);
    }
  };

  const pricing = config?.pricing || {};
  function change(key,field,raw){
    notify("");
    const value=raw===""?"":Number(raw);
    setConfig(prev=>field==="limit"?{...prev,limits:{...prev.limits,[key]:value}}:
      {...prev,pricing:{...prev.pricing,[key]:{...prev.pricing[key],[field]:value}}});
  }

  return (
    <div className="admin-split" data-detail={!!selectedId}>
      <section className="admin-panel">
        <div className="admin-panel-head">
          <div className="admin-panel-title">Promociones</div>
          {summary && <div>Ingresos verificados este mes: <strong>{Number(summary.month).toLocaleString("es-GQ")} FCFA</strong>
            <button type="button" onClick={()=>setStatusFilter("reported")}>Pagos por verificar ({summary.pending})</button></div>}
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ height: 44, borderRadius: 12, padding: "0 12px" }}>
              <option value="">Todos los estados</option>
              <option value="pending_review">En revisión</option>
              <option value="reported">Pagos por verificar</option>
              <option value="approved">Aprobada</option>
              <option value="active">Activo</option>
              <option value="expired">Finalizada</option>
              <option value="paused">En pausa</option>
              <option value="rejected">Rechazado</option>
              <option value="canceled">Cancelado</option>
            </select>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={{ height: 44, borderRadius: 12, padding: "0 12px" }}>
              <option value="">Todos los tipos</option>
              <option value="home">Inicio</option>
              <option value="category">Categoría</option>
              <option value="search">Búsqueda</option>
              <option value="boost">Explorar</option>
            </select>
            <button className="secondary-btn" type="button" disabled={loading || !token} onClick={()=>load(list.page)}>
              Recargar
            </button>
          </div>
        </div>

        {error ? <div className="admin-error">{error}</div> : null}
        {loading ? <div className="admin-muted">Cargando…</div> : null}

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Producto</th>
                <th>Usuario</th>
                <th>Tipo</th>
                <th>Precio</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {promotions.map((p) => (
                <tr tabIndex={0} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.click()}} key={p.id} className={String(selectedId) === String(p.id) ? "active" : ""} onClick={() => setSelectedId(p.id)}>
                  <td data-label="ID">{p.id}</td>
                  <td data-label="Producto">{p.product?.title || p.productId}</td>
                  <td data-label="Usuario">{p.userId}</td>
                  <td data-label="Tipo"><Status value={p.promotionType}/></td>
                  <td data-label="Precio">{rateLabel(p)}</td>
                  <td data-label="Estado"><Status value={p.status}/></td>
                </tr>
              ))}
              {!loading && promotions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="admin-muted">
                    No hay promociones.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <Pager list={list} busy={loading||saving}/>
      </section>
      <section className="admin-panel" ref={list.panel} tabIndex={-1}>
        {selectedId && <Back error={error} close={()=>setSelectedId(null)}/>}

        <div className="admin-panel-head">
          <div className="admin-panel-title">Detalle</div>
        </div>

        {!selected ? (
          <div className="admin-muted">Selecciona una promoción.</div>
        ) : (
          <div className="admin-form">
            <a href={"/product/"+selected.productId} target="_blank" rel="noopener noreferrer">
              {selected.product?.image_url && <img src={selected.product.image_url} width="72" height="72" style={{objectFit:"cover",verticalAlign:"middle",marginRight:12}} alt=""/>}
              Revisar anuncio: {selected.product?.title || selected.productId}
            </a>
            <Status value={selected.status}/>
            {selected.endsAt && <span>Fin: {new Date(selected.endsAt).toLocaleString("es-ES")}</span>}
            {selected.response && <p>{selected.response}</p>}
            <div className="admin-field">
              <div className="admin-label">Tipo</div>
              <div className="admin-value"><Status value={selected.promotionType}/></div>
            </div>
            <div className="admin-field">
              <div className="admin-label">Duración</div>
              <div className="admin-value">{hoursLabel(selected.durationHours)}</div>
            </div>
            <div className="admin-field">
              <div className="admin-label">Precio</div>
              <div className="admin-value">{rateLabel(selected)}</div>
            </div>
            {selected.category ? (
              <div className="admin-field">
                <div className="admin-label">Categoría</div>
                <div className="admin-value">{selected.category}</div>
              </div>
            ) : null}
            <div className="admin-field">
              <div className="admin-label">Mensaje al vendedor · obligatorio al rechazar</div>
              <textarea maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} style={{ minHeight: 120 }} />
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {selected.muni && <MuniPayment key={selected.id} p={selected} notes={notes} admin refresh={()=>load(list.page)}/>}
              {Object.entries({
                pending_review:{approve:"Aprobar contenido",reject:"Rechazar"},
                approved:selected.muni?.state==="reported"?{}:selected.muni||(muni&&selected.currency==="xaf"&&selected.priceCents>0)?{cancel:"Cancelar"}:{activate:selected.priceCents>0?"Confirmar pago y activar":"Activar gratis",cancel:"Cancelar"},
                active:{pause:"Pausar",cancel:"Cancelar"},
                paused:{resume:"Reanudar sin ampliar plazo",cancel:"Cancelar"}
              }[selected.status] || {}).map(([action,label],i)=>
                <button key={action} className={i?"secondary-btn":"primary-btn"} type="button"
                  disabled={saving || (action==="reject" && !notes.trim())}
                  onClick={()=>patchOne(action)}>{label}</button>)}
            </div>
          </div>
        )}
      </section>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <div className="admin-panel-title">Tarifas y límites</div>
        </div>

        <form className="admin-form" onSubmit={event=>{event.preventDefault();saveConfig()}}>
          {Object.entries(pricing).map(([key,plan])=>
            <fieldset className="rate" key={key}>
              <legend>{{home:"Inicio",category:"Categoría",search:"Buscador",boost:"Explorar"}[key]||key}</legend>
              <p>{zones[key]?.[1]}</p><strong>{rateLabel(plan)}</strong>
              <label>Precio (FCFA)<input required type="number" min="0" value={plan.priceCents} onChange={e=>change(key,"priceCents",e.target.value)}/></label>
              <label>Horas<input required type="number" min="1" value={plan.durationHours} onChange={e=>change(key,"durationHours",e.target.value)}/></label>
              {config.limits?.[key]!=null && <label>Plazas por zona<input required type="number" min="0" max="3" value={config.limits[key]} onChange={e=>change(key,"limit",e.target.value)}/></label>}
            </fieldset>)}
          <button className="primary-btn" type="submit" disabled={!config||saving||loading}>Guardar configuración</button>
          <span role="status">{notice}</span>
        </form>
      </section>
      <MuniSettings onSaved={setMuni}/>
    </div>
  );
}

