import test from "node:test";
import assert from "node:assert/strict";
import { initialFilters, isMonthlyRent, listingPrice, selectProducts, validateListing } from "../src/services/catalog.js";
import { euroToFcfa, fcfaToEuro } from "../src/services/format.js";
import { mergeMessages } from "../src/services/messages.js";

const rental = { title: "Apartamento", category: "Inmuebles", subcategory: "Viviendas en alquiler", location: "Malabo", price: "250000" };

test("alquiler: precio mensual y conversión exacta a FCFA tras guardar", () => {
  const price = Number(fcfaToEuro(validateListing(rental)).toFixed(4));
  assert.equal(euroToFcfa(price), 250000);
  assert.match(listingPrice({ ...rental, price }), /FCFA \/ mes$/);
  assert.equal(isMonthlyRent({ ...rental, category: "Otros" }), false);
  assert.equal(validateListing({ ...rental, stock: "-1" }), 250000);
});

test("inmuebles: exige tipo y ciudad, tanto al crear como al editar", () => {
  for (const subcategory of ["", "Otros"]) {
    assert.throws(() => validateListing({ ...rental, subcategory }), /tipo/);
  }
  assert.throws(() => validateListing({ ...rental, location: " " }), /ciudad/);
});

test("rechaza títulos, importes y existencias que no se pueden publicar", () => {
  assert.throws(() => validateListing({ ...rental, title: "  " }), /título/);
  for (const price of ["", "0", "0.5", "-3", "abc", "10000000000000"]) {
    assert.throws(() => validateListing({ ...rental, price }), /precio/);
  }
  for (const stock of ["-1", "3,2", "abc", "2147483648"]) {
    assert.throws(() => validateListing({ ...rental, category: "Otros", stock }), /stock/);
  }
});

test("filtros: precio en FCFA, ciudad y texto", () => {
  const ad = { ...rental, price: fcfaToEuro(rental.price) };
  const filter = { ...initialFilters, min: 250000, max: 250000, city: "malabo" };
  assert.deepEqual(selectProducts([ad], "APARTAMENTO", "Inmuebles", filter), [ad]);
  assert.deepEqual(selectProducts([ad], "", "Inmuebles", { ...filter, city: "Bata" }), []);
  assert.deepEqual(selectProducts([ad], "", "Tecnología", filter), []);
});

test("chat: envío, lectura atrasada y reconexión conservan orden y no duplican", () => {
  const sent = { id: 3, createdAt: 20, text: "Hola" };
  const history = [{ id: 2, createdAt: 20 }, { id: 1, createdAt: 15 }];
  const merged = mergeMessages([sent], history);
  assert.deepEqual(merged.map(m => m.id), [1, 2, 3]);
  const refreshed = mergeMessages(merged, [{ ...sent, id: "3", readBy: [4, 5] }]);
  assert.equal(refreshed.length, 3);
  assert.deepEqual(refreshed.at(-1).readBy, [4, 5]);
  assert.equal(mergeMessages([], []).length, 0);
});
