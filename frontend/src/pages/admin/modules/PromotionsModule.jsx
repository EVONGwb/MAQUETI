import {useList,Pager,Back,Status} from "../AdminList";
import React, { useEffect, useMemo, useState } from "react";
import { adminFetchPromotions, adminGetPromotionConfig, adminPatchPromotion, adminPatchPromotionConfig } from "../../../services/api.js";
import { priceLabel } from "../../../services/format.js";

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
      const [list, cfg] = await Promise.all([
        adminFetchPromotions(token, {...request.options, status: statusFilter || undefined, promotionType: typeFilter || undefined }),
        adminGetPromotionConfig(token),
      ]);
      if(!request.receive(list))return;
      setSelectedId(null);
      setPromotions(Array.isArray(list?.promotions) ? list.promotions : []);
      setConfig(old=>old??cfg);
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
    setNotes(selected.notes || "");
  }, [selectedId]);

  const patchOne = async (action) => {
    if (!selected) return;
    setSaving(true);
    setError("");
    try {
      const res = await adminPatchPromotion(token, selected.id, { action, notes: notes || null });
      const updated = res?.promotion || null;
      if (updated) setPromotions((prev) => prev.map((x) => (String(x.id) === String(updated.id) ? updated : x)));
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
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ height: 44, borderRadius: 12, padding: "0 12px" }}>
              <option value="">Todos los estados</option>
              <option value="pending_review">En revisión</option>
              <option value="active">Activo</option>
              <option value="paused">En pausa</option>
              <option value="rejected">Rechazado</option>
              <option value="canceled">Cancelado</option>
            </select>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={{ height: 44, borderRadius: 12, padding: "0 12px" }}>
              <option value="">Todos los tipos</option>
              <option value="home">Inicio</option>
              <option value="category">Categoría</option>
              <option value="search">Buscador</option>
              <option value="boost">Impulso</option>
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
                  <td data-label="Producto">{p.productId}</td>
                  <td data-label="Usuario">{p.userId}</td>
                  <td data-label="Tipo">{p.promotionType}</td>
                  <td data-label="Precio">{priceLabel((Number(p.priceCents) || 0) / 100)}</td>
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
            <div className="admin-field">
              <div className="admin-label">Tipo</div>
              <div className="admin-value">{selected.promotionType}</div>
            </div>
            <div className="admin-field">
              <div className="admin-label">Duración</div>
              <div className="admin-value">{hoursLabel(selected.durationHours)}</div>
            </div>
            <div className="admin-field">
              <div className="admin-label">Precio</div>
              <div className="admin-value">{priceLabel((Number(selected.priceCents) || 0) / 100)}</div>
            </div>
            {selected.category ? (
              <div className="admin-field">
                <div className="admin-label">Categoría</div>
                <div className="admin-value">{selected.category}</div>
              </div>
            ) : null}
            <div className="admin-field">
              <div className="admin-label">Notas</div>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} style={{ minHeight: 120 }} />
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button className="primary-btn" type="button" disabled={saving} onClick={() => patchOne("approve")}>
                Aprobar
              </button>
              <button className="secondary-btn" type="button" disabled={saving} onClick={() => patchOne("pause")}>
                Pausar
              </button>
              <button className="secondary-btn" type="button" disabled={saving} onClick={() => patchOne("reject")}>
                Rechazar
              </button>
              <button className="logout-btn" type="button" disabled={saving} onClick={() => patchOne("cancel")}>
                Cancelar
              </button>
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
              <legend>{{home:"Inicio",category:"Categoría",search:"Buscador",boost:"Impulso"}[key]||key}</legend>
              <strong>{priceLabel(plan.priceCents/100)}</strong>
              <label>Precio (céntimos de euro)<input required type="number" min="0" value={plan.priceCents} onChange={e=>change(key,"priceCents",e.target.value)}/></label>
              <label>Horas<input required type="number" min="1" value={plan.durationHours} onChange={e=>change(key,"durationHours",e.target.value)}/></label>
              {config.limits?.[key]!=null && <label>Plazas<input required type="number" min="0" value={config.limits[key]} onChange={e=>change(key,"limit",e.target.value)}/></label>}
            </fieldset>)}
          <button className="primary-btn" type="submit" disabled={!config||saving||loading}>Guardar configuración</button>
          <span role="status">{notice}</span>
        </form>
      </section>
    </div>
  );
}

