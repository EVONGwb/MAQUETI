import test from "node:test";
import assert from "node:assert/strict";
import {rateLabel,splitListings} from "../src/services/promotions.js";

test("FCFA enteros y tarifas históricas",()=>{
  assert.equal(rateLabel({currency:"xaf",priceCents:500}),"500 FCFA");
  assert.equal(rateLabel({currency:"eur",priceCents:100}),"656 FCFA");
});

test("los destacados no reintroducen productos filtrados ni se duplican",()=>{
  const {featured,regular}=splitListings([{id:1},{id:2},{id:3}],["2",4]);
  assert.deepEqual(featured,[{id:2,isPromoted:true}]);
  assert.deepEqual(regular,[{id:1},{id:3}]);
});
