import { euroToFcfa } from "./format.js";

export const zones = {
  home: ["Inicio", "Debajo de la portada, antes de Vivienda y terrenos."],
  boost: ["Explorar", "En la primera fila del catálogo general de Explorar."],
  category: ["Categoría", "Antes de los resultados de tu categoría."],
  search: ["Búsqueda", "Antes de los resultados, solo si tu anuncio coincide con la búsqueda."]
};

// Legacy EUR tariffs use cents. XAF has no fractional unit.
export function rateFcfa(plan) {
  return plan.currency === "xaf" ? Number(plan.priceCents) : euroToFcfa(plan.priceCents / 100);
}

export function rateLabel(plan) {
  const amount = rateFcfa(plan);
  return amount === 0 ? "Gratis" : amount.toLocaleString("es-GQ",{useGrouping:"always"}) + " FCFA";
}

export function splitListings(list, ids) {
  const featured = [], regular = [];
  const promoted = new Set(ids.map(String));
  for (const product of list) {
    if (promoted.has(String(product.id))) featured.push({...product,isPromoted:true});
    else regular.push(product);
  }
  return {featured, regular};
}
