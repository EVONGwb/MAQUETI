import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowDownUp, ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, Grid2X2, Heart, Plus, SearchX, SlidersHorizontal, Store, X } from "lucide-react";
import { createOrGetConversation, fetchPromotedProducts, fetchPublicStores, resolveImageSrc } from "../services/api";
import { categoryNames, initialFilters, selectProducts } from "../services/catalog";
import { priceLabel } from "../services/format";
import InstallPrompt from "../components/InstallPrompt.jsx";
import MarketGrid from "../components/MarketGrid.jsx";

function Showcase({ products, publish }) {
  const [slide, setSlide] = useState(0);
  const start = useRef(null);
  const items = products.slice(0, 3);
  const current = items[slide - 1];
  const move = delta => setSlide(i => (i + delta + items.length + 1) % (items.length + 1));
  return (
    <section className="showcase" aria-label="Escaparate" aria-roledescription="carrusel"
      onTouchStart={e => { start.current = e.touches[0].clientX; }}
      onTouchEnd={e => {
        const delta = e.changedTouches[0].clientX - start.current;
        if (Math.abs(delta) > 60) move(delta < 0 ? 1 : -1);
      }}>
      {current ? (
        <Link key={current.id} className="showcase-product" to={"/product/" + current.id} state={{ from: "/" }}>
          <div className="showcase-text">
            <small>{current.category}</small>
            <h2>{current.title}</h2>
            <strong>{priceLabel(current.price)}</strong>
            <span>Ver producto <ArrowRight size={17}/></span>
          </div>
          <img src={resolveImageSrc(current.imageUrl)} alt={current.title} />
        </Link>
      ) : (
        <>
          <img className="showcase-art" src="/mercado.jpg" alt="" fetchpriority="high" />
          <div className="showcase-text">
            <h1>Compra y vende<br/>cerca de ti.</h1>
            <button type="button" className="market-primary" onClick={publish}><Plus size={20}/>Publicar producto</button>
          </div>
        </>
      )}
      {items.length > 0 && <>
        <div className="showcase-dots">
          {[null, ...items].map((item, index) => <button key={index} aria-label={item?.title || "Portada"}
            aria-pressed={index === (current ? slide : 0)} onClick={() => setSlide(index)}/>)}
        </div>
        <div className="showcase-controls">
          <button className="icon-action" aria-label="Anterior" onClick={() => move(-1)}><ChevronLeft size={19}/></button>
          <button className="icon-action" aria-label="Siguiente" onClick={() => move(1)}><ChevronRight size={19}/></button>
        </div>
      </>}
    </section>
  );
}

const colors = ["#e6f0ff", "#ffede7", "#fff4d9", "#e7f2fd", "#f0eafa", "#e5f7ea", "#fff0de", "#ffeaf1", "#def6f6"];
const illustratedCategories = categoryNames.slice(0, colors.length);

function CategoryRow({ categories, selected, choose, seeAll }) {
  const illustrated = categories.filter(name => illustratedCategories.includes(name));
  return (
    <section className="market-categories">
      <div className="market-heading">
        <h2>Categorías</h2>
        <button className="market-more" onClick={seeAll}>Ver todas <ArrowRight size={17}/></button>
      </div>
      <div className="category-rail">
        {["", ...illustrated].map(name => {
          const index = categoryNames.indexOf(name);
          return <button key={name} onClick={() => choose(name)} aria-pressed={name === selected}>
            <span style={{ backgroundColor: colors[index] }}>
              {name ? <i style={{ backgroundPosition: (index % 3) * 50 + "% " + Math.floor(index / 3) * 50 + "%" }}/> : <Grid2X2 size={29}/>}
            </span>
            {name || "Todas"}
          </button>;
        })}
      </div>
    </section>
  );
}

