import React, { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import { UserRound } from "lucide-react";
import HomePage from "./src/pages/Home";
import ProductDetailPage from "./src/pages/ProductDetail";
import BottomNav from "./src/components/BottomNav";
import AuthPrompt from "./src/components/AuthPrompt";
import PublicStorePage from "./src/pages/PublicStore";
import AdminLogin from "./src/pages/admin/AdminLogin";
import GlobalSearchHeader from "./src/components/GlobalSearchHeader";
import InstallPrompt from "./src/components/InstallPrompt";
import { fetchMyProducts as loadMyProducts, fetchProducts, getCurrentProfile } from "./src/services/api";
import { initialFilters, propertyTypes } from "./src/services/catalog";
import { isRecoveryLink, requireSupabase } from "./src/services/supabase";
import {Sheet, QuickEdit} from "./src/components/Editor";
import "./styles/publish.css";
const OfferDemo = lazy(()=>import("./src/pages/OfferDemo"));
const Offers = lazy(()=>import("./src/components/Offers"));
const FormLab = lazy(() => import("./src/pages/FormLab"));
const AddProductView = lazy(() => import("./src/pages/Publish"));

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

const InventoryView = ({ myProducts,refresh }) => {
  const [editing,edit]=React.useState(null);
  const close=()=>edit(null);
  const total = myProducts.length;
  const low = myProducts.filter((p) => Number(p.stock || 0) > 0 && Number(p.stock || 0) < 3).length;

  return (
    <div className="view-container">
      <h2>Inventario</h2>
      {editing && <Sheet label="Inventario" close={close}><QuickEdit product={editing} {...{refresh,close}}/></Sheet>}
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
              <button onClick={()=>edit(p)}>Editar</button>
            </div>
          );
        })}
      </div>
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
  const demo = import.meta.env.DEV && ["/demo-publicar","/demo-formularios","/demo-ofertas"].includes(activePath);
  const composing = demo || (activePath === "/add" && isLogged);
  const isAdmin = Boolean(user?.isAdmin);
  const pendingProperty = propertyTypes.find(type => type.id === new URLSearchParams(location.search).get("tipo"));
  const hideNav = activePath === "/login" || activePath.startsWith("/admin");
  const catalogProps = { products, search, setSearch, activeCategory, setActiveCategory, loading, error, toggleFavorite, favorites, user, openAuth, filters, setFilters, cities, resetCatalog };

  return (
    <div className={hideNav && activePath !== "/login" ? "app-layout" : "app-layout marketplace"}>
      {!hideNav && !composing && (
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
          {import.meta.env.DEV && <Route path="/demo-ofertas" element={<OfferDemo/>}/>}
          <Route path="/offers" element={isLogged?<Offers key={user.id} userId={user.id}/>:<AuthRequiredView title="Mis ofertas" message="Inicia sesión para ver tus ofertas." onLogin={()=>openAuth()}/>}/>
          {import.meta.env.DEV && <Route path="/demo-formularios" element={<FormLab/>} />}
          {import.meta.env.DEV && <Route path="/demo-publicar" element={<AddProductView demo />} />}
          <Route path="/shop/:slug" element={<PublicStorePage favorites={favorites} toggleFavorite={toggleFavorite}/>} />
          <Route
            path="/add"
            element={
              isLogged ? <AddProductView key={user.id + ":" + pendingProperty?.id} user={user} preset={pendingProperty} onCreated={product => {
                setMyProducts(current => [product, ...current.filter(item => item.id !== product.id)]);
                void refreshData(token, user, false);
              }} /> : <AuthRequiredView
                title={pendingProperty ? "Publicar " + pendingProperty.label.toLowerCase() : "Subir Producto"}
                message={pendingProperty ? "Crea tu anuncio inmobiliario y conecta directamente con compradores o inquilinos." : "Regístrate o inicia sesión para publicar productos."}
                onLogin={() => openAuth(pendingProperty ? "Inicia sesión para publicar tu anuncio inmobiliario." : "Regístrate o inicia sesión para publicar productos.", activePath + location.search)}
              />
            }
          />
          <Route
            path="/inventory"
            element={
              isLogged ? <InventoryView refresh={()=>refreshData(token,user,false)} myProducts={myProducts} /> : <AuthRequiredView title="Inventario" message="Regístrate o inicia sesión para ver tu inventario." onLogin={() => openAuth("Regístrate o inicia sesión para ver tu inventario.")} />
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
        {!composing && <InstallPrompt />}
      </div>

      {hideNav || composing ? null : <BottomNav resetCatalog={resetCatalog} isLogged={isLogged} openAuth={openAuth} />}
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
