import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
import { Car, Dumbbell, Gamepad2, Grid2X2, Heart, House, MessageCircle, Package, Shapes, Shirt, Smartphone, Sparkles } from "lucide-react";
import AppLogo from "../components/AppLogo.jsx";
import { createOrGetConversation, fetchPromotedProducts, fetchPublicStores, resolveImageSrc } from "../services/api";
import { priceLabel } from "../services/format";
import GlobalSearchHeader from "../components/GlobalSearchHeader";
import InstallPrompt from "../components/InstallPrompt.jsx";

export default function HomePage({ products, search, setSearch, categories, activeCategory, setActiveCategory, loading, error, favorites, toggleFavorite, token, onRequireAuth }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [chatError, setChatError] = useState("");
  const [sortMode, setSortMode] = useState("recommended");
  const [storesLoading, setStoresLoading] = useState(true);
  const [recommendedStores, setRecommendedStores] = useState([]);
  const [promotedLoading, setPromotedLoading] = useState(true);
  const [promotedProducts, setPromotedProducts] = useState([]);

  const reveal = useMemo(
    () => ({
      hidden: { opacity: 0, y: 10, filter: "blur(8px)" },
      show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.55, ease: [0.2, 0.9, 0.2, 1] } },
    }),
    []
  );

  const revealFast = useMemo(
    () => ({
      hidden: { opacity: 0, y: 8, filter: "blur(6px)" },
      show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.42, ease: [0.2, 0.9, 0.2, 1] } },
    }),
    []
  );

  const stagger = useMemo(
    () => ({
      hidden: {},
      show: { transition: { staggerChildren: 0.06 } },
    }),
    []
  );

  const categoriesData = useMemo(() => {
    const iconMap = {
      "Electrónica": Smartphone,
      Moda: Shirt,
      Gaming: Gamepad2,
      Hogar: House,
      Motor: Car,
      Deporte: Dumbbell,
      Belleza: Sparkles,
      Coleccionismo: Shapes,
      Otros: Package,
    };
    return categories.map((name) => ({ name, Icon: iconMap[name] || Sparkles }));
  }, [categories]);

  const categoriesAll = useMemo(() => [{ name: "Todas", Icon: Grid2X2 }, ...categoriesData], [categoriesData]);
  const selectedCategory = activeCategory || "Todas";

  const filteredProducts = useMemo(() => {
    const byCategory = selectedCategory === "Todas" ? products : products.filter((p) => (p.category || "Otros") === selectedCategory);
    const term = String(search || "").toLowerCase();
    if (!term) return byCategory;
    return byCategory.filter((p) => {
      const title = String(p.title || "").toLowerCase();
      const location = String(p.location || "").toLowerCase();
      const category = String(p.category || "").toLowerCase();
      return title.includes(term) || location.includes(term) || category.includes(term);
    });
  }, [products, selectedCategory, search]);

  const discoveryProducts = useMemo(() => {
    const sortTime = (product) => {
      const source = product?.createdAt ?? product?.created_at ?? product?.created ?? product?.id;
      const numeric = Number(source);
      if (Number.isFinite(numeric) && numeric > 0) return numeric;
      const parsed = Date.parse(source || "");
      return Number.isFinite(parsed) ? parsed : 0;
    };
    const sortPrice = (product) => {
      const value = Number(product?.price);
      return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
    };
    const list = [...filteredProducts];

    if (sortMode === "newest") return list.sort((a, b) => sortTime(b) - sortTime(a));
    if (sortMode === "price-asc") return list.sort((a, b) => sortPrice(a) - sortPrice(b));
    if (sortMode === "price-desc") return list.sort((a, b) => sortPrice(b) - sortPrice(a));
    return list.sort((a, b) => Number(Boolean(b?.featured || b?.isFeatured)) - Number(Boolean(a?.featured || a?.isFeatured)));
  }, [filteredProducts, sortMode]);

  const productSkeletons = useMemo(() => Array.from({ length: 6 }).map((_, i) => ({ id: `sk-${i}` })), []);
  const storeSkeletons = useMemo(() => Array.from({ length: 3 }).map((_, i) => ({ id: `sk-store-${i}` })), []);
  const heroPreviewProducts = useMemo(() => {
    const source = filteredProducts.length ? filteredProducts : products;
    return source.slice(0, 3);
  }, [filteredProducts, products]);
  const heroShowcaseProducts = heroPreviewProducts.length ? heroPreviewProducts : products.slice(0, 3);
  const marketplaceStats = useMemo(
    () => [
      { value: products.length || "0", label: "productos activos" },
      { value: categories.length || "0", label: "categorías vivas" },
      { value: recommendedStores.length || "0", label: "tiendas visibles" },
    ],
    [categories.length, products.length, recommendedStores.length]
  );

  const badgeLabel = (product) => (product?.featured || product?.isFeatured ? "Destacado" : "Nuevo");

  const openProduct = (productId) => {
    navigate(`/product/${productId}`, {
      state: { from: { pathname: location.pathname, search: location.search, hash: location.hash } },
    });
  };

  const handleStartChat = async (productId) => {
    setChatError("");
    if (!token) {
      onRequireAuth?.();
      return;
    }
    try {
      const data = await createOrGetConversation(productId, token);
      navigate(`/chats/${data.conversation.id}`);
    } catch (e) {
      setChatError(e?.message || "No se pudo iniciar la conversación");
    }
  };

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      setStoresLoading(true);
      try {
        const data = await fetchPublicStores({ limit: 3 });
        const list = Array.isArray(data?.stores) ? data.stores : [];
        if (!cancelled) setRecommendedStores(list);
      } catch {
        if (!cancelled) setRecommendedStores([]);
      } finally {
        if (!cancelled) setStoresLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      setPromotedLoading(true);
      try {
        const data = await fetchPromotedProducts({ placement: "home", limit: 3 });
        const list = Array.isArray(data?.products) ? data.products : [];
        if (!cancelled) setPromotedProducts(list);
      } catch {
        if (!cancelled) setPromotedProducts([]);
      } finally {
        if (!cancelled) setPromotedLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, []);

  const storeAvatarText = (store) => {
    const name = String(store?.name || "").trim();
    if (!name) return "TI";
    const parts = name.split(/\s+/).filter(Boolean);
    const a = parts[0]?.[0] || "T";
    const b = parts[1]?.[0] || parts[0]?.[1] || "I";
    return `${String(a).toUpperCase()}${String(b).toUpperCase()}`;
  };

  const storeTag = (store) => {
    const d = String(store?.description || "").trim();
    if (d) return d.length > 48 ? `${d.slice(0, 48)}…` : d;
    return "Tienda en MAQUETI";
  };

  return (
    <div className="st-home">
      <motion.header className="st-header" variants={reveal} initial="hidden" animate="show">
        <div className="st-brand">
          <div className="st-logo-box">
            <AppLogo className="st-logo-img" alt="MAQUETI" />
          </div>
          <div>
            <p className="st-brand-kicker"><span aria-hidden="true">🇬🇶</span> Guinea Ecuatorial</p>
            <h1>MAQUETI</h1>
          </div>
        </div>

        <GlobalSearchHeader
          search={search}
          setSearch={setSearch}
          categories={categories}
          setActiveCategory={setActiveCategory}
          products={products}
        />
      </motion.header>

      <motion.main className="st-main" variants={stagger} initial="hidden" animate="show">
        <motion.section className="st-hero" variants={reveal}>
          <motion.div className="st-hero-content" variants={revealFast}>
            <span className="st-pill">Tu mercado local, en movimiento</span>

            <h2>
              Compra cerca. <span>Vende a tu manera.</span>
            </h2>

            <div className="st-hero-cta-row">
              <button className="st-primary-btn" type="button" onClick={() => (token ? navigate("/add") : onRequireAuth?.())}>
                Publicar producto
              </button>
            </div>

            <div className="st-hero-stats" aria-label="Resumen de MAQUETI">
              {marketplaceStats.map((stat) => (
                <div className="st-hero-stat" key={stat.label}>
                  <strong>{stat.value}</strong>
                  <span>{stat.label}</span>
                </div>
              ))}
            </div>
          </motion.div>

          <motion.div className="st-hero-side" variants={stagger}>
            <motion.div className="st-market-panel st-market-panel-compact st-market-panel-screen-only" variants={revealFast}>
              <div className="st-market-screen" aria-label="Escaparate de productos">
                {loading
                  ? (
                    <div className="st-screen-slide st-screen-slide-active">
                      <div className="st-skeleton st-screen-image" />
                    </div>
                  )
                  : heroShowcaseProducts.map((product, index) => (
                      <button
                        className="st-screen-slide"
                        type="button"
                        key={product.id}
                        onClick={() => openProduct(product.id)}
                        style={{ "--slide-index": index }}
                      >
                        <img className="st-screen-image" src={resolveImageSrc(product.imageUrl)} alt={product.title} />
                      </button>
                    ))}
              </div>
            </motion.div>
          </motion.div>
        </motion.section>

        <motion.section className="st-section" variants={revealFast}>
          <div className="st-section-head">
            <div>
              <p className="st-section-kicker">Explora</p>
              <h3>Categorías</h3>
            </div>
            <button className="st-text-btn" type="button" onClick={() => navigate("/explore")}>
              Ver todo
            </button>
          </div>

          <div className="st-categories">
            {categoriesAll.map((category) => (
              <motion.button
                key={category.name}
                className={`st-category-chip ${selectedCategory === category.name ? "active" : ""}`}
                onClick={() => setActiveCategory(category.name === "Todas" ? "" : category.name)}
                type="button"
                whileTap={{ scale: 0.985 }}
              >
                <category.Icon size={16} strokeWidth={2.2} aria-hidden="true" />
                {category.name}
              </motion.button>
            ))}
          </div>
        </motion.section>

        <motion.section className="st-section" variants={revealFast}>
          <div className="st-section-head">
            <div>
              <p className="st-section-kicker">De la comunidad</p>
              <h3>Tiendas con personalidad</h3>
            </div>
            <button className="st-text-btn" type="button" onClick={() => navigate("/explore")}>
              Explorar
            </button>
          </div>

          <div className="st-stores">
            {storesLoading || loading
              ? storeSkeletons.map((s) => (
                  <div key={s.id} className="st-store-card st-skeleton-card">
                    <div className="st-store-top">
                      <div className="st-store-avatar st-skeleton st-skeleton-avatar" />
                      <div className="st-skeleton-lines">
                        <div className="st-skeleton st-skeleton-line st-w-70" />
                        <div className="st-skeleton st-skeleton-line st-w-50" />
                      </div>
                    </div>
                    <div className="st-skeleton st-skeleton-btn" />
                  </div>
                ))
              : recommendedStores.length === 0
                ? <div className="st-empty-state">Aún no hay tiendas disponibles.</div>
                : recommendedStores.map((store) => (
                    <motion.article key={store.id || store.slug} className="st-store-card" whileHover={{ y: -2 }} whileTap={{ scale: 0.99 }} tabIndex={0}>
                      <div className="st-store-top">
                        <div
                          className="st-store-avatar"
                          style={
                            store?.logoUrl
                              ? { backgroundImage: `url(${resolveImageSrc(store.logoUrl)})`, backgroundSize: "cover", backgroundPosition: "center", color: "transparent" }
                              : undefined
                          }
                        >
                          {store?.logoUrl ? null : storeAvatarText(store)}
                        </div>
                        <div>
                          <h4>{store.name}</h4>
                          <p>{storeTag(store)}</p>
                        </div>
                      </div>
                      <button className="st-store-btn" type="button" onClick={() => navigate(`/shop/${store.slug}`)}>
                        Visitar tienda
                      </button>
                    </motion.article>
                  ))}
          </div>
        </motion.section>

        {(promotedLoading || promotedProducts.length > 0) && (
          <motion.section className="st-section" variants={revealFast}>
            <div className="st-section-head">
              <div>
                <p className="st-section-kicker">Escaparate</p>
                <h3>Selección de vendedores</h3>
              </div>
              <button className="st-text-btn" type="button" onClick={() => navigate("/explore")}>
                Ver más
              </button>
            </div>

            {promotedLoading ? (
              <div className="st-products-row">
                {productSkeletons.slice(0, 3).map((s) => (
                  <div key={s.id} className="st-product-card st-skeleton-card st-product-card-compact">
                    <div className="st-product-image-wrap">
                      <div className="st-skeleton st-skeleton-img st-skeleton-img-compact" />
                    </div>
                    <div className="st-product-info">
                      <div className="st-skeleton st-skeleton-line st-w-40" />
                      <div className="st-skeleton st-skeleton-line st-w-80" />
                      <div className="st-skeleton st-skeleton-line st-w-55" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <motion.div className="st-products-row" variants={stagger}>
                {promotedProducts.map((product) => (
                  <motion.article
                    key={product.id}
                    className="st-product-card st-product-card-compact"
                    variants={revealFast}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => openProduct(product.id)}
                  >
                    <div className="st-product-image-wrap">
                      <img src={resolveImageSrc(product.imageUrl)} alt={product.title} />
                      <span className="st-badge">Promocionado</span>
                    </div>
                    <div className="st-product-info">
                      <h4>{product.title}</h4>
                      <p>{priceLabel(product.price)}</p>
                    </div>
                  </motion.article>
                ))}
              </motion.div>
            )}
          </motion.section>
        )}

        <motion.section className="st-section st-products-section" variants={revealFast}>
          <div className="st-section-head">
            <div>
              <p className="st-section-kicker">Hechos para encontrar algo bueno</p>
              <h3>Explora el mercado</h3>
            </div>
            <button className="st-filter-btn" type="button" onClick={() => navigate("/explore")}>
              Más filtros
            </button>
          </div>

          <div className="st-discovery-toolbar">
            <div className="st-sort-options" role="group" aria-label="Ordenar productos">
              {[
                ["recommended", "Para ti"],
                ["newest", "Novedades"],
                ["price-asc", "Precio menor"],
                ["price-desc", "Precio mayor"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  className={`st-sort-option ${sortMode === value ? "active" : ""}`}
                  type="button"
                  aria-pressed={sortMode === value}
                  onClick={() => setSortMode(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            {!loading && <span className="st-results-count">{discoveryProducts.length} {discoveryProducts.length === 1 ? "producto" : "productos"}</span>}
          </div>

          {loading ? (
            <div className="st-products-grid">
              {productSkeletons.map((s) => (
                <div key={s.id} className="st-product-card st-skeleton-card">
                  <div className="st-product-image-wrap">
                    <div className="st-skeleton st-skeleton-img" />
                  </div>
                  <div className="st-product-info">
                    <div className="st-skeleton st-skeleton-line st-w-35" />
                    <div className="st-skeleton st-skeleton-line st-w-90" />
                    <div className="st-skeleton st-skeleton-line st-w-60" />
                  </div>
                </div>
              ))}
            </div>
          ) : error && products.length === 0 ? (
            <div className="st-empty-state">Error al cargar productos: {error}</div>
          ) : discoveryProducts.length === 0 ? (
            <div className="st-empty-state">No encontramos productos con esos filtros.</div>
          ) : (
            <motion.div className="st-products-grid" variants={stagger}>
              {discoveryProducts.map((product) => (
                <motion.article
                  key={product.id}
                  className="st-product-card"
                  variants={revealFast}
                  whileTap={{ scale: 0.995 }}
                  onClick={() => openProduct(product.id)}
                  layout
                >
                  <div className="st-product-image-wrap">
                    <img src={resolveImageSrc(product.imageUrl)} alt={product.title} />
                    <span className="st-badge">{badgeLabel(product)}</span>
                    <div className="st-product-overlay">
                      <button
                        className={`st-save-btn ${favorites.includes(product.id) ? "active" : ""}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(product.id);
                        }}
                        aria-label="Guardar"
                        aria-pressed={favorites.includes(product.id)}
                        title={favorites.includes(product.id) ? "Quitar de guardados" : "Guardar producto"}
                        type="button"
                      >
                        <Heart size={16} fill={favorites.includes(product.id) ? "currentColor" : "none"} />
                      </button>
                      <button
                        className="st-card-chat-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartChat(product.id);
                        }}
                        aria-label={`Preguntar por ${product.title}`}
                        title="Preguntar al vendedor"
                        type="button"
                      >
                        <MessageCircle size={16} />
                      </button>
                    </div>
                  </div>

                  <div className="st-product-info">
                    <p className="st-product-category">{product.category || "Otros"}</p>
                    <h4>{product.title}</h4>

                    <div className="st-product-meta">
                      <strong>{priceLabel(product.price)}</strong>
                      <span>{product.location || "Sin ubicación"}</span>
                    </div>
                  </div>
                </motion.article>
              ))}
            </motion.div>
          )}

          {chatError ? <div className="st-empty-state">No se pudo abrir el chat: {chatError}</div> : null}
        </motion.section>
      </motion.main>
      <InstallPrompt inline />
    </div>
  );
}
