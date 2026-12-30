import {useList,Pager,Back,Status} from "../AdminList";
import React, { useEffect, useMemo, useState } from "react";
import { adminFetchStores, adminUpdateStore } from "../../../services/api.js";

export default function StoresModule({ token }) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [stores, setStores] = useState([]);
  const [selectedId, setSelectedId] = useState(null);

  const selected = useMemo(() => stores.find((s) => String(s.id) === String(selectedId)) || null, [stores, selectedId]);

  const [draft, setDraft] = useState({
    name: "",
    slug: "",
    status: "active",
    description: "",
    logoUrl: "",
    bannerUrl: "",
    themePrimary: "",
    themeAccent: "",
    themeBackground: "",
  });

  const list=useList([token,q,statusFilter],load,selectedId);
  async function load(next=1){
    const request=list.start(next);
    if (!token) {
      setError("Token requerido");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await adminFetchStores(token, {...request.options, q: q || undefined, status: statusFilter || undefined });
      if(!request.receive(data))return;
      setSelectedId(null);
      setStores(Array.isArray(data?.stores) ? data.stores : []);
    } catch (e) {
      if(!request.current())return;
      setError(e?.message || "No se pudo cargar tiendas");
    } finally {
      if(request.current())setLoading(false);
    }
  };



  useEffect(() => {
    if (!selected) return;
    setDraft({
      name: selected.name || "",
      slug: selected.slug || "",
      status: selected.status || "active",
      description: selected.description || "",
      logoUrl: selected.logoUrl || "",
      bannerUrl: selected.bannerUrl || "",
      themePrimary: selected.themePrimary || "#2563eb",
      themeAccent: selected.themeAccent || "#0f172a",
      themeBackground: selected.themeBackground || "#ffffff",
    });
  }, [selectedId]);

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    setError("");
    try {
      const payload = {
        status: draft.status,
        name: draft.name,
        description: draft.description,
        logoUrl: draft.logoUrl,
        bannerUrl: draft.bannerUrl,
        themePrimary: draft.themePrimary,
        themeAccent: draft.themeAccent,
        themeBackground: draft.themeBackground,
      };
      const res = await adminUpdateStore(selected.id, token, payload);
      const updated = res?.store || null;
      if (updated) setStores((prev) => prev.map((x) => (String(x.id) === String(updated.id) ? updated : x)));
    } catch (e) {
      setError(e?.message || "No se pudo guardar");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-split" data-detail={!!selectedId}>
      <section className="admin-panel">
        <div className="admin-panel-head">
          <div className="admin-panel-title">Tiendas</div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar (nombre/slug)" style={{ height: 44, borderRadius: 12, padding: "0 12px" }} />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ height: 44, borderRadius: 12, padding: "0 12px" }}>
              <option value="">Todos los estados</option>
              <option value="active">Activo</option>
              <option value="paused">En pausa</option>
              <option value="blocked">Bloqueado</option>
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
                <th>Identificador web</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {stores.map((s) => (
                <tr tabIndex={0} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.click()}} key={s.id} className={String(selectedId) === String(s.id) ? "active" : ""} onClick={() => setSelectedId(s.id)}>
                  <td data-label="ID">{s.id}</td>
                  <td data-label="Nombre">{s.name || "—"}</td>
                  <td data-label="Slug">{s.slug || "—"}</td>
                  <td data-label="Status"><Status value={s.status || "active"}/></td>
                </tr>
              ))}
              {!loading && stores.length === 0 ? (
                <tr>
                  <td colSpan={4} className="admin-muted">
                    No hay tiendas.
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
          <div className="admin-panel-title">Edición</div>
        </div>

        {!selected ? (
          <div className="admin-muted">Selecciona una tienda.</div>
        ) : (
          <div className="admin-form">
            <h3 className="mq-stage">Datos de la tienda</h3>
            <div className="admin-field">
              <div className="admin-label">Nombre</div>
              <input value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
            </div>
            <div className="admin-field">
              <div className="admin-label">Slug</div>
              <input value={draft.slug} disabled />
            </div>
            <div className="admin-field">
              <div className="admin-label">Estado</div>
              <select value={draft.status} onChange={(e) => setDraft((d) => ({ ...d, status: e.target.value }))}>
                <option value="active">Activo</option>
                <option value="paused">En pausa</option>
                <option value="blocked">Bloqueado</option>
              </select>
            </div>
            <div className="admin-field">
              <div className="admin-label">Descripción</div>
              <input value={draft.description} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} />
            </div>
            <h3 className="mq-stage">Imagen y estilo</h3>
            <div className="admin-field">
              <div className="admin-label">Logo URL</div>
              <input value={draft.logoUrl} onChange={(e) => setDraft((d) => ({ ...d, logoUrl: e.target.value }))} />
            </div>
            <div className="admin-field">
              <div className="admin-label">Banner URL</div>
              <input value={draft.bannerUrl} onChange={(e) => setDraft((d) => ({ ...d, bannerUrl: e.target.value }))} />
            </div>
            <div className="admin-field">
              <div className="admin-label">Color principal</div>
              <input value={draft.themePrimary} onChange={(e) => setDraft((d) => ({ ...d, themePrimary: e.target.value }))} />
            </div>
            <div className="admin-field">
              <div className="admin-label">Color secundario</div>
              <input value={draft.themeAccent} onChange={(e) => setDraft((d) => ({ ...d, themeAccent: e.target.value }))} />
            </div>
            <div className="admin-field">
              <div className="admin-label">Color de fondo</div>
              <input value={draft.themeBackground} onChange={(e) => setDraft((d) => ({ ...d, themeBackground: e.target.value }))} />
            </div>
            <button className="primary-btn" type="button" disabled={saving} onClick={save}>
              {saving ? "Guardando…" : "Guardar"}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

