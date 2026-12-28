const fcfaFormatter = new Intl.NumberFormat("es-GQ", { maximumFractionDigits: 0, useGrouping: "always" });
// Product prices stay stored in EUR for compatibility; the interface uses XAF.
export const EUR_TO_XAF = 655.957;

const numericAmount = (value) => (typeof value === "string" ? Number(value.trim().replace(",", ".")) : Number(value));

export const priceLabel = (value) => {
  if (value === undefined || value === null || !Number.isFinite(Number(value))) return "—";
  return `${fcfaFormatter.format(Math.round(Number(value) * EUR_TO_XAF))} FCFA`;
};

export const euroPriceLabel = (value) => {
  if (value === undefined || value === null || !Number.isFinite(Number(value))) return "—";
  return `${Number(value)} €`;
};

export const euroToFcfa = (value) => {
  const amount = numericAmount(value);
  return Number.isFinite(amount) ? Math.round(amount * EUR_TO_XAF) : NaN;
};

export const fcfaToEuro = (value) => {
  const amount = numericAmount(value);
  return Number.isFinite(amount) ? amount / EUR_TO_XAF : NaN;
};
