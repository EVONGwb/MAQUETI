import React from "react";
import { Link, useLocation } from "react-router-dom";
import { Heart, ImageOff, MapPin, MessageCircle } from "lucide-react";
import { resolveImageSrc } from "../services/api";
import { priceLabel } from "../services/format";
import { getPropertyType, isMonthlyRent } from "../services/catalog";

export default function MarketGrid({ products, favorites, toggleFavorite, contact, user, shop = false, loading = false }) {
  const { pathname, search, hash } = useLocation();
  if (loading) return <div className="market-grid" aria-label="Cargando productos" aria-busy="true">
    {Array.from({ length: 6 }, (_, index) => <div key={index} className="listing-photo loading-tile" />)}
  </div>;

  return (
    <div className="market-grid">
      {products.map(product => {
        const saved = favorites.includes(product.id);
        const own = user && String(user.id) === String(product.userId);
        const propertyType = getPropertyType(product);
        return (
          <article className="listing" key={product.id}>
            <Link to={"/product/" + product.id} state={{ from: { pathname, search, hash } }}>
              <div className="listing-photo">
                {product.imageUrl ? <img src={resolveImageSrc(product.imageUrl)} alt={product.title} loading="lazy"
                  onError={event => {event.currentTarget.hidden = true;}} /> : null}
                <ImageOff size={28} aria-hidden="true"/>
                {product.isPromoted && <span>Promocionado</span>}
              </div>
              <div className="listing-info">
                <strong>{priceLabel(product.price)}{isMonthlyRent(product) && <small className="rent-period">/ mes</small>}</strong>
                <h3>{product.title}</h3>
                <div className="listing-meta">
                  {product.reserved ? <span>Reservado</span> : shop && product.stock != null ? <span>{product.stock === 0 ? "Agotado" : product.stock + " en stock"}</span>
                    : product.location && <span><MapPin size={14}/>{product.location}</span>}
                  {propertyType ? <span>{propertyType.short}</span> : <span>{product.condition}</span>}
                </div>
              </div>
            </Link>
            <button type="button" className="save-listing icon-action" onClick={() => toggleFavorite(product.id)}
              aria-label={(saved ? "Quitar de favoritos: " : "Guardar: ") + product.title} aria-pressed={saved}
              title={saved ? "Quitar de favoritos" : "Guardar en favoritos"}>
              <Heart size={20} fill={saved ? "currentColor" : "none"} />
            </button>
            {contact && !own && <button className="contact-listing icon-action" type="button"
              onClick={() => contact(product)} aria-label={"Preguntar por " + product.title} title="Preguntar al vendedor"><MessageCircle size={20}/></button>}
          </article>
        );
      })}
    </div>
  );
}
