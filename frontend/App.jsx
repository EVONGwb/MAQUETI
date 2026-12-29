import React, { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, Star, Image as ImageIcon, UserRound, X } from "lucide-react";
import HomePage from "./src/pages/Home";
import ProductDetailPage from "./src/pages/ProductDetail";
import BottomNav from "./src/components/BottomNav";
import AuthPrompt from "./src/components/AuthPrompt";
import PublicStorePage from "./src/pages/PublicStore";
import AdminLogin from "./src/pages/admin/AdminLogin";
import GlobalSearchHeader from "./src/components/GlobalSearchHeader";
import InstallPrompt from "./src/components/InstallPrompt";
import { createProduct, fetchMyProducts as loadMyProducts, fetchProducts, getCurrentProfile, uploadProductImage } from "./src/services/api";
import { categoryNames, initialFilters, propertyTypes, validateListing } from "./src/services/catalog";
import { isRecoveryLink, requireSupabase } from "./src/services/supabase";
import { fcfaToEuro, priceLabel } from "./src/services/format";

const ChatListPage = lazy(() => import("./src/pages/ChatPage").then(module => ({ default: module.ChatListPage })));
const ChatDetailPage = lazy(() => import("./src/pages/ChatPage").then(module => ({ default: module.ChatDetailPage })));
const StoreHub = lazy(() => import("./src/pages/StoreHub"));
const ProfilePage = lazy(() => import("./src/pages/Profile"));
const PromoteProductPage = lazy(() => import("./src/pages/PromoteProduct"));
const AdminDashboard = lazy(() => import("./src/pages/admin/AdminDashboard"));
const AdminManage = lazy(() => import("./src/pages/admin/AdminManage"));
const AdminSettingsAudit = lazy(() => import("./src/pages/admin/AdminSettingsAudit"));

const AuthRequiredView = ({ title, message, onLogin }) => (
  <main className="market-empty">
    <UserRound size={36}/>
    <h2>{title}</h2>
    <p>{message}</p>
    <button className="market-primary" type="button" onClick={onLogin}>Acceder a mi cuenta</button>
  </main>
);