function CatalogDialog({ mode, close, choose, categories, activeCategory, filters, apply, products, cities, search }) {
  const ref = useRef(null);
  const [draft, setDraft] = useState(filters);
  const update = event => setDraft({ ...draft, [event.target.name]: event.target.value });
  const invalid = draft.min && draft.max && Number(draft.min) > Number(draft.max);
  const count = selectProducts(products, search, activeCategory, draft).length;
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog className="market-dialog" ref={ref} onCancel={close} aria-labelledby="market-dialog-title"
      onClick={event => { if (event.target === ref.current) close(); }}>
      <div>
        <div className="market-heading">
          <h2 id="market-dialog-title">{mode === "categories" ? "Todas las categorías" : "Filtros"}</h2>
          <button className="icon-action" onClick={close} aria-label="Cerrar"><X size={21}/></button>
        </div>
        {mode === "categories" ? (
          <div className="category-options">
            {["", ...categories].map(name => <button className="market-option" key={name} onClick={() => choose(name)} aria-pressed={name === activeCategory}>
              {name || "Todas"} {name === activeCategory && <Check size={17}/>}
            </button>)}
          </div>
        ) : (
          <form className="filter-fields" onSubmit={event => {event.preventDefault(); if (!invalid) apply(draft);}}>
            <label>Ubicación
              <select name="city" value={draft.city} onChange={update}>
                <option value="">Toda Guinea Ecuatorial</option>
                {cities.map(name => <option key={name}>{name}</option>)}
              </select>
            </label>
            <div className="price-range">
              <label>Desde (FCFA)<input name="min" type="number" inputMode="numeric" min="0" placeholder="0" value={draft.min} onChange={update}/></label>
              <label>Hasta (FCFA)<input name="max" type="number" inputMode="numeric" min="0" placeholder="Sin límite" value={draft.max} onChange={update}/></label>
            </div>
            {invalid ? <span role="alert">El mínimo no puede superar el máximo.</span> : null}
            <label>Estado
              <select name="condition" value={draft.condition} onChange={update}>
                <option value="">Cualquier estado</option>
                {[...new Set(products.map(p => p.condition).filter(Boolean))].map(name => <option key={name}>{name}</option>)}
              </select>
            </label>
            <div className="market-heading">
              <button type="button" className="market-more" onClick={() => setDraft({...initialFilters, order: filters.order})}>Limpiar</button>
              <button className="market-primary" disabled={Boolean(invalid)}>Ver {count} {count === 1 ? "resultado" : "resultados"}</button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}

function Stores({ directory = false }) {
  const [stores, setStores] = useState([]);
  const [status, setStatus] = useState("loading");
  const [page, setPage] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const limit = directory ? 18 : 3;
    fetchPublicStores({limit, offset: page * limit}).then(data => {
      if (cancelled) return;
      setStores(prev => page ? [...prev, ...data.stores] : data.stores);
      setStatus(data.stores.length === limit ? "more" : "end");
    }).catch(() => { if (!cancelled) setStatus("error"); });
    return () => { cancelled = true; };
  }, [page, directory]);
  if (!directory && !stores.length) return null;
  return (
    <section className="market-stores">
      <div className="market-heading">
        <h2>Tiendas locales</h2>
        {directory ? <Link className="market-more" to="/store"><Store size={18}/> Mi tienda</Link>
          : <Link className="market-more" to="/stores">Ver todas <ArrowRight size={17}/></Link>}
      </div>
      <div className="store-directory">
        {stores.map(store => (
          <Link key={store.id} to={"/shop/" + store.slug}>
            {store.logoUrl ? <img src={resolveImageSrc(store.logoUrl)} alt="" /> : <Store size={28}/>}
            <span><strong>{store.name}</strong><small>{store.tagline || "Ver tienda"}</small></span><ChevronRight size={18}/>
          </Link>
        ))}
      </div>
      {status === "loading" && <p>Cargando tiendas…</p>}
      {status === "error" && <p>No se han podido cargar las tiendas.</p>}
      {directory && status === "more" && <button className="market-more" onClick={() => {setStatus("loading"); setPage(p => p + 1);}}>Más tiendas</button>}
      {status === "end" && !stores.length && <p>Aún no hay tiendas disponibles.</p>}
    </section>
  );
}

