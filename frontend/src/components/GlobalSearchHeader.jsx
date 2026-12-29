import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { ArrowUpRight, ChevronDown, Clock, Compass, Heart, MapPin, MessageCircle, Plus, Search, ShoppingBag, Store, UserRound, X } from "lucide-react";
import { resolveImageSrc } from "../services/api";
import { listingPrice, matchesProduct } from "../services/catalog";

export default function GlobalSearchHeader({ search, setSearch, products, resetCatalog, city, changeCity, cities, user, openAuth, savedCount }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(search);
  const historyKey = user ? "mq_search_history:" + user.id : "mq_search_history";
  const [history, setHistory] = useState(() => {
    try {
      const entries = JSON.parse(localStorage.getItem(historyKey));
      return Array.isArray(entries) ? entries.filter(item => typeof item === "string").slice(0, 6) : [];
    } catch { return []; }
  });
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
    setQuery(search);
  }, [search, location.key]);
  useEffect(() => {
    try { localStorage.setItem(historyKey, JSON.stringify(history)); } catch {}
  }, [history, historyKey]);

  const suggestions = query.trim()
    ? products.filter(p => matchesProduct(p, query)).slice(0, 5)
    : [];
  const submit = (value) => {
    const term = value.trim();
    if (term) setHistory(old => [term, ...old.filter(item => item.toLowerCase() !== term.toLowerCase())].slice(0, 6));
    setOpen(false);
    inputRef.current?.blur();
    resetCatalog();
    setSearch(term);
    navigate("/explore");
  };
  return (
    <header className="market-bar">
      <div className="market-width market-header">
        <Link className="wordmark" to="/" aria-label="MAQUETI, inicio" onClick={resetCatalog}>
          <span aria-hidden="true"><ShoppingBag size={38} strokeWidth={2.2} /><b>M</b></span>MAQUETI
        </Link>
        <label className="market-city">
          {city ? <MapPin size={17} /> : <span className="gq-flag" aria-hidden="true">🇬🇶</span>}
          <span>{city || "Guinea Ecuatorial"}</span><ChevronDown size={15} />
          <select aria-label="Ubicación" value={city} onChange={event => changeCity(event.target.value)}>
            <option value="">Guinea Ecuatorial</option>
            {cities.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <form className="market-search" role="search" onSubmit={event => {event.preventDefault(); submit(query);}}
          onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
          onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); inputRef.current.focus(); setOpen(false); } }}>
          <input ref={inputRef} value={query} type="search" placeholder="Buscar en MAQUETI" aria-label="Buscar en MAQUETI"
            onChange={event => {setOpen(true); setQuery(event.target.value);}} onFocus={() => setOpen(true)} />
          {query && <button className="icon-action" type="button" aria-label="Borrar búsqueda" onClick={() => {
            setSearch(""); setQuery(""); inputRef.current.focus();
          }}><X size={18}/></button>}
          <button type="submit" className="search-go" aria-label="Buscar"><Search size={20}/></button>
          {open && (query.trim() || history.length > 0) ? (
            <div className="search-results" onMouseDown={event => event.preventDefault()}>
              {query.trim() ? <>
                {suggestions.map(p => <Link key={p.id} to={"/product/" + p.id} state={{ from: {pathname: location.pathname, search: location.search} }}>
                  {p.imageUrl && <img src={resolveImageSrc(p.imageUrl)} alt="" />}
                  <span>{p.title}<small>{listingPrice(p)}</small></span><ArrowUpRight size={17}/>
                </Link>)}
                <button type="submit"><Search size={17}/><span>Buscar “{query}”</span></button>
              </> : <>
                <div><strong>Últimas búsquedas</strong><button type="button" onClick={() => setHistory([])}>Borrar historial</button></div>
                {history.map(term => <button key={term} type="button" onClick={() => submit(term)}><Clock size={17}/><span>{term}</span></button>)}
              </>}
            </div>
          ) : null}
        </form>
        <nav className="market-links" aria-label="Accesos rápidos">
          <button className="icon-action desktop-link" title="Publicar producto" aria-label="Publicar"
            onClick={() => user ? navigate("/add") : openAuth("Inicia sesión para publicar tu producto.", "/add")}><Plus /></button>
          <NavLink className="icon-action desktop-link" to="/explore" title="Explorar" aria-label="Explorar"><Compass /></NavLink>
          <NavLink className="icon-action" to="/stores" title="Tiendas" aria-label="Tiendas"><Store /></NavLink>
          <NavLink className="icon-action" to="/favorites" title="Favoritos" aria-label={"Favoritos, " + savedCount}>
            <Heart />{savedCount > 0 && <i>{savedCount}</i>}
          </NavLink>
          <button className="icon-action desktop-link" title="Mensajes" aria-label="Mensajes" onClick={() => user ? navigate("/chats") : openAuth("Inicia sesión para ver tus mensajes.", "/chats")}><MessageCircle /></button>
          <button className="market-primary desktop-link" onClick={() => user ? navigate("/profile") : openAuth("Accede a tu cuenta de MAQUETI.")}>
            <UserRound size={18}/>{user ? "Mi perfil" : "Entrar"}
          </button>
        </nav>
      </div>
    </header>
  );
}
