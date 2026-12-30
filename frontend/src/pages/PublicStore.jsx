import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchPublicStore, resolveImageSrc } from "../services/api";
import MarketGrid from "../components/MarketGrid.jsx";
import { ArrowLeft, ChevronRight, Pause, Play } from "lucide-react";
import { listingPrice } from "../services/catalog";

export default function PublicStorePage({ favorites, toggleFavorite }) {
  const { slug } = useParams();
  const [selected, setSelected] = useState("");
  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState(null);
  const [products, setProducts] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setSelected("");
      setError("");
      try {
        const data = await fetchPublicStore(slug);
        if (cancelled) return;
        setStore(data.store);
        setProducts(Array.isArray(data.products) ? data.products : []);
      } catch (e) {
        if (cancelled) return;
        setError(e?.message || "No se pudo cargar la tienda");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const themeStyle = useMemo(() => {
    if (!store) return {};
    return {
      "--shop-primary": store.themePrimary || "#2563eb",
      "--shop-accent": store.themeAccent || "#0f172a",
      "--shop-bg": store.themeBackground || "#ffffff",

    };
  }, [store]);

  const categories = [...new Set(products.map(product => product.category))];
  const visibleProducts = selected ? products.filter(p => p.category === selected) : products;
  const selectedProducts = (store?.featuredIds || []).map(id=>products.find(p=>p.id===id)).filter(Boolean);
  const featuredProducts = selectedProducts.length ? selectedProducts : products.slice(0, 8);

  if (loading) {
    return (
      <div className="view-container">
        <h2>Tienda</h2>
        <div className="empty-state">Cargando…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="view-container">
        <h2>Tienda</h2>
        <div className="empty-state">{error}</div>
      </div>
    );
  }

  if (!store) {
    return (
      <div className="view-container">
        <h2>Tienda</h2>
        <div className="empty-state">No encontrada</div>
      </div>
    );
  }

  return (
    <main className={"boutique shop-" + store.layoutStyle} style={themeStyle}>
      <div className="market-width">
        <Link className="market-more" to="/stores"><ArrowLeft size={17}/> Tiendas locales</Link>
        <section className="boutique-cover" style={store.bannerUrl ? {backgroundImage: "url(" + resolveImageSrc(store.bannerUrl) + ")"} : {}}>
          {store.announcement && <strong>{store.announcement}</strong>}
        </section>
        <section className="boutique-profile">
          <div className="boutique-logo">
            {store.logoUrl ? <img src={resolveImageSrc(store.logoUrl)} alt=""/> : store.name.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <h1>{store.name}<small>PRO</small></h1>
            {store.tagline && <strong>{store.tagline}</strong>}
            {store.description && <p>{store.description}</p>}
            {store.welcomeMessage && <p className="boutique-note">{store.welcomeMessage}</p>}
            {/^https?:\/\//i.test(store.instagramUrl) && <a href={store.instagramUrl} target="_blank" rel="noreferrer">Instagram</a>}
            {/^https?:\/\//i.test(store.whatsappUrl) && <a href={store.whatsappUrl} target="_blank" rel="noreferrer">WhatsApp</a>}
          </div>
        </section>
        {featuredProducts.length > 0 && <section className="boutique-showcase" aria-label="Destacados de la tienda">
          <div className="market-heading">
            <h2>Destacados</h2>
            {featuredProducts.length>1 && <button type="button" className="icon-action" aria-label={paused ? "Reanudar" : "Pausar"} onClick={() => setPaused(!paused)}>
              {paused ? <Play size={18}/> : <Pause size={18}/>}
            </button>}
          </div>
          <div className="boutique-strip" data-paused={paused || featuredProducts.length===1}>
            <div>
              {(featuredProducts.length===1 ? featuredProducts : [...featuredProducts,...featuredProducts]).map((p, index) => (
                <Link key={index} to={"/product/" + p.id} state={{from: "/shop/" + slug}}
                  tabIndex={index >= featuredProducts.length ? -1 : 0} aria-hidden={index >= featuredProducts.length}>
                  <img src={resolveImageSrc(p.imageUrl)} alt=""/>
                  <span>{p.title}<strong>{listingPrice(p)}</strong></span><ChevronRight size={18}/>
                </Link>
              ))}
            </div>
          </div>
        </section>}
        <section className="boutique-catalog">
          <div className="market-heading">
            <h2>Catálogo</h2>
            <span>{visibleProducts.length} {visibleProducts.length === 1 ? "producto" : "productos"}</span>
          </div>
          {categories.length > 1 && <div className="boutique-options">
            {["", ...categories].map(name => <button key={name} onClick={() => setSelected(name)} aria-pressed={selected === name}>{name || "Todos"}</button>)}
          </div>}
          {visibleProducts.length ? <MarketGrid products={visibleProducts} favorites={favorites} toggleFavorite={toggleFavorite} shop/> :
            <div className="market-empty">Aún no hay productos publicados.</div>}
        </section>
      </div>
    </main>
  );
}
