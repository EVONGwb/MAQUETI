import {splitListings, zones} from "../services/promotions";
import Advertising from "../components/Advertising";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowDownUp, ArrowRight, Building2, Check, ChevronDown, ChevronLeft, ChevronRight, Grid2X2, Heart, House, KeyRound, Plus, SearchX, SlidersHorizontal, Store, TreePine, X } from "lucide-react";
import { createOrGetConversation, fetchPromotedProducts, fetchPublicStores, resolveImageSrc } from "../services/api";
import { categoryNames, initialFilters, isPropertyProduct, listingPrice, propertyTypes, selectProducts } from "../services/catalog";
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
            <strong>{listingPrice(current)}</strong>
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
const illustratedCategories = categoryNames.filter(name => name !== "Inmuebles").slice(0, colors.length);
const propertyIcons = { land: TreePine, home: House, rent: KeyRound };

function PropertyHub({ products }) {
  const counts = products.filter(isPropertyProduct).reduce((result, product) => {
    result[product.subcategory] = (result[product.subcategory] || 0) + 1;
    return result;
  }, {});
  return (
    <section className="property-hub" aria-labelledby="property-heading">
      <header className="property-header">
        <div>
          <span>OPORTUNIDADES INMOBILIARIAS</span>
          <h2 id="property-heading">Vivienda y terrenos</h2>
          <p>Encuentra tu espacio o anúncialo en Guinea Ecuatorial.</p>
        </div>
        <Building2 size={26} aria-hidden="true"/>
      </header>
      <div className="property-grid">
        {propertyTypes.map(type => {
          const Icon = propertyIcons[type.icon];
          const count = counts[type.label] || 0;
          const featured = products.find(product => isPropertyProduct(product) && product.subcategory === type.label && product.imageUrl);
          return (
            <article key={type.id} className={"property-card property-card-" + type.id}>
              <Link className="property-card-main" to={"/explore?inmueble=" + type.id}
                aria-label={type.label + (count ? ", " + count + (count === 1 ? " anuncio" : " anuncios") : "")}>
                <span className="property-card-image" role="img" aria-label={featured ? type.label + ": " + featured.title : type.label}>
                  {featured && <img src={resolveImageSrc(featured.imageUrl)} alt="" loading="lazy"
                    onError={event => {event.currentTarget.hidden = true;}}/>}
                </span>
                <span className="property-card-copy">
                  <Icon size={20} aria-hidden="true"/>
                  <strong>{type.short}</strong>
                  <small>{count ? count + (count === 1 ? " anuncio publicado" : " anuncios publicados") : "Aún no hay anuncios"}</small>
                  <span className="property-card-browse">{count ? "Ver anuncios" : "Explorar"} <ArrowRight size={16}/></span>
                </span>
              </Link>
              <Link className="property-card-publish" to={"/add?tipo=" + type.id}><Plus size={16}/> Anunciar</Link>
            </article>
          );
        })}
      </div>
    </section>
  );
}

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
          const index = illustratedCategories.indexOf(name);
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
            {activeCategory !== "Inmuebles" && <div role="group" aria-label="Estado"><strong>Estado</strong>
              <div className="mq-options">{["",...new Set(products.map(p=>p.condition).filter(Boolean))].map(name=>
                <button key={name} type="button" aria-pressed={draft.condition===name} onClick={()=>setDraft({...draft,condition:name})}>{name||"Todos"}</button>)}</div>
            </div>}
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

