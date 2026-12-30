import React from "react";

export default function LegalLinks() {
  return (
    <nav aria-label="Información legal" style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "8px 18px", padding: "16px 0", fontSize: "0.875rem" }}>
      <a href="/privacidad.html" target="_blank" rel="noopener noreferrer">Política de privacidad</a>
      <a href="/condiciones.html" target="_blank" rel="noopener noreferrer">Condiciones de uso</a>
    </nav>
  );
}
