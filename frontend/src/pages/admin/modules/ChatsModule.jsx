import {useList,Pager,Back,Status} from "../AdminList";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { mergeMessages } from "../../../services/messages.js";
import { adminFetchChatMessages, adminFetchChats, adminUpdateChat } from "../../../services/api.js";

const fmtDate = (ms) => {
  const n = Number(ms);
  if (!Number.isFinite(n) || !n) return "—";
  return new Date(n).toLocaleString();
};

export default function ChatsModule({ token }) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [chats, setChats] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const request = useRef(0);

  const selected = useMemo(() => chats.find((c) => String(c.id) === String(selectedId)) || null, [chats, selectedId]);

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
      const data = await adminFetchChats(token, {...request.options, status: statusFilter || undefined });
      if(!request.receive(data))return;
      setSelectedId(null);
      setChats(Array.isArray(data?.chats) ? data.chats : []);
    } catch (e) {
      if(!request.current())return;
      setError(e?.message || "No se pudo cargar chats");
    } finally {
      if(request.current())setLoading(false);
    }
  };

  const loadMessages = async (id, before) => {
    if (!token) return;
    const version = ++request.current;
    setError("");
    try {
      const data = await adminFetchChatMessages(id, token, before);
      if (request.current !== version) return;
      if(!Array.isArray(data?.messages))throw Error("No se pudieron leer los mensajes. Vuelve a intentarlo.");
      setMessages(current => before ? mergeMessages(current, data.messages) : data.messages);
      setHasMore(data.hasMore);
    } catch (e) {
      if (request.current !== version) return;
      setError(e?.message || "No se pudo cargar mensajes");
    }
  };



  useEffect(() => {
    setMessages([]);
    setHasMore(false);
    if (selectedId) loadMessages(selectedId);
    return () => { ++request.current; };
  }, [selectedId, token]);

  const setStatus = async (nextStatus) => {
    if (!selected) return;
    setSaving(true);
    setError("");
    try {
      const res = await adminUpdateChat(selected.id, token, { status: nextStatus });
      const updated = res?.chat || null;
      if (updated) setChats((prev) => prev.map((x) => (String(x.id) === String(updated.id) ? updated : x)));
    } catch (e) {
      setError(e?.message || "No se pudo actualizar chat");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-split" data-detail={!!selectedId}>
      <section className="admin-panel">
        <div className="admin-panel-head">
          <div className="admin-panel-title">Chats</div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ height: 44, borderRadius: 12, padding: "0 12px" }}>
              <option value="">Todos los estados</option>
              <option value="open">Abierto</option>
              <option value="archived">Archivado</option>
              <option value="closed">Cerrado</option>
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
                <th>Comprador</th>
                <th>Vendedor</th>
                <th>Estado</th>
                <th>Último</th>
              </tr>
            </thead>
            <tbody>
              {chats.map((c) => (
                <tr tabIndex={0} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.click()}} key={c.id} className={String(selectedId) === String(c.id) ? "active" : ""} onClick={() => setSelectedId(c.id)}>
                  <td data-label="ID">{c.id}</td>
                  <td data-label="Producto">{c.productId}</td>
                  <td data-label="Comprador">{c.buyerId}</td>
                  <td data-label="Vendedor">{c.sellerId}</td>
                  <td data-label="Status"><Status value={c.status || "open"}/></td>
                  <td data-label="Último">{fmtDate(c.lastMessageAt)}</td>
                </tr>
              ))}
              {!loading && chats.length === 0 ? (
                <tr>
                  <td colSpan={6} className="admin-muted">
                    No hay chats.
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
          <div className="admin-panel-title">Conversación</div>
          {selected ? (
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <button className="secondary-btn" type="button" disabled={saving} onClick={() => setStatus("open")}>
                Abrir
              </button>
              <button className="secondary-btn" type="button" disabled={saving} onClick={() => setStatus("archived")}>
                Archivar
              </button>
              <button className="logout-btn" type="button" disabled={saving} onClick={() => setStatus("closed")}>
                Cerrar
              </button>
            </div>
          ) : null}
        </div>

        {!selected ? (
          <div className="admin-muted">Selecciona un chat.</div>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            <div className="admin-muted">{`Producto ${selected.productId} · Buyer ${selected.buyerId} · Seller ${selected.sellerId}`}</div>
            <button className="secondary-btn" type="button" onClick={() => loadMessages(selected.id)}>
              Recargar mensajes
            </button>
            <div style={{ display: "grid", gap: 8 }}>
              {hasMore && <button className="secondary-btn" type="button" onClick={() => loadMessages(selected.id, messages[0])}>Mensajes anteriores</button>}
              {messages.map((m) => (
                <div key={m.id} style={{ borderRadius: 14, padding: 10, border: "1px solid rgba(255, 255, 255, 0.08)", background: "#edf4ff" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 12, color: "#455e7a" }}>
                    <span>{`Sender: ${m.senderId}`}</span>
                    <span>{fmtDate(m.createdAt)}</span>
                  </div>
                  <div style={{ marginTop: 6, whiteSpace: "pre-wrap" }}>{m.text || ""}</div>
                  {Array.isArray(m.images) && m.images.length ? <div style={{ marginTop: 6, fontSize: 12, color: "#455e7a" }}>{`Imágenes: ${m.images.length}`}</div> : null}
                </div>
              ))}
              {messages.length === 0 ? <div className="admin-muted">Sin mensajes.</div> : null}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

