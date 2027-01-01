import {useList,Pager,Status} from "../AdminList";
import React, { useMemo, useState, useEffect, useRef } from "react";
import { cleanCampaignImages, adminCreateAd, adminDeleteAd, adminFetchAds, adminUpdateAd } from "../../../services/api.js";

import {configured} from "../../../components/Advertising";

import CampaignEditor from "./CampaignEditor";

export default function AdsModule({ token }) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [ads, setAds] = useState([]);
  const [selectedId, setSelectedId] = useState(null);

  const selected = useMemo(() => ads.find((a) => String(a.id) === String(selectedId)) || null, [ads, selectedId]);

  const [notice,notify]=useState("");
  const [pending,setPending]=useState(false);
  const cleanup=useRef(Promise.resolve());
  function retry(){
    cleanup.current=cleanup.current.then(cleanCampaignImages).then(()=>setPending(false),()=>setPending(true));
    return cleanup.current;
  }
  useEffect(()=>{if(token)retry();},[token]);
  const list=useList([token,statusFilter],load,selectedId);
  async function load(next=1){
    const request=list.start(next);
    if (!token) {
      setError("Token requerido");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await adminFetchAds(token, {...request.options, status: statusFilter || undefined });
      if(!request.receive(data))return;
      setAds(Array.isArray(data?.ads) ? data.ads : []);
    } catch (e) {
      if(!request.current())return;
      setError(e?.message || "No se pudo cargar publicidad");
    } finally {
      if(request.current())setLoading(false);
    }
  };



  async function save(payload){
    if(saving || !token)return;
    setSaving(true);
    setError("");
    try{
      if(selected)await adminUpdateAd(selected.id,token,payload);
      else await adminCreateAd(token,payload);
      notify(payload.status==="draft"?"Borrador guardado.":payload.status==="active" && payload.startsAt>Date.now()?"Campaña programada.":"Campaña guardada.");
      setSelectedId(null);
      if(statusFilter && statusFilter!==payload.status)setStatusFilter("");
      else await load(selected?list.page:1);
    }catch(e){setError(e.message||"No se pudo guardar la campaña.");}
    finally{setSaving(false);}
  }

  const removeOne = async () => {
    if (!selected) return;
    const ok = window.confirm("¿Eliminar esta campaña y su foto si no se comparte con otra campaña? Esta acción no se puede deshacer.");
    if (!ok) return;
    setSaving(true);
    setError("");
    try {
      await adminDeleteAd(selected.id, token);
      await retry();
      setSelectedId(null);
      notify("Campaña eliminada.");
      await load(ads.length===1?Math.max(1,list.page-1):list.page);
    } catch (e) {
      setError(e?.message || "No se pudo eliminar");
    } finally {
      setSaving(false);
    }
  };

  if(selectedId)return <div ref={list.panel} tabIndex={-1}>
    <CampaignEditor initial={selected} save={save} saving={saving} error={error} remove={removeOne}
      close={()=>{setSelectedId(null);setError("");}}/>
  </div>;
  return (
    <div className="admin-split" data-detail="false">
      <section className="admin-panel">
        <div className="admin-panel-head">
          <div className="admin-panel-title">Publicidad</div>
          <button className="primary-btn" disabled={saving||loading} onClick={()=>{notify("");setError("");setSelectedId("new");}}>Crear campaña</button>
          {notice && <span role="status">{notice}</span>}
          {pending && <div role="alert">Limpieza de imágenes pendiente. <button className="secondary-btn" onClick={retry}>Reintentar</button></div>}
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ height: 44, borderRadius: 12, padding: "0 12px" }}>
              <option value="">Todos los estados</option>
              <option value="draft">Borrador</option>
              <option value="active">Activo</option>
              <option value="paused">En pausa</option>
              <option value="ended">Finalizada</option>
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
                <th>Nombre</th>
                <th>Estado</th>
                <th>Ubicación</th>
              </tr>
            </thead>
            <tbody>
              {ads.map((a) => (
                <tr tabIndex={0} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.click()}} key={a.id} className={String(selectedId) === String(a.id) ? "active" : ""} onClick={() => {notify("");setError("");setSelectedId(a.id)}}>
                  <td data-label="ID">{a.id}</td>
                  <td data-label="Nombre">{a.name || "—"}</td>
                  <td data-label="Estado">{a.status==="active" && a.endsAt && a.endsAt<=Date.now()?"Finalizada":a.status==="active" && a.startsAt>Date.now()?"Programada":a.status==="ended"?"Finalizada":<Status value={a.status || "draft"}/>}</td>
                  <td data-label="Ubicación">{{home:"Inicio",explore:"Explorar",store:"Tienda"}[a.placement] || "Inicio"}</td>
                </tr>
              ))}
              {!loading && ads.length === 0 ? (
                <tr>
                  <td colSpan={4} className="admin-muted">
                    No hay campañas.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <Pager list={list} busy={loading||saving}/>
          <details><summary>Google AdSense · {configured?"Configurado":"Desactivado"}</summary>
            <p>Espacio al final del catálogo, solo sin campaña local y con consentimiento. Google gestiona la selección de anuncios.</p>
            <a href="https://adsense.google.com/" target="_blank" rel="noopener noreferrer">Abrir AdSense</a>
          </details>

      </section>
    </div>
  );
}

