import {useList,Pager,Back,Status} from "../AdminList";
import React, { useEffect, useMemo, useState } from "react";
import { adminCreateAd, adminDeleteAd, adminFetchAds, adminUpdateAd } from "../../../services/api.js";

import {Sponsor,validCreative,configured} from "../../../components/Advertising";

function check(draft){
  if(!draft.name.trim())throw Error("Indica el nombre de la campaña.");
  if(draft.status==="active" && (!validCreative(draft.creative) || draft.targeting || !["home","explore"].includes(draft.placement)))
    throw Error("Para activar, usa Inicio o Explorar, título y enlaces HTTPS válidos, sin segmentación.");
  return draft.creative;
}

export default function AdsModule({ token }) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [ads, setAds] = useState([]);
  const [selectedId, setSelectedId] = useState(null);

  const selected = useMemo(() => ads.find((a) => String(a.id) === String(selectedId)) || null, [ads, selectedId]);

  const emptyDraft = {
    name: "",
    status: "draft",
    placement: "home",
    targeting:null, creative:{},
  };
  const [draft, setDraft] = useState(emptyDraft);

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
      setSelectedId(null);
      setAds(Array.isArray(data?.ads) ? data.ads : []);
    } catch (e) {
      if(!request.current())return;
      setError(e?.message || "No se pudo cargar publicidad");
    } finally {
      if(request.current())setLoading(false);
    }
  };



  useEffect(() => {
    if (!selected) {setDraft(emptyDraft);return;}
    setDraft({
      name: selected.name || "",
      status: selected.status || "draft",
      placement: selected.placement || "home",
      targeting:selected.targeting, creative:selected.creative || {},
    });
  }, [selectedId]);

  const create = async () => {
    if (!token) return;
    setSaving(true);
    setError("");
    try {
      const payload = {
        name: String(draft.name || "").trim(),
        status: draft.status,
        placement: draft.placement,
        targeting: draft.targeting,
        creative: check(draft),
      };
      const res = await adminCreateAd(token, payload);
      const created = res?.ad || null;
      if (created) {
        setAds((prev) => [created, ...prev]);
        setSelectedId(created.id);
      }
    } catch (e) {
      setError(e?.message || "No se pudo crear");
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    setError("");
    try {
      const payload = {
        name: String(draft.name || "").trim(),
        status: draft.status,
        placement: draft.placement,
        targeting: draft.targeting,
        creative: check(draft),
      };
      const res = await adminUpdateAd(selected.id, token, payload);
      const updated = res?.ad || null;
      if (updated) setAds((prev) => prev.map((x) => (String(x.id) === String(updated.id) ? updated : x)));
    } catch (e) {
      setError(e?.message || "No se pudo guardar");
    } finally {
      setSaving(false);
    }
  };

  const removeOne = async () => {
    if (!selected) return;
    const ok = window.confirm("¿Eliminar esta campaña? Esta acción no se puede deshacer.");
    if (!ok) return;
    setSaving(true);
    setError("");
    try {
      await adminDeleteAd(selected.id, token);
      setAds((prev) => prev.filter((x) => String(x.id) !== String(selected.id)));
      setSelectedId(null);
    } catch (e) {
      setError(e?.message || "No se pudo eliminar");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-split" data-detail={!!selectedId}>
      <section className="admin-panel">
        <div className="admin-panel-head">
          <div className="admin-panel-title">Publicidad</div>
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
                <tr tabIndex={0} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.click()}} key={a.id} className={String(selectedId) === String(a.id) ? "active" : ""} onClick={() => setSelectedId(a.id)}>
                  <td data-label="ID">{a.id}</td>
                  <td data-label="Nombre">{a.name || "—"}</td>
                  <td data-label="Status"><Status value={a.status || "draft"}/></td>
                  <td data-label="Placement">{a.placement || "home"}</td>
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
      </section>
      <section className="admin-panel" ref={list.panel} tabIndex={-1}>
        {selectedId && <Back error={error} close={()=>setSelectedId(null)}/>}

        <div className="admin-panel-head">
          <div className="admin-panel-title">{selected ? "Editar campaña" : "Crear campaña"}</div>
        </div>

        <div className="admin-form">
          <div className="admin-field">
            <div className="admin-label">Nombre</div>
            <input value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} placeholder="Ej: Promo Home" />
          </div>
          <div className="admin-field">
            <div className="admin-label">Estado</div>
            <select value={draft.status} onChange={(e) => setDraft((d) => ({ ...d, status: e.target.value }))}>
              <option value="draft">Borrador</option>
              <option value="active">Activo</option>
              <option value="paused">En pausa</option>
              <option value="ended">Finalizada</option>
            </select>
          </div>
          <div className="admin-field">
            <div className="admin-label">Ubicación</div>
            <select value={draft.placement} onChange={(e) => setDraft((d) => ({ ...d, placement: e.target.value }))}>
              <option value="home">Inicio</option>
              <option value="explore">Explorar</option>
              {draft.placement==="store" && <option value="store">Tienda (anterior)</option>}
            </select>
          </div>
          {Object.entries({title:"Título público",href:"Destino · https:// o /product/…",imageUrl:"Imagen opcional · https://"}).map(([field,label])=>
            <label key={field} className="admin-field">{label}
              <input value={draft.creative[field] || ""} maxLength={field==="title"?90:2048}
                onChange={e=>setDraft({...draft,creative:{...draft.creative,[field]:e.target.value}})}/>
            </label>)}
          <Sponsor creative={draft.creative}/>
          <details><summary>Google AdSense · {configured?"Configurado":"Desactivado"}</summary>
            <p>Espacio al final del catálogo, solo sin campaña local y con consentimiento. Google gestiona la selección de anuncios.</p>
            <a href="https://adsense.google.com/" target="_blank" rel="noopener noreferrer">Abrir AdSense</a>
          </details>

          {!selected ? (
            <button className="primary-btn" type="button" disabled={saving} onClick={create}>
              {saving ? "Creando…" : "Crear"}
            </button>
          ) : (
            <>
              <button className="primary-btn" type="button" disabled={saving} onClick={save}>
                {saving ? "Guardando…" : "Guardar"}
              </button>
              <button className="logout-btn" type="button" disabled={saving} onClick={removeOne}>
                Eliminar
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

