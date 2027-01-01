import {OfferSheet} from "../components/Offers";
import {negotiate} from "../services/api";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Expand, Heart, ImageOff, MapPin, MessageCircle, Share2, Tag, X } from "lucide-react";
import { createOrGetConversation, fetchProductById, fetchPublicProfileById, resolveImageSrc } from "../services/api";
import { priceLabel } from "../services/format";
import { getPropertyType, isMonthlyRent } from "../services/catalog";

const normalizeSellerName = (value) => {
  const name = String(value || "").trim();
  if (!name || name.toLowerCase() === "vendedor") return "";
  return name;
};

const getSellerName = (product) => {
  if (!product) return "";
  return (
    normalizeSellerName(product.sellerName) ||
    normalizeSellerName(product.seller?.name) ||
    normalizeSellerName(product.userName) ||
    normalizeSellerName(product.ownerName)
  );
};

const fetchSellerNameByUserId = async (userId) => {
  if (!userId) return "";
  try {
    const data = await fetchPublicProfileById(userId);
    return normalizeSellerName(data?.user?.name);
  } catch {
    return "";
  }
};

export default function ProductDetailPage({ user, scrollPositions, products, toggleFavorite, favorites, onRequireAuth }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const productFromList = useMemo(() => products.find((p) => String(p.id) === String(id)) || null, [products, id]);
  const [product, setProduct] = useState(productFromList);
  const [loading, setLoading] = useState(!productFromList);
  const [error, setError] = useState("");
  const [contactMessage, setContactMessage] = useState("");
  const [activeImage, setActiveImage] = useState(0);
  const [sending, setSending] = useState(false);
  const [shareStatus, setShareStatus] = useState("");
  const zoom = useRef(null);

  useEffect(() => {
    if (productFromList) {
      setProduct(productFromList);
      setLoading(false);
      setError("");
    }

    let cancelled = false;
    const shouldFetchFullProduct = !productFromList || !getSellerName(productFromList);
    if (!shouldFetchFullProduct) return undefined;

    const load = async () => {
      try {
        if (!productFromList) setLoading(true);
        setError("");
        const data = await fetchProductById(id);
        const detailProduct = data?.product || null;
        const sellerName = getSellerName(detailProduct) || (await fetchSellerNameByUserId(detailProduct?.userId || productFromList?.userId));
        if (cancelled) return;
        setProduct(detailProduct ? { ...productFromList, ...detailProduct, sellerName: sellerName || detailProduct.sellerName || productFromList?.sellerName || "" } : productFromList || null);
      } catch (e) {
        if (cancelled) return;
        if (!productFromList) setError(e?.message || "No se pudo cargar el producto");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [id, productFromList]);

  const isFav = product ? favorites.includes(product.id) : false;
  const sellerDisplayName = useMemo(() => getSellerName(product) || "Vendedor", [product]);
  const images = useMemo(() => {
    if (!product) return [];
    const arr = Array.isArray(product.imageUrls) ? product.imageUrls : [];
    const list = arr.filter((u) => typeof u === "string" && u.trim());
    if (list.length) return list;
    if (product.imageUrl) return [product.imageUrl];
    return [];
  }, [product]);
  const sellerInitials = useMemo(() => {
    const name = String(sellerDisplayName).trim();
    const parts = name.split(/\s+/).filter(Boolean);
    const a = parts[0]?.[0] || "V";
    const b = parts[1]?.[0] || parts[0]?.[1] || "D";
    return `${a}${b}`.toUpperCase();
  }, [sellerDisplayName]);

  useEffect(() => {
    setActiveImage(0);
    setShareStatus("");
    setContactMessage("");
  }, [product?.id]);

  const [offerOpen,setOfferOpen] = useState(false);
  const handleContactSeller = async (offer = false) => {
    if (!user) return onRequireAuth();
    if (sending) return;
    setContactMessage("");
    if (offer) return setOfferOpen(true);
    setSending(true);
    try {
      const data = await createOrGetConversation(product.id);
      navigate("/chats/" + data.conversation.id, {
        state: { from: location.pathname }
      });
    } catch (e) {
      setContactMessage(e?.message || "No se pudo contactar con el vendedor");
    } finally {
      setSending(false);
    }
  };

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: product.title, url: window.location.href });
      else {
        await navigator.clipboard.writeText(window.location.href);
        setShareStatus("Enlace copiado");
      }
    } catch (e) {
      if (e.name !== "AbortError") setShareStatus("No se pudo compartir el enlace.");
    }
  };

  const handleBack = () => {
    const from = location.state?.from;
    const path = typeof from === "string" ? from : from?.pathname;
    const target = /^\/(?:$|explore$|unicorn$|favorites$|profile$|stores?$|shop\/|chats(?:\/|$))/.test(path) ? path : "/";
    navigate({pathname: target, search: from?.search, hash: from?.hash}, {
      replace: true, state: { restoreScroll: scrollPositions.current.get(target) || 0 }
    });
  };
  const move = step => setActiveImage(i => (i + step + images.length) % images.length);
  const galleryButtons = images.length > 1 && <>
    <button className="icon-action previous" onClick={() => move(-1)} aria-label="Foto anterior"><ChevronLeft/></button>
    <button className="icon-action next" onClick={() => move(1)} aria-label="Foto siguiente"><ChevronRight/></button>
    <small>{activeImage + 1} / {images.length}</small>
  </>;
  const own = user && String(user.id) === String(product?.userId);
  const propertyType = getPropertyType(product);
  return (
    <main className="market-width product-page">
      <div className="market-heading">
        <button className="market-more" onClick={handleBack}><ArrowLeft size={18}/> Volver</button>
        {product && <div>
          <span role="status">{shareStatus}</span>
          <button className="icon-action" onClick={share} aria-label="Compartir" title="Compartir"><Share2 size={20}/></button>
          <button className="icon-action" onClick={() => toggleFavorite(product.id)} aria-pressed={isFav}
            aria-label={isFav ? "Quitar de favoritos" : "Guardar en favoritos"} title={isFav ? "Quitar de favoritos" : "Guardar en favoritos"}>
            <Heart size={21} fill={isFav ? "currentColor" : "none"}/>
          </button>
        </div>}
      </div>
      {loading ? <div className="market-empty">Cargando producto…</div> : error || !product ?
        <div className="market-empty">{error || "No se ha encontrado el producto."}</div> :
        <div className="product-layout">
          <section aria-label="Fotos">
            <div className="photo-viewer">
              {images.length ? <button className="zoom-action" onClick={() => zoom.current.showModal()} aria-label="Ampliar foto">
                <img src={resolveImageSrc(images[activeImage])} alt={product.title}/><Expand size={18}/>
              </button> : <ImageOff size={40}/>}
              {galleryButtons}
            </div>
            {images.length > 1 && <div className="product-thumbnails">
              {images.map((src, index) => <button key={index} aria-label={"Foto " + (index + 1)}
                aria-pressed={index === activeImage} onClick={() => setActiveImage(index)}>
                <img src={resolveImageSrc(src)} alt=""/>
              </button>)}
            </div>}
            <dialog ref={zoom} className="photo-zoom" aria-label="Foto ampliada" onClick={e => { if (e.target === zoom.current) zoom.current.close(); }}
              onKeyDown={e => { if (e.key === "ArrowLeft") move(-1); if (e.key === "ArrowRight") move(1); }}>
              <img src={resolveImageSrc(images[activeImage])} alt={product.title}/>
              <button className="icon-action close-zoom" onClick={() => zoom.current.close()} aria-label="Cerrar"><X/></button>
              {galleryButtons}
            </dialog>
          </section>
          <section className="product-summary">
            <p>{[product.category, product.subcategory].filter(Boolean).join(" / ")}</p>
            <h1>{product.title}</h1>
            <strong>{priceLabel(product.price)}{isMonthlyRent(product) && <small className="rent-period">/ mes</small>}</strong>
            <div className="product-tags">
              {product.location && <span><MapPin size={16}/> {product.location}</span>}
              {propertyType ? <span><Tag size={16}/> {propertyType.label}</span> : product.condition && <span><Tag size={16}/> {product.condition}</span>}
              {product.stock != null && <span>{product.stock === 0 ? "Agotado" : product.stock + " en stock"}</span>}
            </div>
            {product.description && <p className="product-description">{product.description}</p>}
            <div className="product-seller">
              {product.sellerAvatarUrl ? <img src={resolveImageSrc(product.sellerAvatarUrl)} alt=""/> : <b>{sellerInitials}</b>}
              <div><small>Publicado por</small><strong>{sellerDisplayName}</strong></div>
            </div>
            {own ? <button className="market-primary" onClick={() => navigate("/profile")}>Gestionar mis productos</button> :
              <div className="product-contact">
                <button className="market-primary" disabled={sending} onClick={() => handleContactSeller()}><MessageCircle size={19}/>Chatear</button>
                {product.reserved || product.stock===0 || product.negotiable===false ?
                  <span>{product.reserved?"Reservado":product.stock===0?"Agotado":"Precio fijo"}</span> :
                  <button className="offer" disabled={sending} onClick={() => handleContactSeller(true)}>Hacer oferta</button>}
                {offerOpen && <OfferSheet product={product} close={()=>setOfferOpen(false)} submit={async(amount,note)=>{
                  const id=await negotiate(product.id,"send",null,amount,note);
                  navigate("/chats/"+id,{state:{from:location.pathname}});
                }}/>}
              </div>}
            {contactMessage && <p role="alert">{contactMessage}</p>}
          </section>
        </div>}
    </main>
  );
}
