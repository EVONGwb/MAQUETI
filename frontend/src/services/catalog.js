import { euroToFcfa } from "./format.js";

export const categoryNames = ["Tecnología", "Moda", "Hogar", "Motor", "Gaming", "Deporte", "Niños", "Belleza", "Coleccionismo", "Mascotas", "Servicios", "Otros"];

export const initialFilters = { city: "", condition: "", min: "", max: "", order: "recommended" };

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
