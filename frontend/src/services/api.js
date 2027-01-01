import { requireSupabase } from "./supabase";

const now = () => Date.now();
const fail = (error, fallback = "No se pudo completar la operación") => {
  if (!error) return;
  const err = new Error(error.message || fallback);
  err.code = error.code;
  err.status = error.status;
  if (String(error.message || "").includes("product_limit_reached")) {
    err.code = "PRODUCT_LIMIT_REACHED";
    err.status = 403;
  }
  if (String(error.message || "").includes("store_subscription_required")) {
    err.code = "STORE_SUBSCRIPTION_LOCKED";
    err.status = 403;
  }
  if (err.message.includes("conversation_not_open")) err.message = "Esta conversación ya no admite mensajes.";
  if (err.message.includes("admin_self_lockout")) err.message = "No puedes desactivar tu propia cuenta de administrador.";
  if (err.message.includes("product_limit_reached")) err.message = "Has alcanzado el límite de anuncios activos.";
  throw err;
};
const mapProfile = (row) => row ? ({
  id: row.id, email: row.email, name: row.name, isAdmin: Boolean(row.is_admin), status: row.status || "active",
  storeSubscriptionStatus: row.store_subscription_status || "none", storePlan: row.store_plan || null,
  storeSubscriptionEndsAt: row.store_subscription_ends_at ?? null, storePaymentsUnlocked: Boolean(row.store_payments_unlocked),
  avatarUrl: row.avatar_url || null, bannerUrl: row.banner_url || null, themeColor: row.theme_color || null,
}) : null;
const mapProduct = (row, seller) => ({
  id: row.id, title: row.title, price: Number(row.price || 0), userId: row.user_id, description: row.description || "",
  condition: row.condition || "Como nuevo", category: row.category || "Otros", subcategory: row.subcategory || null,
  location: row.location || "", imageUrl: row.image_url || row.image_urls?.[0] || "",
  imageUrls: Array.isArray(row.image_urls) ? row.image_urls : (row.image_url ? [row.image_url] : []),
  negotiable: row.negotiable !== false, reserved: !!row.reserved, stock: row.stock, sku: row.sku || null, status: row.status || "published", isPromoted: false,
  promotionType: row.promotion_type || null, promotionStart: row.promotion_start || null,
  promotionEnd: row.promotion_end || null, paymentStatus: row.payment_status || null, createdAt: row.created_at,
  sellerName: seller?.name || null, sellerAvatarUrl: seller?.avatar_url || null,
});
const mapStore = (row) => row ? ({
  id: row.id, ownerId: row.owner_id, slug: row.slug, name: row.name, tagline: row.tagline || "",
  description: row.description || "", welcomeMessage: row.welcome_message || "", announcement: row.announcement || "",
  logoUrl: row.logo_url || "", bannerUrl: row.banner_url || "", themePrimary: row.theme_primary || "#2563eb",
  themeAccent: row.theme_accent || "#0f172a", themeBackground: row.theme_background || "#ffffff",
  featuredIds: (row.featured_ids || []).map(Number),
  layoutStyle: row.layout_style || "boutique", instagramUrl: row.instagram_url || "", whatsappUrl: row.whatsapp_url || "",
  status: row.status || "active", createdAt: row.created_at, updatedAt: row.updated_at,
}) : null;
const mapConversation = (row, product, buyer, seller) => ({
  id: row.id, productId: row.product_id, buyerId: row.buyer_id, sellerId: row.seller_id,
  lastMessage: row.last_message || "", lastMessageAt: row.last_message_at, status: row.status || "open",
  createdAt: row.created_at, updatedAt: row.updated_at, productTitle: product?.title || "Producto eliminado",
  productImageUrl: product?.image_url || product?.image_urls?.[0] || "", productPrice: product?.price ?? null,
  productCategory: product?.category || "", productSubcategory: product?.subcategory || "",
  buyerName: buyer?.name || "Usuario", sellerName: seller?.name || "Usuario",
});
const mapPromotion = (row) => ({
  id: row.id, productId: row.product_id, userId: row.user_id, promotionType: row.promotion_type, category: row.category,
  searchQuery: row.search_query, durationHours: row.duration_hours, priceCents: row.price_cents, currency: row.currency,
  status: row.ends_at && row.ends_at<=Date.now() && ["active","paused","pending_review"].includes(row.status) ? "expired" : row.status, paymentStatus: row.payment_status, startsAt: row.starts_at, endsAt: row.ends_at,
  muni: row.muni_orders, version: row.review_version, product: row.products, response: row.seller_response, createdAt: row.created_at, updatedAt: row.updated_at,
});
const mapAd = (row) => ({
  id: row.id, name: row.name, status: row.status, placement: row.placement, startsAt: row.starts_at,
  endsAt: row.ends_at, targeting: row.targeting, creative: row.creative, createdAt: row.created_at, updatedAt: row.updated_at,
});
const mapMessage = async (row) => {
  const client = requireSupabase();
  const images = await Promise.all((row.images || []).map(async (src) => {
    if (!String(src).startsWith("storage://")) return src;
    const [bucket, ...parts] = String(src).replace("storage://", "").split("/");
    if (bucket !== "chat-media" || parts[0] !== String(row.conversation_id)) return "";
    try {
      const { data } = await client.storage.from(bucket).createSignedUrl(parts.join("/"), 3600);
      return data?.signedUrl || "";
    } catch { return ""; }
  }));
  return { id: row.id, conversationId: row.conversation_id, senderId: row.sender_id, text: row.text || "",
    images: images.filter(Boolean), missingImage: images.includes(""), readBy: row.read_by || [], createdAt: row.created_at, updatedAt: row.updated_at };
};