export default function HomePage({ products, search, setSearch, activeCategory: category, setActiveCategory, loading, error, favorites, toggleFavorite, user, openAuth, filters: appliedFilters, setFilters, cities, resetCatalog }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname } = location;
  const [dialog, setDialog] = useState("");
  const [chatError, setChatError] = useState("");
  const [promoted, setPromoted] = useState([]);
  const saved = pathname === "/favorites";
  const home = pathname === "/" || pathname === "/unicorn";
  const propertyType = propertyTypes.find(type => type.id === new URLSearchParams(location.search).get("inmueble"));
  const activeCategory = propertyType ? "Inmuebles" : category;
  const scopedProducts = useMemo(() => propertyType
    ? products.filter(p => isPropertyProduct(p) && p.subcategory === propertyType.label)
    : products, [products, propertyType]);
  const filters = useMemo(() => activeCategory === "Inmuebles"
    ? { ...appliedFilters, condition: "" } : appliedFilters, [appliedFilters, activeCategory]);
  const placement = saved || pathname === "/stores" ? "" : search ? "search" : activeCategory ? "category" : home ? "home" : "boost";
  const count = [filters.city, filters.condition, filters.min || filters.max].filter(Boolean).length;
  const filtered = Boolean(search || activeCategory || count || propertyType);
  const categories = useMemo(() => {
    const available = new Set(products.map(p => p.category).filter(Boolean));
    return [...new Set([...categoryNames, ...available])].sort((a, b) => Number(available.has(b)) - Number(available.has(a)));
  }, [products]);

  useEffect(() => {
    let cancelled = false;
    setPromoted([]);
    if (!placement) return;
    const refresh = () => fetchPromotedProducts({ placement, category: placement === "category" ? activeCategory : undefined })
      .then(data => { if (!cancelled) setPromoted(data); })
      .catch(() => { if (!cancelled) setPromoted([]); });
    refresh();
    const timer=setInterval(refresh,60000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [placement, activeCategory]);

  const results = useMemo(() => {
    if (saved) return products.filter(p => favorites.includes(p.id));
    return selectProducts(scopedProducts, search, activeCategory, filters);
  }, [products, search, activeCategory, filters, saved, favorites, promoted, scopedProducts]);

  const {featured, regular} = splitListings(results, placement ? promoted : []);
  const [visible, setVisible] = useState(30);
  const scope = JSON.stringify([search,activeCategory,filters,saved,propertyType?.id]);
  useEffect(() => setVisible(30), [scope]);

  const choose = name => {
    setDialog("");
    setActiveCategory(name);
    if (name === "Inmuebles" || propertyType) setFilters({ ...filters, condition: "" });
    if (propertyType || (home && name)) navigate("/explore");
  };
  const publish = () => user ? navigate("/add") : openAuth("Inicia sesión para publicar tu producto.", "/add");
  const publishProperty = type => user
    ? navigate("/add?tipo=" + type.id)
    : openAuth("Inicia sesión para publicar tu anuncio inmobiliario.", "/add?tipo=" + type.id);
  const contact = async product => {
    setChatError("");
    if (!user) return openAuth("Inicia sesión para hablar con el vendedor.", "/product/" + product.id);
    try {
      const data = await createOrGetConversation(product.id);
      navigate("/chats/" + data.conversation.id, {state: {from: {pathname, search: location.search}}});
    } catch (e) { setChatError(e.message); }
  };
  if (pathname === "/stores") return <main className="market-width market-main"><Stores directory/></main>;
  const front = home && !filtered;
  const featuredRow = !loading && featured.length > 0 && (
    <section className="market-products" aria-label="Publicidad de vendedores">
      <div className="market-heading"><h2>Destacados · {placement==="category" ? activeCategory : zones[placement][0]}</h2></div>
      <MarketGrid products={featured} favorites={favorites} toggleFavorite={toggleFavorite} contact={contact} user={user}/>
    </section>
  );
  return (
    <main className="market-width market-main">
      {home && !filtered && <Showcase products={regular.filter(p => p.imageUrl)} publish={publish}/>}
      {front && featuredRow}
      {home && !filtered && <PropertyHub products={products}/>}
      {!saved && <CategoryRow categories={categories} selected={activeCategory} choose={choose} seeAll={() => setDialog("categories")}/>}
      {(!front || regular.length>0 || !featured.length) && <section className="market-products">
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
          {propertyType && <button onClick={() => choose("")}>{propertyType.label}<X size={14}/></button>}
          {!propertyType && activeCategory && <button onClick={() => choose("")}>{activeCategory}<X size={14}/></button>}
          {["city", "condition", "min", "max"].map(key => filters[key] && <button key={key} onClick={() => setFilters({...filters, [key]: ""})}>
            {key === "min" ? "Desde " : key === "max" ? "Hasta " : ""}{filters[key]}{["min", "max"].includes(key) && " FCFA"}<X size={14}/>
          </button>)}
          <button onClick={() => {resetCatalog(); if (propertyType) navigate("/explore", {replace: true});}}>Limpiar todo</button>
        </div>}
        {chatError && <p role="alert">{chatError}</p>}
        {!front && featuredRow}
        {loading || results.length ? <MarketGrid products={regular.slice(0,visible)} loading={loading} favorites={favorites} toggleFavorite={toggleFavorite} contact={contact} user={user}/> :
          <div className="market-empty">
            {saved ? <Heart size={34}/> : <SearchX size={34}/>}
            <h3>{error ? "No se pudo cargar el catálogo" : saved ? "Aún no tienes favoritos" : propertyType && !scopedProducts.length ? "Aún no hay " + propertyType.label.toLowerCase() : "No hay resultados con estos filtros"}</h3>
            {error ? <button className="market-more" onClick={() => window.location.reload()}>Reintentar</button> :
              propertyType && scopedProducts.length ? <button className="market-more" onClick={resetCatalog}>Quitar filtros</button> :
              propertyType ? <button className="market-primary" type="button" onClick={() => publishProperty(propertyType)}><Plus size={18}/>Publicar el primer anuncio</button> :
              <Link className="market-more" to="/explore" onClick={resetCatalog}>Ver todos los productos <ArrowRight size={17}/></Link>}
          </div>}
        {!loading && regular.length > visible && <button className="market-more" type="button"
          onClick={()=>setVisible(n=>n+30)}>Ver más productos ({visible} de {regular.length})</button>}
      </section>}
      {!loading && results.length>=6 && ["home","boost"].includes(placement) &&
        <Advertising key={placement} placement={home?"home":"explore"}/>}
      {home && !filtered && <Stores />}
      {home && <LegalLinks />}
      {dialog && <CatalogDialog mode={dialog} close={() => setDialog("")} categories={categories} choose={choose} activeCategory={activeCategory}
        filters={filters} cities={cities} products={scopedProducts} search={search} apply={value => {setFilters(value); setDialog("");}}/>}
    </main>
  );
}
import LegalLinks from "../components/LegalLinks";
