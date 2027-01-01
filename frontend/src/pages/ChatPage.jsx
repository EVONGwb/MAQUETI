import {OfferCard} from "../components/Offers";
import {fetchOffers,negotiate} from "../services/api";
import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Image as ImageIcon, MessageCircle, Send, X } from "lucide-react";
import { getConversationById, getConversationMessages, getUserConversations, markConversationAsRead, resolveImageSrc, sendConversationMessage, subscribeToConversation } from "../services/api";
import { priceLabel } from "../services/format";
import { isMonthlyRent } from "../services/catalog";
import { mergeMessages } from "../services/messages";

function useConversationSync(id, token, load, onError) {
  const refresh = useRef(null);
  useEffect(() => {
    if (!token) return;
    let active = true;
    let fetching = false;
    let pending = false;
    const sync = async () => {
      if (!active || document.hidden) return;
      if (fetching) { pending = true; return; }
      fetching = true;
      do {
        pending = false;
        try {
          const apply = await load();
          if (active) apply();
        } catch (error) {
          if (active) onError(error);
        }
      } while (active && pending);
      fetching = false;
    };
    refresh.current = sync;
    const unsubscribe = subscribeToConversation(id, sync);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    void sync();
    return () => {
      active = false;
      refresh.current = null;
      unsubscribe();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
    };
  }, [token, id]);
  return () => refresh.current?.();
}

