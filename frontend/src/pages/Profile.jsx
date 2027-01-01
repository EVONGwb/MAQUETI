import {Handshake} from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { BarChart3, Brush, Camera, Crown, Heart, LogOut, Package, Zap, ShieldCheck, Store as StoreIcon, Trash2, Pencil } from "lucide-react";
import { deleteProduct, resolveImageSrc, updateMyProfile } from "../services/api";
import { listingPrice } from "../services/catalog";
import Publish from "./Publish";
import { Sheet, ProfileEditor, QuickEdit } from "../components/Editor";

export default function ProfilePage({ user, myProducts, token, refreshData, onLogout }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const productsSection = useRef(null);
  const [publishedId, setPublishedId] = useState(state?.publishedId);
  useEffect(() => {
    if (!publishedId) return;
    const frame = requestAnimationFrame(() => productsSection.current?.scrollIntoView({block:"start"}));
    const timer = setTimeout(() => setPublishedId(null), 5000);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [publishedId]);
  const list = Array.isArray(myProducts) ? myProducts : [];
  const storeActive = user?.storeSubscriptionStatus === "active";
  const freeLimit = 10;
  const activeCount = useMemo(() => list.filter((p) => (p?.status || "published") !== "archived").length, [list]);
  const availableCount = useMemo(
    () =>
      list.filter((p) => {
        const st = p?.status || "published";
        if (st === "archived") return false;
        if (p?.stock === null || p?.stock === undefined || p?.stock === "") return true;
        const v = Number(p.stock);
        return Number.isFinite(v) ? v > 0 : true;
      }).length,
    [list]
  );
  const remaining = storeActive ? null : Math.max(0, freeLimit - activeCount);

  const normalizeCategory = (category, subcategory) => {
    const rawCat = String(category || "").trim();
    const rawSub = String(subcategory || "").trim();
    if (rawSub) return { category: rawCat || "Otros", subcategory: rawSub };
    if (rawCat.includes(" / ")) {
      const [c, s] = rawCat.split(" / ");
      return { category: String(c || "").trim() || "Otros", subcategory: String(s || "").trim() };
    }
    if (rawCat.includes(" > ")) {
      const [c, s] = rawCat.split(" > ");
      return { category: String(c || "").trim() || "Otros", subcategory: String(s || "").trim() };
    }
    return { category: rawCat || "Otros", subcategory: "" };
  };

  const profile = user;
  const [editor, open] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const close = () => open(null);
  const openProfileEdit = () => open({mode:"profile"});
  const doRefresh = () => refreshData(token,user);
  const saveProfile = async payload => {
    await updateMyProfile(token,payload);
    await doRefresh();
    close();
  };

  const initials = useMemo(() => {
    const n = String(profile?.name || "Usuario").trim();
    const parts = n.split(/\s+/).filter(Boolean);
    const a = parts[0]?.[0] || "U";
    const b = parts.length > 1 ? parts[1]?.[0] : "";
    return (a + b).toUpperCase();
  }, [profile?.name]);

  const removeOne = async (id) => {
    const ok = window.confirm("¿Eliminar este producto? Esta acción no se puede deshacer.");
    if (!ok) return;
    setBusyId(id);
    try {
      await deleteProduct(id, token);
      await doRefresh();

    } catch (error) {
      alert(error.message || "No se pudo eliminar el anuncio.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="view-container pf-root" style={{ ["--pf-accent"]: profile.themeColor || "#2563eb" }}>
      <div className="pf-banner" style={profile.bannerUrl ? { backgroundImage: `url(${profile.bannerUrl})` } : {}}>
        <div className="pf-banner-shade" />
        <button className="pf-banner-edit" type="button" onClick={openProfileEdit}>
          <Brush size={16} /> Personalizar
        </button>
      </div>

      <div className="pf-identity">
        <div className="pf-avatar" style={profile.avatarUrl ? { backgroundImage: `url(${profile.avatarUrl})` } : {}}>
          {!profile.avatarUrl ? <span className="pf-initials">{initials}</span> : null}
        </div>
        <div className="pf-user">
          <div className="pf-name">{profile.name || "Usuario"}</div>
          <div className="pf-email">{profile.email || ""}</div>
        </div>
        <button className="pf-edit" type="button" onClick={openProfileEdit} aria-label="Editar perfil">
          <Pencil size={18} />
        </button>
      </div>

      <div className="pf-stats">
        <div className="pf-stat">
          <div className="pf-stat-icon">
            <BarChart3 size={18} />
          </div>
          <div className="pf-stat-meta">
            <div className="pf-stat-label">Publicados</div>
            <div className="pf-stat-value">{activeCount}</div>
          </div>
        </div>
        <div className="pf-stat">
          <div className="pf-stat-icon">
            <Camera size={18} />
          </div>
          <div className="pf-stat-meta">
            <div className="pf-stat-label">Disponibles</div>
            <div className="pf-stat-value">{availableCount}</div>
          </div>
        </div>
        <div className="pf-stat">
          <div className="pf-stat-icon">
            <Crown size={18} />
          </div>
          <div className="pf-stat-meta">
            <div className="pf-stat-label">Plan tienda</div>
            <div className="pf-stat-value">{storeActive ? "Activo" : "Free"}</div>
          </div>
        </div>
      </div>

      <div className="pf-actions">
        <button className="pf-action" type="button" onClick={() => navigate("/store")}>
          <StoreIcon size={18} />
          Mi tienda
        </button>
        <button className="pf-action" type="button" onClick={() => navigate("/inventory")}>
          <Package size={18} />
          Inventario
        </button>
        <button className="pf-action" type="button" onClick={() => navigate("/favorites")}>
          <Heart size={18} />
          Favoritos
        </button>
        <button className="pf-action" type="button" onClick={()=>navigate("/offers")}><Handshake size={18}/>Mis ofertas</button>
        {user.isAdmin && <button className="pf-action" type="button" onClick={() => navigate("/admin")}>
          <ShieldCheck size={18} />
          Administración
        </button>}
        <button className="pf-action danger" type="button" onClick={onLogout}>
          <LogOut size={18} />
          Cerrar sesión
        </button>
      </div>

      <div className="pf-section" ref={productsSection}>
        <div className="pf-section-head">
          <div>
            <div className="pf-section-title">Mis productos</div>
            <button type="button" className="pf-mini" onClick={()=>navigate("/promote?history=1")}>Mis promociones</button>
            <div className="pf-section-sub">
              {storeActive ? "Tienda activa: puedes publicar sin límite." : `Límite Free: ${freeLimit}. Te quedan ${remaining}.`}
            </div>
          </div>
        </div>

        {list.length === 0 ? (
          <div className="pf-empty">Aún no tienes productos publicados.</div>
        ) : (
          <div className="pf-products">
            {list.map((p) => {
              const normalized = normalizeCategory(p.category, p.subcategory);
              const catLabel = normalized.subcategory ? `${normalized.category} > ${normalized.subcategory}` : normalized.category;
              const img = resolveImageSrc(p.imageUrls?.[0] || p.imageUrl);
              return (
                <div key={p.id} className="pf-product">
                  <div className="pf-product-media" style={{ backgroundImage: `url(${img})` }} />
                  <div className="pf-product-main">
                    <div className="pf-product-top">
                      <div className="pf-product-title">{p.title}</div>
                      <div className="pf-product-price">{listingPrice(p)}</div>
                    </div>
                    <div className="pf-product-tags">
                      {publishedId === p.id && <span className="pf-tag" role="status">Anuncio publicado{state?.draftRemoved === false && " · No se pudo borrar el borrador local"}</span>}
                      <span className="pf-tag">{catLabel}</span>
                      {p.category !== "Inmuebles" && <span className="pf-tag muted">{p.condition || "Como nuevo"}</span>}
                      {p.category === "Inmuebles" && p.subcategory === "Viviendas en alquiler" && <span className="pf-tag muted">Alquiler / mes</span>}
                    </div>
                    <div className="pf-product-actions">
                      <button className="pf-mini" type="button" disabled={busyId === p.id} onClick={() => open({mode:"listing",product:{...p,...normalized}})}>
                        <Pencil size={16} /> Editar
                      </button>
                      <button className="pf-mini" onClick={()=>open({mode:"quick",product:p})}><Zap size={16}/>Precio{p.category==="Inmuebles"?"":" y stock"}</button>
                      <button className="pf-mini" type="button" disabled={busyId === p.id} onClick={() => navigate(`/promote?productId=${encodeURIComponent(p.id)}`)}>
                        <StoreIcon size={16} /> Promocionar
                      </button>
                      <button className="pf-mini danger" type="button" disabled={busyId === p.id} onClick={() => removeOne(p.id)}>
                        <Trash2 size={16} /> Eliminar
                      </button>
                    </div>

                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {editor && <Sheet close={close} label="Editar">
        {editor.mode==="profile" && <ProfileEditor profile={profile} close={close} save={saveProfile}/>}
        {editor.mode==="listing" && <Publish item={editor.product} user={user} close={close} onCreated={doRefresh}/>}
        {editor.mode==="quick" && <QuickEdit product={editor.product} close={close} refresh={doRefresh}/>}
      </Sheet>}
    </div>
  );
}