export default function HomePage({ products, search, setSearch, activeCategory, setActiveCategory, loading, error, favorites, toggleFavorite, user, openAuth, filters, setFilters, cities, resetCatalog }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [dialog, setDialog] = useState("");
  const [chatError, setChatError] = useState("");
  const [promoted, setPromoted] = useState([]);
  const saved = pathname === "/favorites";
  const home = pathname === "/" || pathname === "/unicorn";
  const placement = saved || pathname === "/stores" ? "" : search ? "search" : activeCategory ? "category" : home ? "home" : "";
  const count = [filters.city, filters.condition, filters.min || filters.max].filter(Boolean).length;
  const filtered = Boolean(search || activeCategory || count);
  const categories = useMemo(() => {
    const available = new Set(products.map(p => p.category).filter(Boolean));
    return [...new Set([...categoryNames, ...available])].sort((a, b) => Number(available.has(b)) - Number(available.has(a)));
  }, [products]);

  useEffect(() => {
    let cancelled = false;
    setPromoted([]);
    if (placement) fetchPromotedProducts({ placement, category: placement === "category" ? activeCategory : undefined })
      .then(data => { if (!cancelled) setPromoted(data.products.map(p => p.id)); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [placement, activeCategory]);

  const results = useMemo(() => {
    if (saved) return products.filter(p => favorites.includes(p.id));
    const list = selectProducts(products, search, activeCategory, filters)
      .map(p => promoted.includes(p.id) ? {...p, isPromoted: true} : p);
    if (filters.order === "recommended") list.sort((a, b) => Number(promoted.includes(b.id)) - Number(promoted.includes(a.id)));
    return list;
  }, [products, search, activeCategory, filters, saved, favorites, promoted]);

  const choose = name => {
    setDialog("");
    setActiveCategory(name);
    if (home && name) navigate("/explore");
  };
  const publish = () => user ? navigate("/add") : openAuth("Inicia sesión para publicar tu producto.", "/add");
  const contact = async product => {
    setChatError("");
    if (!user) return openAuth("Inicia sesión para hablar con el vendedor.", "/product/" + product.id);
    try {
      const data = await createOrGetConversation(product.id);
      navigate("/chats/" + data.conversation.id, {state: {from: pathname}});
    } catch (e) { setChatError(e.message); }
  };
  if (pathname === "/stores") return <main className="market-width market-main"><Stores directory/></main>;
  return (
    <main className="market-width market-main">
      {home && !filtered && <Showcase products={results.filter(p => p.imageUrl)} publish={publish}/>}
      {!saved && <CategoryRow categories={categories} selected={activeCategory} choose={choose} seeAll={() => setDialog("categories")}/>}
      <section className="market-products">
        <div className="market-heading">
          <h2>{saved ? "Favoritos" : filtered ? "Resultados" : home ? "Para ti" : "Explorar"}</h2>
          {!saved && <div className="market-tools">
            <button onClick={() => setDialog("filters")}><SlidersHorizontal size={17}/>Filtros{count ? " (" + count + ")" : ""}</button>
            <label><ArrowDownUp size={17}/><span>{{recommended:"Relevancia", newest:"Más recientes", asc:"Menor precio", desc:"Mayor precio"}[filters.order]}</span><ChevronDown size={15}/>
              <select aria-label="Ordenar por" value={filters.order} onChange={event => setFilters({...filters, order: event.target.value})}>
                <option value="recommended">Relevancia</option><option value="newest">Más recientes</option>
                <option value="asc">Menor precio</option><option value="desc">Mayor precio</option>
              </select>
            </label>
          </div>}
        </div>
        {!saved && filtered && <div className="active-filters">
          {search && <button onClick={() => setSearch("")}>{search}<X size={14}/></button>}
          {activeCategory && <button onClick={() => choose("")}>{activeCategory}<X size={14}/></button>}
          {["city", "condition", "min", "max"].map(key => filters[key] && <button key={key} onClick={() => setFilters({...filters, [key]: ""})}>
            {key === "min" ? "Desde " : key === "max" ? "Hasta " : ""}{filters[key]}{["min", "max"].includes(key) && " FCFA"}<X size={14}/>
          </button>)}
          <button onClick={resetCatalog}>Limpiar todo</button>
        </div>}
        {chatError && <p role="alert">{chatError}</p>}
        {loading || results.length ? <MarketGrid products={results} loading={loading} favorites={favorites} toggleFavorite={toggleFavorite} contact={contact} user={user}/> :
          <div className="market-empty">
            {saved ? <Heart size={34}/> : <SearchX size={34}/>}
            <h3>{error ? "No se pudo cargar el catálogo" : saved ? "Aún no tienes favoritos" : "No hay productos disponibles"}</h3>
            {error ? <button className="market-more" onClick={() => window.location.reload()}>Reintentar</button> :
              <Link className="market-more" to="/explore" onClick={resetCatalog}>Ver todos los productos <ArrowRight size={17}/></Link>}
          </div>}
      </section>
      {home && !filtered && <Stores />}
      {home && <InstallPrompt inline />}
      {dialog && <CatalogDialog mode={dialog} close={() => setDialog("")} categories={categories} choose={choose} activeCategory={activeCategory}
        filters={filters} cities={cities} products={products} search={search} apply={value => {setFilters(value); setDialog("");}}/>}
    </main>
  );
}
