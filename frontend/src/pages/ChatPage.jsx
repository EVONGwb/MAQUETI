import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Image as ImageIcon, MessageCircle, Send, X } from "lucide-react";
import { getConversationById, getConversationMessages, getUserConversations, markConversationAsRead, resolveImageSrc, sendConversationMessage, subscribeToConversation } from "../services/api";
import { priceLabel } from "../services/format";
import { isMonthlyRent } from "../services/catalog";

export function ChatListPage({ token, user }) {
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const fetchConversations = async () => {
      try {
        const data = await getUserConversations(token);
        setConversations(data.conversations || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    if (token) fetchConversations();
  }, [token]);

  if (loading) return <div className="view-container">Cargando chats...</div>;
  if (error) return <div className="view-container"><div className="error">{error}</div></div>;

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
                  <p className="chat-row-preview">{conv.lastMessage}</p>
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
  const navigate = useNavigate();
  const location = useLocation();
  const [messages, setMessages] = useState([]);
  const [convData, setConvData] = useState(null);
  const [text, setText] = useState(location.state?.draft || "");
  const [notice, setNotice] = useState("");
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const [previewImage, setPreviewImage] = useState(null);

  const fetchChat = async () => {
    try {
      const [convJson, msgJson] = await Promise.all([getConversationById(id, token), getConversationMessages(id, token)]);
      setConvData(convJson.conversation);
      setMessages(msgJson.messages || []);
      markConversationAsRead(id, token).catch(() => {});
    } catch (error) {
      setNotice(error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token && id) fetchChat();
  }, [token, id]);

  useEffect(() => {
    if (!token || !id) return;
    return subscribeToConversation(id, async () => {
      try {
        const data = await getConversationMessages(id, token);
        setMessages(data.messages || []);
      } catch (error) {
        console.error("No se pudieron actualizar los mensajes", error);
      }
    });
  }, [token, id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);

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
    if (sending || (!text.trim() && images.length === 0)) return;

    setNotice("");
    setSending(true);
    try {
      const data = await sendConversationMessage(id, token, { text, images });
      if (data?.message) {
        setMessages((prev) => (prev.some((m) => String(m.id) === String(data.message.id)) ? prev : [...prev, data.message]));
      }
      setText("");
      setImages([]);

    } catch (err) {
      setNotice(err.message);
    } finally {
      setSending(false);
    }
  };

  if (loading) return <div className="view-container">Cargando...</div>;
  if (!convData) return <div role="alert" className="view-container">{notice || "Conversación no encontrada"}</div>;

  const isBuyer = String(convData.buyerId) === String(user?.id);
  const otherName = isBuyer ? convData.sellerName : convData.buyerName;
  const productImg = resolveImageSrc(convData.productImageUrl);
  const handleBack = () => {
    const from = location.state?.from;
    const pathname = typeof from === "string" ? from : from?.pathname;
    const search = typeof from === "object" && from?.search ? from.search : "";
    const hash = typeof from === "object" && from?.hash ? from.hash : "";
    const isSafeAppPath = /^\/(?:$|explore$|unicorn$|favorites$|profile$|shop\/|chats$|product\/)/.test(pathname);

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
          <button className="chat-more-btn" type="button" aria-label="Todos los mensajes" title="Todos los mensajes" onClick={() => navigate("/chats")}>
            <MessageCircle size={19}/>
          </button>
        </div>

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

        <div className="chat-messages">
          {messages.map((message) => {
            const mine = String(message.senderId) === String(user?.id);
            return (
              <div key={message.id} className={`chat-bubble-row ${mine ? "mine" : "other"}`}>
                <div className={`chat-bubble ${mine ? "mine" : "other"}`}>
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
      </form>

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
