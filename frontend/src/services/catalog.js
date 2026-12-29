import { EUR_TO_XAF, euroToFcfa, priceLabel } from "./format.js";

export const categoryNames = ["Tecnología", "Moda", "Hogar", "Inmuebles", "Motor", "Gaming", "Deporte", "Niños", "Belleza", "Coleccionismo", "Mascotas", "Servicios", "Otros"];

export const initialFilters = { city: "", condition: "", min: "", max: "", order: "recommended" };
export const propertyTypes = [
  { id: "land", label: "Terrenos en venta", short: "Terrenos", icon: "land" },
  { id: "sale", label: "Viviendas en venta", short: "En venta", icon: "home" },
  { id: "rent", label: "Viviendas en alquiler", short: "En alquiler", icon: "rent" },
];

export const isPropertyProduct = product => product?.category === "Inmuebles" && propertyTypes.some(type => type.label === product.subcategory);
export const isMonthlyRent = product => product?.category === "Inmuebles" && product?.subcategory === "Viviendas en alquiler";
export const getPropertyType = product => product?.category === "Inmuebles"
  ? propertyTypes.find(type => type.label === product.subcategory) || null : null;
export const listingPrice = product => priceLabel(product.price) + (isMonthlyRent(product) ? " / mes" : "");

export function validateListing({ title, price, category, subcategory, location, stock }) {
  const cleanTitle = String(title || "").trim();
  if (cleanTitle.length < 3 || cleanTitle.length > 70) throw new Error("El título debe tener entre 3 y 70 caracteres.");
  const amount = Number(String(price).trim().replace(",", "."));
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount >= 1e10 * EUR_TO_XAF) {
    throw new Error("Indica un precio válido en FCFA, sin decimales.");
  }
  if (category === "Inmuebles") {
    if (!getPropertyType({ category, subcategory })) throw new Error("Selecciona el tipo de inmueble.");
    if (!location?.trim()) throw new Error("Indica la ciudad del inmueble.");
  } else if (stock !== "" && stock != null && (!/^\d+$/.test(stock) || Number(stock) > 2147483647)) {
    throw new Error("El stock debe ser un número entero igual o mayor que cero.");
  }
  return amount;
}

export function normalize(value) {
  return String(value || "").trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

export function matchesProduct(product, query) {
  const searchable = normalize([product.title, product.category, product.subcategory, product.location, product.description, product.sellerName].join(" "));
  return normalize(query).split(/\s+/).every(word => searchable.includes(word));
}

export function selectProducts(products, search, category, filters) {
  const result = products.filter(product => {
    const price = euroToFcfa(product.price);
    return (!category || category === product.category)
      && (!filters.city || normalize(product.location) === normalize(filters.city))
      && (!filters.condition || filters.condition === product.condition)
      && (!filters.min || price >= Number(filters.min))
      && (!filters.max || price <= Number(filters.max))
      && (!search || matchesProduct(product, search));
  });
  const timestamp = p => Number(p.createdAt) || Date.parse(p.createdAt) || 0;
  if (filters.order === "newest") result.sort((a, b) => timestamp(b) - timestamp(a));
  if (filters.order === "asc") result.sort((a, b) => a.price - b.price);
  if (filters.order === "desc") result.sort((a, b) => b.price - a.price);
  return result;
}