export function ChatListPage({ token, user }) {
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();

  const retry = useConversationSync(null, token, async () => {
    const data = await getUserConversations(token);
    return () => {
      setConversations(data.conversations || []);
      setError("");
      setLoading(false);
    };
  }, () => {
    setError("No se pudieron cargar los mensajes.");
    setLoading(false);
  });

  if (loading) return <div className="view-container">Cargando chats...</div>;
  if (error) return <div className="view-container"><div className="error" role="alert">{error}</div><button type="button" onClick={retry}>Reintentar</button></div>;

  return (
    <div className="view-container inbox">
      <h2>Mensajes</h2>
      {conversations.length === 0 ? (
        <div className="empty-state">No tienes conversaciones todavía.</div>
      ) : (
        <div className="feed-list">
          {conversations.map((conv) => {
            const isBuyer = String(conv.buyerId) === String(user?.id);
            const otherName = isBuyer ? conv.sellerName : conv.buyerName;
            const img = conv.productImageUrl ? resolveImageSrc(conv.productImageUrl) : "";

            return (
                <button type="button"
                  key={conv.id}
                  className="chat-row"
                  onClick={() => navigate(`/chats/${conv.id}`, { state: { from: { pathname: location.pathname, search: location.search, hash: location.hash } } })}
                >
                <div
                  className="chat-row-thumb placeholder-img"
                  style={img ? { backgroundImage: `url(${img})`, backgroundSize: "cover", backgroundPosition: "center" } : {}}
                ></div>
                <div className="chat-row-details">
                  <h4 className="chat-row-title">{conv.productTitle}</h4>
                  <p className="chat-row-subtitle">Con: {otherName || "Usuario"}</p>
                  <p className="chat-row-preview">{conv.status === "open" ? conv.lastMessage : "Conversación cerrada"}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ChatDetailPage({ token, user }) {
  const { id } = useParams();
  return <Conversation key={user.id + ":" + id} token={token} user={user} id={id}/>;
}

function Conversation({ token, user, id }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [messages, setMessages] = useState([]);
  const [hasOlder, setHasOlder] = useState(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const jumped=useRef(false);
  const [offers,setOffers] = useState(new Map());
  const [convData, setConvData] = useState(null);
  const [suggestions,toggle]=useState(false);
  const [text, setText] = useState(location.state?.draft || "");
  const [notice, setNotice] = useState("");
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const [previewImage, setPreviewImage] = useState(null);

  const [syncError, setSyncError] = useState("");
  const retry = useConversationSync(id, token, async () => {
    const [{ conversation }, { messages: latest, hasMore }, bids] = await Promise.all([
      getConversationById(id, token), getConversationMessages(id, token), fetchOffers(id),
    ]);
    if (![conversation.buyerId, conversation.sellerId].includes(user.id)) throw new Error();
    return () => {
      setConvData(conversation);
      setOffers(new Map(bids.map(b=>[b.message_id,b])));
      setMessages(current => mergeMessages(current, latest));
      setHasOlder(value => value ?? Boolean(hasMore));
      setLoading(false);
      setSyncError("");
      markConversationAsRead(id, user.id, latest).catch(() => {});
    };
  }, () => {
    setSyncError("No se pudo actualizar la conversación.");
    setLoading(false);
  });

  useEffect(() => {
    const selected=document.getElementById("oferta-"+location.state?.offer);
    if(selected && !jumped.current){
      jumped.current=true;
      selected.scrollIntoView({block:"center"});
      return;
    }
    messagesEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages.at(-1)?.id]);

  const loadOlder = async () => {
    if (loadingOlder || !messages.length) return;
    setLoadingOlder(true);
    try {
      const page = await getConversationMessages(id, token, messages[0]);
      setMessages(current => mergeMessages(current, page.messages));
      setHasOlder(page.hasMore);
      setSyncError("");
      markConversationAsRead(id, user.id, page.messages).catch(() => {});
    } catch {
      setSyncError("No se pudieron cargar los mensajes anteriores.");
    } finally { setLoadingOlder(false); }
  };

  const handleImageSelect = (e) => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    if (images.length + files.length > 5) return setNotice("Máximo 5 imágenes por mensaje.");
    if (files.some(file => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024))
      return setNotice("Selecciona imágenes JPG, PNG o WebP de hasta 5 MB.");
    setNotice("");
    setImages((prev) => [...prev, ...files]);
  };

  useEffect(() => {
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [images.length]);

  const removeImage = (index) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (convData?.status !== "open" || sending || (!text.trim() && images.length === 0)) return;

    setNotice("");
    setSending(true);
    try {
      const data = await sendConversationMessage(id, token, { text, images });
      if (data?.message) {
        setMessages(current => mergeMessages(current, [data.message]));
      }
      setText("");
      setImages([]);
    } catch (err) {
      setNotice(err.message);
      retry();
    } finally {
      setSending(false);
    }
  };

  if (loading) return <div className="view-container">Cargando...</div>;
  if (!convData) return <div role="alert" className="view-container">
    <p>{syncError || "Conversación no encontrada"}</p>
    <button type="button" onClick={retry}>Reintentar</button>
    <button type="button" onClick={() => navigate("/chats")}>Volver a mensajes</button>
  </div>;

  const renderBid = bid => <OfferCard key={"bid-"+bid.id} offer={bid} userId={user.id} closed={convData.status!=="open"}
    product={{title:convData.productTitle,price:convData.productPrice,imageUrl:convData.productImageUrl,
      userId:convData.sellerId,category:convData.productCategory,subcategory:convData.productSubcategory}}
    act={async(action,...args)=>{
      try {await negotiate(bid.product_id,action,bid,...args);} finally {retry();}
    }}/>;
  const selectedOffer = Array.from(offers.values()).find(o=>o.id===location.state?.offer);
  const isBuyer = String(convData.buyerId) === String(user?.id);
  const otherName = isBuyer ? convData.sellerName : convData.buyerName;
  const productImg = resolveImageSrc(convData.productImageUrl);
  const handleBack = () => {
    const from = location.state?.from;
    const pathname = typeof from === "string" ? from : from?.pathname;
    const search = typeof from === "object" && from?.search ? from.search : "";
    const hash = typeof from === "object" && from?.hash ? from.hash : "";
    const isSafeAppPath = /^\/(?:$|explore$|unicorn$|favorites$|offers$|profile$|shop\/|chats$|product\/)/.test(pathname);

    navigate(isSafeAppPath ? `${pathname}${search}${hash}` : "/chats", { replace: true });
  };

  return (
    <div className="chat-page">
      <main className="chat-main">
        <div className="chat-inline-head">
          <button className="chat-back-btn" onClick={handleBack} type="button" aria-label="Volver">
            <ArrowLeft size={20}/>
          </button>
          <div className="chat-header-info">
            <h1>{otherName}</h1>
          </div>
          <button className="chat-more-btn" type="button" aria-label="Respuestas rápidas" title="Respuestas rápidas" aria-expanded={suggestions} onClick={()=>toggle(!suggestions)}>
            <MessageCircle size={19}/>
          </button>
        </div>

        {suggestions && <div className="mq-options">
          {["¿Sigue disponible?","¿Dónde podemos quedar?","¿Es negociable?","Sí, está disponible."].map(reply=>
            <button type="button" key={reply} onClick={()=>{setText(t=>[t,reply].filter(Boolean).join(" "));toggle(false);}}>{reply}</button>)}
          <button type="button" onClick={()=>navigate("/chats")}>Todos los mensajes</button>
        </div>}
        <div className="chat-product-banner">
          <button
            className="chat-product-mini"
            type="button"
            onClick={() => {
              if (convData.productId) {
                navigate(`/product/${convData.productId}`, {
                  state: { from: { pathname: location.pathname, search: location.search, hash: location.hash } },
                });
              }
            }}
          >
            <img className="chat-product-thumb" src={productImg} alt={convData.productTitle} />
            <div>
              <strong>{convData.productTitle}</strong>
              <p>Precio: {priceLabel(convData.productPrice)}{isMonthlyRent({category: convData.productCategory, subcategory: convData.productSubcategory}) ? " / mes" : ""}</p>
            </div>
            {convData.productId ? <span className="chat-product-open">Ver</span> : null}
          </button>
        </div>

        {hasOlder && <button className="market-more" type="button" disabled={loadingOlder} onClick={loadOlder}>
          {loadingOlder ? "Cargando…" : "Mensajes anteriores"}
        </button>}
        {syncError && <p className="chat-notice" role="alert">{syncError} <button type="button" onClick={retry}>Reintentar</button></p>}
        <div className="chat-messages" role="log" aria-label="Mensajes">
          {selectedOffer && !messages.some(m=>m.id===selectedOffer.message_id) && renderBid(selectedOffer)}
          {messages.map((message) => {
            const bid=offers.get(message.id);
            if(bid) return renderBid(bid);
            const mine = String(message.senderId) === String(user?.id);
            return (
              <div key={message.id} className={`chat-bubble-row ${mine ? "mine" : "other"}`}>
                <div className={`chat-bubble ${mine ? "mine" : "other"}`}>
                  {message.missingImage && <p>No se pudo cargar un adjunto.</p>}
                  {message.text ? <p>{message.text}</p> : null}
                  {Array.isArray(message.images) && message.images.length > 0 ? (
                    <div className="chat-images">
                      {message.images.map((img, i) => {
                        const src = resolveImageSrc(img);
                        return <img key={i} src={src} alt="adjunto" onClick={() => setPreviewImage(src)} />;
                      })}
                    </div>
                  ) : null}
                  <span>{new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>
      </main>

      {convData.status !== "open" ? <div className="chat-composer" role="status"><span style={{gridColumn: "1 / -1"}}>Esta conversación está cerrada.</span></div> :
      <form className="chat-composer" onSubmit={handleSend}>
        {notice && <span className="chat-notice" role="alert">{notice}</span>}
        {images.length > 0 && <div className="chat-files">{images.map((image, index) => (
          <button type="button" key={index} disabled={sending} onClick={() => removeImage(index)} aria-label={"Quitar " + image.name}>
            <span>{image.name}</span><X size={15}/>
          </button>
        ))}</div>}
        <input type="file" multiple accept="image/jpeg,image/png,image/webp" ref={fileInputRef} style={{ display: "none" }} onChange={handleImageSelect} />
        <button className="chat-attach-btn" type="button" aria-label="Adjuntar fotos" disabled={sending} onClick={() => fileInputRef.current?.click()}>
          <ImageIcon size={18} />
        </button>
        <input
          type="text"
          placeholder="Escribe un mensaje..."
          aria-label="Mensaje"
          disabled={sending}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="chat-send-btn" aria-label="Enviar mensaje" disabled={sending || (!text.trim() && images.length === 0)} type="submit">
          <Send size={18} />
        </button>
      </form>}

      {previewImage ? (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.9)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center" }} onClick={() => setPreviewImage(null)}>
          <button style={{ position: "absolute", top: "20px", right: "20px", background: "none", border: "none", color: "white", cursor: "pointer" }} onClick={() => setPreviewImage(null)} type="button">
            <X size={32} />
          </button>
          <img src={previewImage} alt="Preview" style={{ maxWidth: "90%", maxHeight: "90%", objectFit: "contain" }} />
        </div>
      ) : null}
    </div>
  );
}