export const getApiUrl = () => import.meta.env.VITE_LEGACY_MEDIA_URL || "";
export const parseJsonResponse = async (res) => {
  if ((res.headers.get("content-type") || "").toLowerCase().includes("application/json")) return res.json();
  const error = new Error(`Respuesta inesperada del servidor (HTTP ${res.status})`);
  error.nonJson = true;
  throw error;
};
export const resolveImageSrc = (imageUrl) => {
  const url = Array.isArray(imageUrl) ? imageUrl[0] : imageUrl;
  if (typeof url !== "string" || !url) return "https://placehold.co/600x400?text=MAQUETI";
  if (/^https?:\/\//i.test(url)) return url;
  const legacyMediaUrl = import.meta.env.VITE_LEGACY_MEDIA_URL;
  return legacyMediaUrl ? `${legacyMediaUrl.replace(/\/$/, "")}${url.startsWith("/") ? url : `/${url}`}` : "https://placehold.co/600x400?text=MAQUETI";
};

export const getCurrentProfile = async () => {
  const client = requireSupabase();
  const { data: { user }, error } = await client.auth.getUser();
  fail(error, "No se pudo validar la sesión");
  if (!user) return null;
  const { data, error: profileError } = await client.from("profiles").select("*").eq("auth_user_id", user.id).maybeSingle();
  fail(profileError, "No se pudo cargar el perfil");
  return data ? { ...mapProfile(data), authUserId: user.id } : null;
};
const currentProfileId = async () => {
  const user = await getCurrentProfile();
  if (!user?.id) throw new Error("Verifica tu correo para activar el perfil migrado.");
  return user.id;
};
// Bound request URLs even when the catalog contains hundreds of sellers.
async function byIds(table, columns, ids, fallback) {
  const rows = [];
  for (let start = 0; start < ids.length; start += 75) {
    const {data, error} = await requireSupabase().from(table).select(columns).in("id", ids.slice(start, start + 75));
    fail(error, fallback);
    rows.push(...data);
  }
  return rows;
}

async function allPages(query, fallback) {
  const rows = new Map();
  const size = 400;
  for (let start = 0; ; start += size) {
    const {data, error} = await query().order("id", {ascending:false}).range(start, start + size - 1);
    fail(error, fallback);
    for (const row of data) rows.set(row.id, row);
    if (data.length < size) return [...rows.values()];
  }
}

const profilesById = async (ids) => {
  const uniqueIds = [...new Set((ids || []).filter((id) => id !== undefined && id !== null).map(Number))];
  if (!uniqueIds.length) return new Map();
  const data = await byIds("public_profiles", "id,name,avatar_url", uniqueIds, "No se pudieron cargar los vendedores");
  return new Map((data || []).map((row) => [String(row.id), row]));
};
const productsWithSellers = async (rows) => {
  const sellers = await profilesById((rows || []).map((row) => row.user_id));
  return (rows || []).map((row) => mapProduct(row, sellers.get(String(row.user_id))));
};
const getProductsForUser = async (userId, includeAllStatuses = false) => {
  const data = await allPages(() => {
    const query = requireSupabase().from("products").select("*").eq("user_id", userId).order("created_at", {ascending:false});
    return includeAllStatuses ? query : query.eq("status","published");
  }, "No se pudieron cargar los productos");
  return productsWithSellers(data || []);
};

export const fetchProducts = async () => {
  const data = await allPages(() => requireSupabase().from("products").select("*")
    .eq("status", "published").order("created_at", {ascending:false}), "Error cargando productos");
  const products = await productsWithSellers(data || []);
  return { products, total: products.length };
};
export const fetchMyProducts = async () => {
  const products = await getProductsForUser(await currentProfileId(), true);
  const {data,error} = await requireSupabase().rpc("my_offer_limits");
  fail(error);
  const limits = new Map(data.map(row=>[row.product_id,row.minimum]));
  return products.map(product=>({...product,offerMinimum:limits.get(product.id)}));
};

export const fetchOffers = conversation => allPages(()=>{
  const query = requireSupabase().from("listing_offers")
    .select(conversation ? "*" : "*,products(title,image_url)");
  return conversation ? query.eq("conversation_id",Number(conversation)) : query;
},"Error cargando ofertas");

export async function negotiate(product,action,offer,amount,note) {
  const {data,error} = await requireSupabase().rpc("negotiate", {
    p_product:product, p_action:action, p_offer:offer?.id, p_amount:amount, p_note:note
  });
  fail(error);
  return data;
}
export const fetchProductById = async (id) => {
  const { data, error } = await requireSupabase().from("products").select("*").eq("id", Number(id)).maybeSingle();
  fail(error, "Error cargando producto");
  if (!data) throw new Error("Producto no encontrado");
  return { product: (await productsWithSellers([data]))[0] };
};
export const fetchPublicProfileById = async (id) => {
  const { data, error } = await requireSupabase().from("public_profiles").select("id,name,avatar_url").eq("id", Number(id)).maybeSingle();
  fail(error, "No se pudo cargar el vendedor");
  return { user: data ? { id: data.id, name: data.name, avatarUrl: data.avatar_url } : null };
};
export const updateMyProfile = async (_token, payload) => {
  const id = await currentProfileId();
  const patch = { name: payload?.name, avatar_url: payload?.avatarUrl, banner_url: payload?.bannerUrl, theme_color: payload?.themeColor };
  Object.keys(patch).forEach((key) => patch[key] === undefined && delete patch[key]);
  const { data, error } = await requireSupabase().from("profiles").update(patch).eq("id", id).select("*").single();
  fail(error, "Error actualizando perfil");
  return { user: mapProfile(data) };
};

const uploadFile = async (bucket, file, folder = "uploads") => {
  if (typeof File !== "undefined" && !(file instanceof File)) throw new Error("Archivo inválido");
  if (file.size > 5 * 1024 * 1024) throw new Error("La imagen no puede superar 5 MB");
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Formato permitido: JPG, PNG o WebP");
  const client = requireSupabase();
  const { data: { user }, error: authError } = await client.auth.getUser();
  fail(authError, "Inicia sesión para subir imágenes");
  if (!user) throw new Error("Inicia sesión para subir imágenes");
  const safeFolder = String(folder || "uploads").replace(/^\/+|\/+$/g, "").replace(/[^a-zA-Z0-9/_-]/g, "-");
  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${user.id}/${safeFolder}/${crypto.randomUUID()}.${extension}`;
  const { error } = await client.storage.from(bucket).upload(path, file, { cacheControl: "3600", contentType: file.type, upsert: false });
  fail(error, "No se pudo subir la imagen");
  return client.storage.from(bucket).getPublicUrl(path).data.publicUrl;
};
export const uploadStoreMedia = (file, { folder = "store" } = {}) => uploadFile("store-media", file, folder);
export const uploadProductImage = (file) => uploadFile("product-images", file, "products");
export const uploadMyStoreAsset = async (_token, file, type) => ({ url: await uploadFile("store-media", file, `store/${type || "logo"}`) });

const slugify = (value) => String(value || "tienda").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "tienda";
export const fetchMyStore = async () => {
  const id = await currentProfileId();
  const { data, error } = await requireSupabase().from("stores").select("*").eq("owner_id", id).maybeSingle();
  fail(error, "Error cargando tienda");
  if (!data) { const missing = new Error("Tienda no encontrada"); missing.status = 404; throw missing; }
  return { store: mapStore(data) };
};
export const upsertMyStore = async (_token, payload) => {
  const client = requireSupabase();
  const id = await currentProfileId();
  let slug = slugify(payload?.name);
  const { data: collision, error: slugError } = await client.from("stores").select("owner_id").eq("slug", slug).maybeSingle();
  fail(slugError, "No se pudo validar el nombre de la tienda");
  if (collision && Number(collision.owner_id) !== Number(id)) slug = `${slug}-${id}`;
  const row = {
    owner_id: id, slug, name: String(payload?.name || "Tienda").trim(), tagline: payload?.tagline || "",
    description: payload?.description || "", welcome_message: payload?.welcomeMessage || "", announcement: payload?.announcement || "",
    logo_url: payload?.logoUrl || "", banner_url: payload?.bannerUrl || "", theme_primary: payload?.themePrimary || "#2563eb",
    theme_accent: payload?.themeAccent || "#0f172a", theme_background: payload?.themeBackground || "#ffffff",
    ...(payload.featuredIds ? {featured_ids:payload.featuredIds} : {}),
    layout_style: payload?.layoutStyle || "boutique", instagram_url: payload?.instagramUrl || "", whatsapp_url: payload?.whatsappUrl || "",
    updated_at: now(),
  };
  const { data, error } = await client.from("stores").upsert(row, { onConflict: "owner_id" }).select("*").single();
  fail(error, "Error guardando tienda");
  return { store: mapStore(data) };
};
export const fetchPublicStore = async (slug) => {
  const { data, error } = await requireSupabase().from("stores").select("*").eq("slug", slug).eq("status", "active").maybeSingle();
  fail(error, "Error cargando tienda");
  if (!data) throw new Error("Tienda no encontrada");
  return { store: mapStore(data), products: await getProductsForUser(data.owner_id) };
};
export const fetchPublicStores = async ({ limit = 20, offset = 0 } = {}) => {
  const { data, error } = await requireSupabase().from("stores").select("*").eq("status", "active").order("created_at", { ascending: false }).range(offset, offset + limit - 1);
  fail(error, "Error cargando tiendas");
  return { stores: (data || []).map(mapStore) };
};

const productPatch = (payload) => {
  const keys = { offerInput:"offer_input", title: "title", price: "price", description: "description", condition: "condition", category: "category", subcategory: "subcategory", location: "location", imageUrl: "image_url", imageUrls: "image_urls", stock: "stock", sku: "sku", status: "status" };
  const row = {};
  for (const [source, target] of Object.entries(keys)) if (payload?.[source] !== undefined) row[target] = payload[source];
  if (row.image_urls === null) row.image_urls = [];
  return row;
};
export const createProduct = async (payload) => {
  const id = await currentProfileId();
  const { data, error } = await requireSupabase().from("products").insert({ ...productPatch(payload), user_id: id, created_at: now(), status: payload?.status || "published" }).select("*").single();
  fail(error, "Error creando producto");
  return { product: mapProduct(data), message: "Producto creado correctamente" };
};
export const updateProduct = async (id, _token, payload) => {
  const { data, error } = await requireSupabase().from("products").update(productPatch(payload)).eq("id", Number(id)).select("*").single();
  fail(error, "Error actualizando producto");
  return { product: mapProduct(data) };
};
export const deleteProduct = async (id) => {
  const { error } = await requireSupabase().from("products").delete().eq("id", Number(id)).select("id").single();
  fail(error, "Error eliminando producto");
  return { success: true };
};

export const createOrGetConversation = async (productId) => {
  const client = requireSupabase();
  const buyerId = await currentProfileId();
  const { data: product, error: productError } = await client.from("products").select("id,user_id,status").eq("id", Number(productId)).maybeSingle();
  fail(productError, "No se pudo cargar el producto");
  if (!product || product.status !== "published") throw new Error("Producto no encontrado");
  if (Number(product.user_id) === Number(buyerId)) throw new Error("No puedes iniciar una conversación contigo mismo");
  const row = { product_id: product.id, buyer_id: buyerId, seller_id: product.user_id };
  const { data: created, error } = await client.from("conversations").insert(row).select("*").maybeSingle();
  if (!error && created) return { conversation: { id: created.id, productId: created.product_id, buyerId: created.buyer_id, sellerId: created.seller_id } };
  if (error?.code !== "23505") fail(error, "Error creando conversación");
  const { data: existing, error: findError } = await client.from("conversations").select("*").match(row).single();
  fail(findError, "Error cargando conversación");
  return { conversation: { id: existing.id, productId: existing.product_id, buyerId: existing.buyer_id, sellerId: existing.seller_id } };
};
const enrichConversations = async (rows) => {
  const productIds = [...new Set((rows || []).map((row) => row.product_id))];
  const products = await byIds("products","id,title,price,image_url,image_urls,category,subcategory",productIds,"Error cargando productos de chat");
  const productMap = new Map((products || []).map((product) => [String(product.id), product]));
  const profiles = await profilesById((rows || []).flatMap((row) => [row.buyer_id, row.seller_id]));
  return (rows || []).map((row) => mapConversation(row, productMap.get(String(row.product_id)), profiles.get(String(row.buyer_id)), profiles.get(String(row.seller_id))));
};
export const getUserConversations = async () => {
  const id = await currentProfileId();
  const { data, error } = await requireSupabase().from("conversations").select("*").or(`buyer_id.eq.${id},seller_id.eq.${id}`).order("last_message_at", { ascending: false });
  fail(error, "Error cargando conversaciones");
  return { conversations: await enrichConversations(data || []) };
};
export const getConversationById = async (id) => {
  const { data, error } = await requireSupabase().from("conversations").select("*").eq("id", Number(id)).single();
  fail(error, "Error cargando conversación");
  return { conversation: (await enrichConversations([data]))[0] };
};
export const getConversationMessages = async (id, _token, before) => {
  const limit = 50;
  let query = requireSupabase().from("messages").select("*").eq("conversation_id", Number(id))
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(limit + 1);
  if (before) query = query.or(`created_at.lt.${Number(before.createdAt)},and(created_at.eq.${Number(before.createdAt)},id.lt.${Number(before.id)})`);
  const { data, error } = await query;
  fail(error, "Error cargando mensajes");
  return { hasMore: data.length > limit, messages: await Promise.all(data.slice(0, limit).reverse().map(mapMessage)) };
};
export const sendConversationMessage = async (conversationId, _token, { text, images = [] } = {}) => {
  const client = requireSupabase();
  const senderId = await currentProfileId();
  const cleanText = String(text || "").trim();
  const imageUrls = [];
  for (const image of (Array.isArray(images) ? images : []).slice(0, 5)) {
    if (typeof image === "string") imageUrls.push(image);
    else {
      const { data: { user }, error: authError } = await client.auth.getUser();
      fail(authError, "Inicia sesión para enviar imágenes");
      const extension = image.type === "image/png" ? "png" : image.type === "image/webp" ? "webp" : "jpg";
      const path = `${Number(conversationId)}/${user.id}/${crypto.randomUUID()}.${extension}`;
      const { error } = await client.storage.from("chat-media").upload(path, image, { contentType: image.type, upsert: false });
      fail(error, "No se pudo subir la imagen del chat");
      imageUrls.push(`storage://chat-media/${path}`);
    }
  }
  if (!cleanText && !imageUrls.length) throw new Error("El mensaje no puede estar vacío");
  const stamp = now();
  const { data, error } = await client.from("messages").insert({ conversation_id: Number(conversationId), sender_id: senderId, text: cleanText, images: imageUrls, read_by: [senderId], created_at: stamp, updated_at: stamp }).select("*").single();
  fail(error, "Error enviando mensaje");
  return { message: await mapMessage(data) };
};
export const markConversationAsRead = async (id, profileId, messages) => {
  const unread = messages.filter(message => !message.readBy?.includes(profileId)).map(message => message.id);
  if (!unread.length) return;
  // The database appends only the authenticated reader, retaining previous receipts.
  const { error } = await requireSupabase().from("messages").update({ read_by: [profileId] })
    .eq("conversation_id", Number(id)).in("id", unread);
  fail(error, "Error marcando como leído");
};
export const subscribeToConversation = (id, onChange) => {
  const client = requireSupabase();
  const channel = client.channel(`conversation-${id || "inbox"}`);
  if (id) channel.on("postgres_changes", {
    event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${Number(id)}`
  }, onChange);
  channel.on("postgres_changes", {
    event: "*", schema: "public", table: "conversations", ...(id ? { filter: `id=eq.${Number(id)}` } : {})
  }, ({ old, new: row }) => {
    if (!id || old.status !== row.status) onChange();
  }).subscribe(status => { if (status === "SUBSCRIBED") onChange(); });
  return () => { client.removeChannel(channel); };
};

const pageQuery = ({ page = 1, limit = 50 } = {}) => {
  const currentPage = Math.max(1, Number(page) || 1);
  const currentLimit = Math.min(200, Math.max(1, Number(limit) || 50));
  return { page: currentPage, limit: currentLimit, from: (currentPage - 1) * currentLimit, to: currentPage * currentLimit - 1 };
};
const setSearch = (query, value, columns) => {
  const term = String(value || "").trim().replace(/[(),]/g, " ");
  return term ? query.or(columns.map((column) => `${column}.ilike.%${term}%`).join(",")) : query;
};
const mapAdminProfile = (row) => ({ ...mapProfile(row), createdAt: row.created_at, updatedAt: row.updated_at });
export const adminFetchUsers = async (_token, options = {}) => {
  const pg = pageQuery(options);
  let query = requireSupabase().from("profiles").select("*", { count: "exact" }).order("id", { ascending: false }).range(pg.from, pg.to);
  query = setSearch(query, options.q, ["name", "email"]);
  if (options.status) query = query.eq("status", options.status);
  if (options.isAdmin !== undefined) query = query.eq("is_admin", Boolean(options.isAdmin));
  const { data, count, error } = await query;
  fail(error, "Error cargando usuarios");
  return { users: (data || []).map(mapAdminProfile), total: count || 0, page: pg.page, limit: pg.limit };
};
const adminPatchProfile = async (id, payload) => {
  const { data, error } = await requireSupabase().from("profiles").update(payload).eq("id", Number(id)).select("*").single();
  fail(error, "Error actualizando usuario");
  return mapAdminProfile(data);
};
export const adminUpdateUserStoreAccess = async (id, _token, payload) => ({ user: await adminPatchProfile(id, {
  ...(payload.storePaymentsUnlocked !== undefined ? { store_payments_unlocked: Boolean(payload.storePaymentsUnlocked) } : {}),
  ...(payload.storeSubscriptionStatus !== undefined ? { store_subscription_status: payload.storeSubscriptionStatus } : {}),
  ...(payload.storePlan !== undefined ? { store_plan: payload.storePlan } : {}),
  ...(payload.storeSubscriptionEndsAt !== undefined ? { store_subscription_ends_at: payload.storeSubscriptionEndsAt } : {}),
}) });
export const adminUpdateUser = async (id, _token, payload) => ({ user: await adminPatchProfile(id, {
  ...(payload.isAdmin !== undefined ? { is_admin: Boolean(payload.isAdmin) } : {}),
  ...(payload.status !== undefined ? { status: payload.status } : {}), ...(payload.name !== undefined ? { name: payload.name } : {}),
}) });

export const adminFetchProducts = async (_token, options = {}) => {
  const pg = pageQuery(options);
  let query = requireSupabase().from("products").select("*", { count: "exact" }).order("created_at", { ascending: false }).range(pg.from, pg.to);
  query = setSearch(query, options.q, ["title", "description"]);
  if (options.status) query = query.eq("status", options.status);
  if (options.userId) query = query.eq("user_id", Number(options.userId));
  const { data, count, error } = await query;
  fail(error, "Error cargando productos");
  return { products: await productsWithSellers(data || []), total: count || 0, page: pg.page, limit: pg.limit };
};
export const adminUpdateProduct = async (id, _token, payload) => {
  const { data, error } = await requireSupabase().from("products").update(productPatch(payload)).eq("id", Number(id)).select("*").single();
  fail(error, "Error actualizando producto");
  return { product: (await productsWithSellers([data]))[0] };
};
export const adminDeleteProduct = (id) => deleteProduct(id);
export const adminFetchStores = async (_token, options = {}) => {
  const pg = pageQuery(options);
  let query = requireSupabase().from("stores").select("*", { count: "exact" }).order("created_at", { ascending: false }).range(pg.from, pg.to);
  query = setSearch(query, options.q, ["name", "slug", "description"]);
  if (options.status) query = query.eq("status", options.status);
  const { data, count, error } = await query;
  fail(error, "Error cargando tiendas");
  return { stores: (data || []).map(mapStore), total: count || 0, page: pg.page, limit: pg.limit };
};
export const adminUpdateStore = async (id, _token, payload) => {
  const patch = {};
  for (const key of ["status", "name", "tagline", "description", "announcement"]) if (payload?.[key] !== undefined) patch[key] = payload[key];
  const { data, error } = await requireSupabase().from("stores").update(patch).eq("id", Number(id)).select("*").single();
  fail(error, "Error actualizando tienda");
  return { store: mapStore(data) };
};
export const adminFetchChats = async (_token, options = {}) => {
  const pg = pageQuery(options);
  let query = requireSupabase().from("conversations").select("*", { count: "exact" }).order("last_message_at", { ascending: false }).range(pg.from, pg.to);
  if (options.status) query = query.eq("status", options.status);
  if (options.productId) query = query.eq("product_id", Number(options.productId));
  if (options.buyerId) query = query.eq("buyer_id", Number(options.buyerId));
  if (options.sellerId) query = query.eq("seller_id", Number(options.sellerId));
  const { data, count, error } = await query;
  fail(error, "Error cargando conversaciones");
  return { chats: await enrichConversations(data || []), total: count || 0, page: pg.page, limit: pg.limit };
};
export const adminFetchChatMessages = getConversationMessages;
export const adminUpdateChat = async (id, _token, payload) => {
  const { data, error } = await requireSupabase().from("conversations").update({ status: payload.status, updated_at: now() }).eq("id", Number(id)).select("*").single();
  fail(error, "Error actualizando chat");
  return { chat: (await enrichConversations([data]))[0] };
};
export const adminGetSettings = async () => {
  const { data, error } = await requireSupabase().from("global_settings").select("*");
  fail(error, "Error cargando configuración");
  return { settings: data || [] };
};
export const adminPatchSettings = async (_token, payload) => {
  const entries = payload?.key ? [[String(payload.key), payload.value]] : Object.entries(payload || {});
  const rows = entries.map(([key, value]) => ({ key, value, updated_at: now() }));
  const { data, error } = rows.length ? await requireSupabase().from("global_settings").upsert(rows, { onConflict: "key" }).select("*") : { data: [], error: null };
  fail(error, "Error guardando configuración");
  return { settings: data || [], success: true };
};

export async function fetchCampaigns(placement){
  const stamp=now();
  const {data,error}=await requireSupabase().from("ad_campaigns").select("creative")
    .eq("placement",placement).eq("status","active")
    .or("starts_at.is.null,starts_at.lte."+stamp).or("ends_at.is.null,ends_at.gt."+stamp)
    .is("targeting",null).limit(30);
  fail(error,"Error cargando campañas");
  return data.map(row=>row.creative);
}

export const adminFetchAds = async (_token, options = {}) => {
  const pg = pageQuery(options);
  let query = requireSupabase().from("ad_campaigns").select("*", { count: "exact" }).order("created_at", { ascending: false }).range(pg.from, pg.to);
  if (options.status) query = query.eq("status", options.status);
  const { data, count, error } = await query;
  fail(error, "Error cargando publicidad");
  return { ads: (data || []).map(mapAd), total: count || 0, page: pg.page, limit: pg.limit };
};
const adPatch = (payload) => ({
  ...(payload.name !== undefined ? { name: payload.name } : {}), ...(payload.status !== undefined ? { status: payload.status } : {}),
  ...(payload.placement !== undefined ? { placement: payload.placement } : {}), ...(payload.startsAt !== undefined ? { starts_at: payload.startsAt } : {}),
  ...(payload.endsAt !== undefined ? { ends_at: payload.endsAt } : {}), ...(payload.targeting !== undefined ? { targeting: payload.targeting } : {}),
  ...(payload.creative !== undefined ? { creative: payload.creative } : {}), updated_at: now(),
});
export const adminCreateAd = async (_token, payload) => {
  const { data, error } = await requireSupabase().from("ad_campaigns").insert(adPatch(payload)).select("*").single();
  fail(error, "Error creando publicidad");
  return { ad: mapAd(data) };
};
export const adminUpdateAd = async (id, _token, payload) => {
  const { data, error } = await requireSupabase().from("ad_campaigns").update(adPatch(payload)).eq("id", Number(id)).select("*").single();
  fail(error, "Error actualizando publicidad");
  return { ad: mapAd(data) };
};
export async function cleanCampaignImages() {
  const client=requireSupabase();
  const pending=async()=>{
    const {data,error}=await client.rpc("pending_campaign_images");
    fail(error);
    return data.map(row=>row.path);
  };
  const paths=await pending();
  if(!paths.length)return;
  const {error}=await client.storage.from("store-media").remove(paths);
  fail(error);
  if((await pending()).length)throw Error("Quedan imágenes pendientes.");
}

export const adminDeleteAd = async (id) => {
  const { error } = await requireSupabase().from("ad_campaigns").delete().eq("id", Number(id)).select("id").single();
  fail(error, "Error eliminando publicidad");
  return { success: true };
};
export const adminFetchAudit = async (_token, options = {}) => {
  const pg = pageQuery(options);
  let query = requireSupabase().from("audit_logs").select("*", { count: "exact" }).order("created_at", { ascending: false }).order("id", { ascending: false }).range(pg.from, pg.to);
  if (options.actorUserId) query = query.eq("actor_user_id", Number(options.actorUserId));
  if (options.action) query = query.ilike("action", `%${options.action}%`);
  if (options.entityType) query = query.eq("entity_type", options.entityType);
  if (options.from) query = query.gte("created_at", new Date(options.from).getTime());
  if (options.to) query = query.lte("created_at", new Date(options.to).getTime());
  const { data, count, error } = await query;
  fail(error, "Error cargando auditoría");
  const logs = (data || []).map((row) => ({ id: row.id, actorUserId: row.actor_user_id, actorEmail: row.actor_email, actorIsAdmin: row.actor_is_admin, action: row.action, entityType: row.entity_type, entityId: row.entity_id, before: row.before_data, after: row.after_data, ip: row.ip, userAgent: row.user_agent, createdAt: row.created_at }));
  return { events: logs, logs, audit: logs, total: count || 0, page: pg.page, limit: pg.limit };
};

const defaultPromotionConfig = {
  pricing: {
    "home": {
      "priceCents": 2500,
      "durationHours": 48,
      "currency": "xaf"
    },
    "boost": {
      "priceCents": 1000,
      "durationHours": 24,
      "currency": "xaf"
    },
    "category": {
      "priceCents": 500,
      "durationHours": 24,
      "currency": "xaf"
    },
    "search": {
      "priceCents": 750,
      "durationHours": 24,
      "currency": "xaf"
    }
  },
  limits: { home: 3, category: 3, search: 3, boost: 3 },
};
export const fetchPromotionConfig = async () => {
  const { data, error } = await requireSupabase().rpc("get_public_promotion_config");
  fail(error, "Error cargando configuración de promociones");
  return data || defaultPromotionConfig;
};
export async function muniAction(p,action,fields={}){
  const {error}=await requireSupabase().rpc("muni_payment",{p_id:p.id,p_action:action,p_version:p.version,...fields});
  fail(error,"No se pudo actualizar el pago");
}
export async function muniSettings(value){
  const settings=requireSupabase().from("global_settings");
  const {data,error}=value?await settings.upsert({key:"muni_manual",value,updated_at:now()}).select("value").single():
    await settings.select("value").eq("key","muni_manual").single();
  fail(error,"No se pudo cargar Muni Dinero");
  return data.value;
}
export async function muniSummary(){
  const {data,error}=await requireSupabase().rpc("muni_summary");
  fail(error);
  return data;
}
export async function muniAvailable(){
  const {data}=await requireSupabase().rpc("muni_available");
  return data===true;
}
export const fetchMyPromotions = async () => {
  const id = await currentProfileId();
  const { data, error } = await requireSupabase().from("product_promotions").select("*,muni_orders(*)").eq("user_id", id).order("created_at", { ascending: false }).limit(200);
  fail(error, "Error cargando promociones");
  return { promotions: (data || []).map(mapPromotion) };
};
export const requestProductPromotion = async (_token, payload) => {
  const id = await currentProfileId();
  const config = await fetchPromotionConfig();
  const plan = config.pricing?.[payload.promotionType];
  if (!plan || plan.currency!==payload.quote?.currency || plan.priceCents!==payload.quote?.priceCents || plan.durationHours!==payload.quote?.durationHours)
    throw new Error("La tarifa ha cambiado. Actualiza la página para revisarla.");
  const row = { product_id: Number(payload.productId), user_id: id, promotion_type: payload.promotionType, category: payload.promotionType === "category" ? payload.category : null, duration_hours: Number(plan.durationHours), price_cents: Number(plan.priceCents), currency: plan.currency || "eur", status: "pending_review", payment_status: "pending", created_at: now(), updated_at: now() };
  const { data, error } = await requireSupabase().from("product_promotions").insert(row).select("*").single();
  fail(error, "Error solicitando promoción");
  return { promotion: mapPromotion(data), message: "Solicitud de promoción creada (pendiente de aprobación)" };
};
export const fetchPromotedProducts = async ({ placement, category }) => {
  const {data,error}=await requireSupabase().rpc("live_placements",{p_placement:placement,p_category:category || null});
  fail(error,"Error cargando destacados");
  return data.map(row=>row.product_id);
};
export const adminFetchPromotions = async (_token, options = {}) => {
  const pg = pageQuery(options);
  let query = requireSupabase().from("product_promotions").select("*,muni_orders(*),products(title,image_url,status)", { count: "exact" }).order("created_at", { ascending: false }).range(pg.from, pg.to);
  if(options.status==="reported")query=query.not("muni_orders","is",null).eq("muni_orders.state","reported");
  else if(options.status==="expired") query=query.in("status",["active","paused","pending_review"]).lte("ends_at",now());
  else if(options.status){
    query=query.eq("status",options.status);
    if(["active","paused","pending_review"].includes(options.status))query=query.or("ends_at.is.null,ends_at.gt."+now());
  }
  if (options.promotionType) query = query.eq("promotion_type", options.promotionType);
  const { data, count, error } = await query;
  fail(error, "Error cargando promociones");
  return { promotions: (data || []).map(mapPromotion), total: count || 0, page: pg.page, limit: pg.limit };
};
export const adminPatchPromotion = async (_token, id, payload) => {
  const {data,error}=await requireSupabase().rpc("moderate_promotion",{
    p_id:id,p_action:payload.action,p_reason:payload.notes,p_version:payload.version
  });
  fail(error,"No se pudo actualizar la promoción");
  return { promotion: mapPromotion(data) };
};
export const adminGetPromotionConfig = async () => {
  const { data, error } = await requireSupabase().from("global_settings").select("key,value").in("key", ["promotion_pricing", "promotion_limits"]);
  fail(error, "Error cargando configuración de promociones");
  const values = Object.fromEntries((data || []).map((row) => [row.key, row.value]));
  return { pricing: values.promotion_pricing || defaultPromotionConfig.pricing, limits: values.promotion_limits || defaultPromotionConfig.limits };
};
export const adminPatchPromotionConfig = async (_token, payload) => {
  const rows = [];
  if (payload.pricing) rows.push({ key: "promotion_pricing", value: payload.pricing, updated_at: now() });
  if (payload.limits) rows.push({ key: "promotion_limits", value: payload.limits, updated_at: now() });
  const { error } = rows.length ? await requireSupabase().from("global_settings").upsert(rows, { onConflict: "key" }) : { error: null };
  fail(error, "Error guardando configuración de promociones");
  return { success: true };
};

export async function adminCounts(){
  const tables={users:"profiles",products:"products",stores:"stores",chats:"conversations",ads:"ad_campaigns",promotions:"product_promotions",pending:"product_promotions"};
  const entries=await Promise.all(Object.entries(tables).map(async ([id,table])=>{
    let query=requireSupabase().from(table).select("id",{count:"exact",head:true});
    if(id==="pending")query=query.eq("status","pending_review");
    const {count,error}=await query;
    fail(error,"No se pudo actualizar el resumen");
    return [id,count];
  }));
  return Object.fromEntries(entries);
}