const InventoryView = ({ myProducts }) => {
  const total = myProducts.length;
  const low = myProducts.filter((p) => Number(p.stock || 0) > 0 && Number(p.stock || 0) < 3).length;

  return (
    <div className="view-container">
      <h2>Inventario</h2>
      <div className="inventory-metrics">
        <div className="metric">
          <span>Total</span>
          <strong>{total}</strong>
        </div>
        <div className={`metric ${low ? "alert" : ""}`}>
          <span>Stock bajo</span>
          <strong>{low}</strong>
        </div>
      </div>

      {myProducts.length === 0 ? <div className="empty-state">No hay productos en tu inventario.</div> : null}
      <div className="inventory-list">
        {myProducts.map((p) => {
          const s = p.stock === null || p.stock === undefined ? null : Number(p.stock);
          const status = s === null ? { cls: "in-stock", label: "Sin especificar" } : s === 0 ? { cls: "out-stock", label: "Agotado" } : { cls: "in-stock", label: `En stock (${s})` };
          return (
            <div key={p.id} className="inventory-item">
              <div className="inv-info">
                <h4>{p.title}</h4>
                <p>{p.sku ? `SKU: ${p.sku}` : `Categoría: ${p.category || "Otros"}`}</p>
              </div>
              <div className={`inv-status ${status.cls}`}>{status.label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const AddProductView = ({ token, onCreated }) => {
  const location = useLocation();
  const presetProperty = propertyTypes.find(type => type.id === new URLSearchParams(location.search).get("tipo"))?.label || "";
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [stock, setStock] = useState("");
  const [category, setCategory] = useState(() => presetProperty ? "Inmuebles" : "Otros");
  const [subcategory, setSubcategory] = useState(presetProperty);
  const [condition, setCondition] = useState("Como nuevo");
  const [customCondition, setCustomCondition] = useState("");
  const [city, setCity] = useState("");
  const [customCity, setCustomCity] = useState("");
  const [sku, setSku] = useState("");
  const [message, setMessage] = useState("");
  const [images, setImages] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [limitInfo, setLimitInfo] = useState(null);
  const [touched, setTouched] = useState({ title: false, price: false });
  const navigate = useNavigate();

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    if (files.some(file => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024)) {
      e.target.value = "";
      setMessage("Usa imágenes JPG, PNG o WebP de hasta 5 MB.");
      return;
    }
    setMessage("");

    setImages((prev) => {
      const next = [...prev];
      for (const file of files) {
        if (next.length >= 5) break;
        if (!file) continue;
        const preview = URL.createObjectURL(file);
        next.push({ file, preview });
      }
      return next;
    });

    e.target.value = "";
  };

  const removeImageAt = (index) => {
    setImages((prev) => {
      const next = prev.slice();
      const item = next[index];
      if (item?.preview) {
        try {
          URL.revokeObjectURL(item.preview);
        } catch {
          undefined;
        }
      }
      next.splice(index, 1);
      return next;
    });
  };

  const moveImage = (from, to) => {
    setImages((prev) => {
      if (from === to) return prev;
      if (from < 0 || from >= prev.length) return prev;
      if (to < 0 || to >= prev.length) return prev;
      const next = prev.slice();
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const makePrimary = (index) => {
    setImages((prev) => {
      if (index <= 0 || index >= prev.length) return prev;
      const next = prev.slice();
      const [item] = next.splice(index, 1);
      next.unshift(item);
      return next;
    });
  };

  const removeAllImages = () => {
    setImages((prev) => {
      for (const item of prev) {
        if (item?.preview) {
          try {
            URL.revokeObjectURL(item.preview);
          } catch {
            undefined;
          }
        }
      }
      return [];
    });
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (uploading) return;
    setUploading(true);
    setMessage("");
    setLimitInfo(null);

    try {
      const cleanTitle = String(title || "").trim();
      const finalCondition = category === "Inmuebles" ? "Inmueble" : condition === "Otro" ? String(customCondition || "").trim() : String(condition || "").trim();
      const finalLocation = city === "Otra" ? String(customCity || "").trim() : String(city || "").trim();

      const priceValue = validateListing({ title, price, category, subcategory, location: finalLocation, stock });
      if (!finalCondition) throw new Error("Selecciona una condición.");

      const filesToUpload = images.map((x) => x?.file).filter(Boolean).slice(0, 5);
      const uploadedUrls = [];
      for (const file of filesToUpload) {
        const url = await uploadProductImage(file);
        if (!url) throw new Error("No se pudo subir la imagen");
        uploadedUrls.push(url);
      }

      const data = await createProduct({
          title: cleanTitle,
          price: fcfaToEuro(priceValue),
          description: description || null,
          stock: category === "Inmuebles" || stock === "" ? null : Number(stock),
          category,
          subcategory: subcategory || null,
          condition: finalCondition,
          location: finalLocation || null,
          sku: category === "Inmuebles" ? null : sku.trim() || null,
          imageUrl: uploadedUrls[0] || null,
          imageUrls: uploadedUrls,
      });
      
      setMessage(data.message || "Producto creado");
      setTitle("");
      setPrice("");
      setDescription("");
      setStock("");
      setCategory("Otros");
      setSubcategory("");
      setCondition("Como nuevo");
      setCustomCondition("");
      setCity("");
      setCustomCity("");
      setSku("");
      removeAllImages();
      await Promise.resolve(onCreated?.());
      navigate("/profile");
    } catch (err) {
      if (err?.code === "PRODUCT_LIMIT_REACHED" || String(err?.message || "").includes("product_limit_reached")) setLimitInfo({ limit: 10 });
      setMessage(err?.message || "Error al crear producto");
    } finally {
      setUploading(false);
    }
  };

  const conditionOptions = ["Nuevo", "Como nuevo", "Buen estado", "Aceptable", "Otro"];
  const titleMax = 70;
  const descMax = 650;
  const cleanTitle = String(title || "").trim();
  const cleanDescription = String(description || "");
  const catLabel = subcategory ? `${category} > ${subcategory}` : category;
  const previewImage = images[0]?.preview || "";
  const categories = categoryNames;
  const subcategoryMap = {
    Tecnología: ["Móviles", "Ordenadores", "Consolas", "Audio", "TV y vídeo", "Accesorios", "Wearables", "Componentes", "Otros"],
    Moda: ["Hombre", "Mujer", "Niños", "Zapatos", "Bolsos", "Relojes", "Accesorios", "Otros"],
    Hogar: ["Muebles", "Decoración", "Cocina", "Electrodomésticos", "Jardín", "Limpieza", "Iluminación", "Otros"],
    Motor: ["Coches", "Motos", "Recambios", "Accesorios", "Neumáticos", "Herramientas", "Otros"],
    Gaming: ["Consolas", "Juegos", "PC Gaming", "Mandos", "Accesorios", "Coleccionables", "Otros"],
    Deporte: ["Fitness", "Fútbol", "Running", "Ciclismo", "Outdoor", "Natación", "Otros"],
    Belleza: ["Perfumes", "Maquillaje", "Cuidado facial", "Cuidado capilar", "Cuidado corporal", "Otros"],
    Coleccionismo: ["Trading Cards", "Figuras", "Vintage", "Comics", "Arte", "Monedas", "Otros"],
    Niños: ["Ropa", "Juguetes", "Carritos", "Sillas", "Higiene", "Otros"],
    Mascotas: ["Accesorios", "Alimentación", "Higiene", "Transportines", "Otros"],
    Servicios: ["Reparaciones", "Mudanzas", "Clases", "Eventos", "Otros"],
    Inmuebles: propertyTypes.map(type => type.label),
    Otros: ["General"],
  };
  const subOptions = subcategoryMap[category] || [];
  const cities = ["Malabo", "Bata", "Ebebiyín", "Mongomo", "Evinayong", "Niefang", "Añisok", "Aconibe", "Micomiseng", "Mbini", "Kogo", "Luba", "Baney", "Riaba", "Otra"];
  const titleError = touched.title && String(title || "").trim().length < 3 ? "Mínimo 3 caracteres" : "";
  const priceValue = Number(String(price || "").replace(",", "."));
  const priceError = touched.price && (!Number.isFinite(priceValue) || priceValue <= 0) ? "Precio inválido" : "";
  const canSubmit = cleanTitle.length >= 3 && cleanTitle.length <= titleMax && Number.isFinite(priceValue) && priceValue > 0 && !uploading;

  return (
    <div className="view-container post-view">
      <div className="post-header">
        <div>
          <h2>{category === "Inmuebles" ? "Publicar inmueble" : "Publicar producto"}</h2>
        </div>
      </div>

      <div className="post-preview">
        <div className="post-preview-media" style={previewImage ? { backgroundImage: `url(${previewImage})` } : {}}>
          {!previewImage ? (
            <div className="post-preview-empty">
              <ImageIcon size={18} />
              Vista previa
            </div>
          ) : null}
        </div>
        <div className="post-preview-info">
          <div className="post-preview-title">{cleanTitle || (category === "Inmuebles" ? "Título del inmueble" : "Título del producto")}</div>
          <div className="post-preview-meta">
            <span className="post-preview-price">{Number.isFinite(priceValue) && priceValue > 0 ? priceLabel(fcfaToEuro(priceValue)) : "0 FCFA"}</span>
            <span className="post-preview-dot">•</span>
            <span className="post-preview-cat">{catLabel || "Otros"}{category === "Inmuebles" && subcategory === "Viviendas en alquiler" ? " · precio mensual" : ""}</span>
          </div>
        </div>
      </div>

      {limitInfo ? (
        <div className="post-limit">
          <div className="post-limit-title">Límite alcanzado</div>
          <div className="post-limit-text">
            Los usuarios normales pueden publicar hasta {limitInfo.limit || "X"} productos. Para publicar sin límite, activa el modo Tienda.
          </div>
          <button className="primary-btn" type="button" onClick={() => navigate("/store")}>
            Ir a Tienda
          </button>
        </div>
      ) : null}

      <form className="post-form" onSubmit={handleCreate}>
        <div className="post-card">
          <div className="post-card-head">
            <div className="post-card-title">{`Fotos (${images.length}/5)`}</div>
            {images.length ? (
              <button className="post-link" type="button" onClick={removeAllImages}>
                Quitar todas
              </button>
            ) : null}
          </div>

          <div className="post-photos">
            {images.map((img, idx) => (
              <div key={img.preview} className="post-photo-item" style={{ backgroundImage: `url(${img.preview})` }}>
                {idx === 0 ? <div className="post-photo-badge">Principal</div> : null}
                <button className="post-photo-remove" type="button" onClick={() => removeImageAt(idx)} aria-label="Quitar foto">
                  <X size={16} />
                </button>
                <div className="post-photo-actions">
                  <button className="post-photo-action-btn" type="button" onClick={() => makePrimary(idx)} aria-label="Hacer principal" disabled={idx === 0}>
                    <Star size={16} />
                  </button>
                  <button className="post-photo-action-btn" type="button" onClick={() => moveImage(idx, idx - 1)} aria-label="Mover a la izquierda" disabled={idx === 0}>
                    <ChevronLeft size={16} />
                  </button>
                  <button className="post-photo-action-btn" type="button" onClick={() => moveImage(idx, idx + 1)} aria-label="Mover a la derecha" disabled={idx === images.length - 1}>
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            ))}

            {images.length < 5 ? (
              <label className="post-photo-add">
                <span className="post-photo-add-inner">
                  <ImageIcon size={20} />
                  Añadir
                </span>
                <input type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={handleImageChange} />
              </label>
            ) : null}
          </div>
          <div className="post-hint">JPG, PNG o WebP · Máximo 5 MB por foto</div>
        </div>

        <div className="post-card">
          <div className="post-card-title">Detalles</div>
          <div className="post-fields">
            <div className="post-field">
              <div className="post-label">
                Título <span className={`post-count ${cleanTitle.length > titleMax ? "bad" : ""}`}>{cleanTitle.length}/{titleMax}</span>
              </div>
              <input
                className="post-input"
                aria-label="Título"
                maxLength={titleMax}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, title: true }))}
                placeholder={category === "Inmuebles" ? "Ej: Casa familiar con patio en Malabo" : "Ej: iPhone 13 Pro 128GB"}
                autoComplete="off"
              />
              {titleError || cleanTitle.length > titleMax ? (
                <div className="post-hint error">{titleError || `Máximo ${titleMax} caracteres`}</div>
              ) : (
                <div className="post-hint">Que sea corto y claro.</div>
              )}
            </div>

            <div className="post-grid2">
              <div className="post-field">
                <div className="post-label">{category === "Inmuebles" && subcategory === "Viviendas en alquiler" ? "Alquiler mensual" : "Precio"}</div>
                <div className="post-money">
                  <span className="post-money-prefix">FCFA</span>
                  <input
                    className="post-input"
                    aria-label="Precio en FCFA"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    onBlur={() => setTouched((t) => ({ ...t, price: true }))}
                    placeholder="0"
                    inputMode="numeric"
                    autoComplete="off"
                  />
                </div>
                {priceError ? <div className="post-hint error">{priceError}</div> : <div className="post-hint">{category === "Inmuebles" && subcategory === "Viviendas en alquiler" ? "Indica el alquiler mensual en FCFA." : "Pon un precio competitivo."}</div>}
              </div>

              <div className="post-field">
                {category === "Inmuebles" ? <div className="post-label">Tipo de publicación</div> : <div className="post-label">Condición</div>}
                {category === "Inmuebles" ? <p className="post-hint">Indica en el título o la descripción las habitaciones, superficie, servicios, condiciones y forma de contacto.</p> : <>
                <div className="post-segment">
                  {conditionOptions.map((opt) => (
                    <button key={opt} className={`post-pill ${condition === opt ? "active" : ""}`} type="button" onClick={() => setCondition(opt)}>
                      {opt}
                    </button>
                  ))}
                </div>
                {condition === "Otro" ? (
                  <input className="post-input" value={customCondition} onChange={(e) => setCustomCondition(e.target.value)} placeholder="Especifica la condición" />
                ) : null}
                </>}
              </div>
            </div>

            <div className="post-grid2">
              <div className="post-field">
                <div className="post-label">{category === "Inmuebles" ? "Categoría y tipo de anuncio" : "Categoría"}</div>
                <select
                  className="post-input"
                  value={category}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCategory(next || "Otros");
                    setSubcategory("");
                  }}
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select className="post-input" value={subcategory} onChange={(e) => setSubcategory(e.target.value)} aria-label={category === "Inmuebles" ? "Tipo de inmueble" : "Subcategoría"}>
                  <option value="">{category === "Inmuebles" ? "Selecciona un tipo (obligatorio)" : "Sin subcategoría"}</option>
                  {subOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="post-field">
                <div className="post-label">Ubicación {category === "Inmuebles" ? "(obligatoria)" : "(opcional)"}</div>
                <select className="post-input" value={city} onChange={(e) => setCity(e.target.value)} aria-label="Ciudad">
                  <option value="">Selecciona ciudad</option>
                  {cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                {city === "Otra" ? (
                  <input className="post-input" value={customCity} onChange={(e) => setCustomCity(e.target.value)} placeholder="Escribe tu ciudad" autoComplete="off" />
                ) : null}
              </div>
            </div>

            {category !== "Inmuebles" && <details className="post-advanced">
              <summary className="post-advanced-summary">Opciones avanzadas</summary>
              <div className="post-grid2">
                <div className="post-field">
                  <div className="post-label">Stock (opcional)</div>
                  <input className="post-input" value={stock} onChange={(e) => setStock(e.target.value)} placeholder="Ej: 3" inputMode="numeric" />
                </div>
                <div className="post-field">
                  <div className="post-label">SKU (opcional)</div>
                  <input className="post-input" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="Ej: IP13-128" autoComplete="off" />
                </div>
              </div>
            </details>}

            <div className="post-field">
              <div className="post-label">
                Descripción (opcional) <span className={`post-count ${cleanDescription.length > descMax ? "bad" : ""}`}>{cleanDescription.length}/{descMax}</span>
              </div>
              <textarea
                className="post-textarea"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={category === "Inmuebles" ? "Describe las habitaciones, superficie, servicios, condiciones y forma de contacto." : "Añade detalles, estado, entrega, etc."}
              />
              {cleanDescription.length > descMax ? <div className="post-hint error">{`Máximo ${descMax} caracteres`}</div> : null}
            </div>
          </div>
        </div>

        <div className="post-footer">
          <button type="submit" className="primary-btn post-submit" disabled={!canSubmit}>
            {uploading ? "Publicando..." : "Publicar"}
          </button>
          {message ? <div className="post-msg" role="status">{message}</div> : null}
        </div>
      </form>
    </div>
  );
};

function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [token, setToken] = useState("");
  const [user, setUser] = useState(null);
  const isLogged = Boolean(user);
  const requestId = useRef(0);
  const [products, setProducts] = useState([]);
  const [myProducts, setMyProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAuth, setShowAuth] = useState(false);
  const [authReason, setAuthReason] = useState("");
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("");
  const [filters, setFilters] = useState(initialFilters);
  const [authError, setAuthError] = useState("");
  const content = useRef(null);
  const scrollPositions = useRef(new Map());
  const authDestination = useRef("");
  const favoritesKey = user ? "favorites:" + user.id : "favorites";
  const [savedList, setSavedList] = useState(null);
  const favorites = useMemo(() => {
    if (savedList?.key === favoritesKey) return savedList.items;
    try {
      const saved = JSON.parse(localStorage.getItem(favoritesKey));
      return Array.isArray(saved) ? saved : [];
    } catch { return []; }
  }, [favoritesKey, savedList]);

  const navigate = useNavigate();

  useEffect(() => {
    if (!savedList) return;
    try { localStorage.setItem(savedList.key, JSON.stringify(savedList.items)); } catch {}
  }, [savedList]);

  const toggleFavorite = (id) => {
    setSavedList({
      key: favoritesKey,
      items: favorites.includes(id) ? favorites.filter(favId => favId !== id) : [...favorites, id],
    });
  };
  const location = useLocation();

  const cities = useMemo(() => [...new Set(products.map(p => p.location?.trim()).filter(Boolean))].sort(), [products]);
  const resetCatalog = () => {
    setFilters(initialFilters);
    setActiveCategory("");
    setSearch("");
  };
  const rememberScroll = (event) => {
    const positions = scrollPositions.current;
    if (positions.size > 40) positions.delete(positions.keys().next().value);
    positions.set(location.key, event.currentTarget.scrollTop);
    positions.set(location.pathname, event.currentTarget.scrollTop);
  };
  useLayoutEffect(() => {
    const element = content.current;
    const top = scrollPositions.current.get(location.key) ?? location.state?.restoreScroll ?? 0;
    element.scrollTop = top;
    if (!top || element.scrollTop >= top || !element.firstElementChild) return;
    // The catalog can grow after the initial render as stores and listings load.
    const observer = new ResizeObserver(() => {
      element.scrollTop = top;
      if (element.scrollTop >= top) observer.disconnect();
    });
    observer.observe(element.firstElementChild);
    const stop = () => observer.disconnect();
    element.addEventListener("wheel", stop);
    element.addEventListener("touchstart", stop);
    return () => {
      stop();
      element.removeEventListener("wheel", stop);
      element.removeEventListener("touchstart", stop);
    };
  }, [location.key]);

  const openAuth = useCallback((reason, destination = location.pathname + location.search) => {
    authDestination.current = destination;
    setAuthMode("login");
    setAuthError("");
    setAuthReason(reason || "");
    setShowAuth(true);
  }, [location.pathname, location.search]);

  const closeAuth = () => {
    authDestination.current = "";
    setAuthMode("login");
    setShowAuth(false);
    setAuthReason("");
    setAuthError("");
  };

  const refreshData = useCallback(async (tkn, usr, updateProfile = true) => {
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const { products: all } = await fetchProducts();
      if (id !== requestId.current) return;
      setProducts(all || []);
      if (tkn && usr?.id) {
        const [mine, profile] = await Promise.all([loadMyProducts(), updateProfile ? getCurrentProfile() : usr]);
        if (id !== requestId.current || profile?.id !== usr.id) return;
        setMyProducts(mine);
        if (updateProfile) setUser(profile);
      }
    } catch (e) {
      if (id === requestId.current) setError(e?.message || "Error al cargar datos");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let revision = 0;
    let currentId;
    let timer;
    let recovery = isRecoveryLink;
    const client = requireSupabase();
    try {
      for (const key of ["token", "userName", "userAvatarUrl", "userBannerUrl", "userThemeColor"]) {
        localStorage.removeItem(key);
      }
    } catch { /* Private browsing can block storage. */ }
    // A mail link opened over the same URL only changes the fragment. Re-run the SDK callback.
    const handleAuthLink = () => {
      const params = new URLSearchParams(window.location.hash.slice(1));
      if (params.has("access_token") || params.has("error_description") || params.has("error_code")) {
        window.location.reload();
      }
    };
    window.addEventListener("hashchange", handleAuthLink);
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.has("error_code") || hash.has("error_description")) {
      setAuthError("El enlace ha caducado o no es válido. Solicita uno nuevo.");
      setShowAuth(true);
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
    const hydrate = async (session, version) => {
      let profile = null;
      if (session) {
        try {
          profile = await getCurrentProfile();
          if (version !== revision) return;
          if (!profile || profile.status !== "active" || profile.authUserId !== session.user.id) {
            setAuthError(profile?.status && profile.status !== "active" ? "Esta cuenta está suspendida." : "Confirma tu correo para acceder al perfil de MAQUETI.");
            setShowAuth(true);
            profile = null;
          }
        } catch {
          if (version !== revision) return;
          setAuthError("No se pudo cargar tu cuenta. Vuelve a iniciar sesión.");
          setShowAuth(true);
        }
      }
      currentId = profile ? session.user.id : null;
      setToken(profile ? session.access_token : "");
      setUser(profile);
      setAuthReady(true);
      if (recovery) {
        if (profile && !window.location.hash) {
          setAuthMode("recovery");
        } else {
          window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
          setAuthError("No se pudo validar el enlace de recuperación. Solicita uno nuevo.");
        }
        setShowAuth(true);
      }
      recovery = false;
      void refreshData(session?.access_token, profile, false);
    };

    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (session && session.user.id === currentId && event !== "SIGNED_IN") {
        setToken(session.access_token);
        return;
      }
      if (event === "SIGNED_OUT" || (currentId && currentId !== session?.user.id)) {
        setSearch("");
        setFilters(initialFilters);
        setActiveCategory("");
        setSavedList(null);
        setAuthMode("login");
        setShowAuth(false);
        authDestination.current = "";
      }
      if (!session || session.user.id !== currentId) {
        setUser(null);
        setToken("");
        setMyProducts([]);
        currentId = undefined;
      }
      ++requestId.current;
      const version = ++revision;
      // Do not call another Supabase Auth method while the SDK holds its session lock.
      window.clearTimeout(timer);
      timer = window.setTimeout(() => hydrate(session, version), 0);
    });
    return () => {
      ++revision;
      ++requestId.current;
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", handleAuthLink);
      subscription.unsubscribe();
    };
  }, [refreshData]);

  useEffect(() => {
    if (!isLogged || !showAuth || authMode === "recovery") return;
    const destination = authDestination.current;
    closeAuth();
    if (destination && destination !== location.pathname + location.search) navigate(destination);
  }, [isLogged, showAuth, authMode, location.pathname, location.search, navigate]);

  const handleLogout = async () => {
    const { error: logoutError } = await requireSupabase().auth.signOut({ scope: "local" });
    if (logoutError) {
      window.alert("No se pudo cerrar la sesión. Comprueba tu conexión y vuelve a intentarlo.");
      return;
    }
    navigate("/", { replace: true });
  };

  const activePath = location.pathname;
  const isAdmin = Boolean(user?.isAdmin);
  const pendingProperty = propertyTypes.find(type => type.id === new URLSearchParams(location.search).get("tipo"));
  const hideNav = activePath === "/login" || activePath.startsWith("/admin");
  const catalogProps = { products, search, setSearch, activeCategory, setActiveCategory, loading, error, toggleFavorite, favorites, user, openAuth, filters, setFilters, cities, resetCatalog };

  return (
    <div className={hideNav && activePath !== "/login" ? "app-layout" : "app-layout marketplace"}>
      {!hideNav && (
        <GlobalSearchHeader
          key={user?.id ?? "guest"}
          search={search}
          setSearch={setSearch}
          products={products}
          openAuth={openAuth}
          user={user}
          resetCatalog={resetCatalog}
          savedCount={favorites.filter(id => products.some(p => p.id === id)).length}
          city={filters.city}
          cities={cities}
          changeCity={city => {
            setFilters({ ...filters, city });
            if (!["/", "/explore"].includes(activePath)) navigate("/explore");
          }}
        />
      )}
      <div className="main-content" ref={content} onScroll={rememberScroll}>
        <Suspense fallback={<div className="market-empty" role="status">Cargando…</div>}>
        {!authReady && !["/", "/explore", "/stores", "/favorites"].includes(activePath) ?
          <div className="market-empty" role="status">Comprobando sesión…</div> :
        <Routes>
          <Route path="/login" element={<AdminLogin isLogged={isLogged} user={user} openAuth={openAuth} />} />
          <Route
            path="/admin"
            element={
              !isLogged ? (
                <Navigate to={`/login?redirect=${encodeURIComponent("/admin")}`} replace />
              ) : !isAdmin ? (
                <div className="view-container">
                  <h2>Acceso admin requerido</h2>
                  <div className="empty-state">Tu cuenta no tiene permisos de administrador.</div>
                </div>
              ) : (
                <AdminDashboard user={user} onLogout={handleLogout} />
              )
            }
          />
          <Route
            path="/admin/manage/:module"
            element={
              !isLogged ? (
                <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />
              ) : !isAdmin ? (
                <div className="view-container">
                  <h2>Acceso admin requerido</h2>
                  <div className="empty-state">Tu cuenta no tiene permisos de administrador.</div>
                </div>
              ) : (
                <AdminManage token={token} user={user} onLogout={handleLogout} />
              )
            }
          />
          <Route
            path="/admin/settings-audit"
            element={
              !isLogged ? (
                <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />
              ) : !isAdmin ? (
                <div className="view-container">
                  <h2>Acceso admin requerido</h2>
                  <div className="empty-state">Tu cuenta no tiene permisos de administrador.</div>
                </div>
              ) : (
                <AdminSettingsAudit token={token} user={user} onLogout={handleLogout} />
              )
            }
          />
          {["/", "/unicorn", "/explore", "/favorites", "/stores"].map(path => (
            <Route key={path} path={path} element={<HomePage key={path} {...catalogProps} />} />
          ))}
          <Route path="/shop/:slug" element={<PublicStorePage favorites={favorites} toggleFavorite={toggleFavorite}/>} />
          <Route
            path="/add"
            element={
              isLogged ? <AddProductView key={pendingProperty?.id} token={token} onCreated={() => refreshData(token, user)} /> : <AuthRequiredView
                title={pendingProperty ? "Publicar " + pendingProperty.label.toLowerCase() : "Subir Producto"}
                message={pendingProperty ? "Crea tu anuncio inmobiliario y conecta directamente con compradores o inquilinos." : "Regístrate o inicia sesión para publicar productos."}
                onLogin={() => openAuth(pendingProperty ? "Inicia sesión para publicar tu anuncio inmobiliario." : "Regístrate o inicia sesión para publicar productos.", activePath + location.search)}
              />
            }
          />
          <Route
            path="/inventory"
            element={
              isLogged ? <InventoryView myProducts={myProducts} /> : <AuthRequiredView title="Inventario" message="Regístrate o inicia sesión para ver tu inventario." onLogin={() => openAuth("Regístrate o inicia sesión para ver tu inventario.")} />
            }
          />
          <Route
            path="/store"
            element={
              isLogged ? (
                <StoreHub token={token} user={user} myProducts={myProducts} refreshData={refreshData} onRequireAuth={(msg) => openAuth(msg)} />
              ) : (
                <AuthRequiredView title="Mi Tienda" message="Regístrate o inicia sesión para acceder a tu tienda." onLogin={() => openAuth("Regístrate o inicia sesión para acceder a tu tienda.")} />
              )
            }
          />
          <Route
            path="/profile"
            element={
              isLogged ? (
                <ProfilePage user={user} myProducts={myProducts} token={token} refreshData={refreshData} onLogout={handleLogout} />
              ) : (
                <AuthRequiredView title="Perfil" message="Regístrate o inicia sesión para acceder a tu perfil." onLogin={() => openAuth("Regístrate o inicia sesión para acceder a tu perfil.")} />
              )
            }
          />
          <Route
            path="/promote"
            element={
              isLogged ? (
                <PromoteProductPage token={token} myProducts={myProducts} />
              ) : (
                <AuthRequiredView title="Promocionar" message="Regístrate o inicia sesión para promocionar productos." onLogin={() => openAuth("Regístrate o inicia sesión para promocionar productos.")} />
              )
            }
          />
          <Route path="/product/:id" element={<ProductDetailPage user={user} scrollPositions={scrollPositions} products={products} toggleFavorite={toggleFavorite} favorites={favorites} onRequireAuth={() => openAuth("Regístrate o inicia sesión para chatear con el vendedor.")} />} />
          <Route
            path="/chats"
            element={
              isLogged ? <ChatListPage key={user.id} token={token} user={user} /> : <AuthRequiredView title="Mensajes" message="Regístrate o inicia sesión para ver tus chats." onLogin={() => openAuth("Regístrate o inicia sesión para ver tus chats.")} />
            }
          />
          <Route
            path="/chats/:id"
            element={
              isLogged ? <ChatDetailPage token={token} user={user} /> : <AuthRequiredView title="Mensajes" message="Regístrate o inicia sesión para abrir este chat." onLogin={() => openAuth("Regístrate o inicia sesión para abrir este chat.")} />
            }
          />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>}
        </Suspense>
        <InstallPrompt />
      </div>

      {hideNav ? null : <BottomNav resetCatalog={resetCatalog} isLogged={isLogged} openAuth={openAuth} />}
      {showAuth && <AuthPrompt
        key={authMode}
        initialMode={authMode}
        message={authReason || "Inicia sesión con tu correo de MAQUETI."}
        error={authError}
        clearError={() => setAuthError("")}
        onClose={closeAuth}
      />}
    </div>
  );
}

export default App;
