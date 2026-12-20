import { test } from "node:test";
import assert from "node:assert/strict";
import {
  loadUses,
  usesLeft,
  spendUse,
  grantAccess,
  recoverCharacter,
  USES_PER_DAY,
  MAX_CREW,
  EXTRA_KEY,
} from "../characters.js";

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v);
    },
    _data: data,
  };
}

const NOON = new Date("2026-12-05T12:00:00Z");

test("sin anuncio ni compra, el tercer uso del día se bloquea", () => {
  const s = memoryStorage();
  let uses = loadUses(s, NOON);
  for (let i = 0; i < USES_PER_DAY; i++) uses = spendUse(s, uses, "vega", NOON).uses;
  const blocked = spendUse(s, uses, "vega", NOON);
  assert.equal(blocked.ok, false);
});

test("ver un anuncio da un uso extra solo a ese personaje", () => {
  const s = memoryStorage();
  let uses = loadUses(s, NOON);
  for (let i = 0; i < USES_PER_DAY; i++) uses = spendUse(s, uses, "vega", NOON).uses;
  const granted = grantAccess(s, uses, "vega", "ad", NOON);
  assert.equal(granted.ok, true);
  assert.equal(usesLeft(granted.uses, "vega"), 1);
  assert.equal(spendUse(s, granted.uses, "vega", NOON).ok, true);
  // Otro personaje no hereda el extra
  assert.equal(usesLeft(granted.uses, "kairo"), USES_PER_DAY);
});

test("comprar la app quita el límite diario", () => {
  const s = memoryStorage();
  const granted = grantAccess(s, loadUses(s, NOON), "nyx", "purchase", NOON);
  assert.equal(granted.ok, true);
  assert.equal(usesLeft(granted.uses, "nyx"), Infinity);
  let uses = granted.uses;
  for (let i = 0; i < 5; i++) {
    const r = spendUse(s, uses, "nyx", NOON);
    assert.equal(r.ok, true);
    uses = r.uses;
  }
});

test("un origen distinto de anuncio o compra se rechaza", () => {
  const s = memoryStorage();
  const r = grantAccess(s, loadUses(s, NOON), "vega", "gratis", NOON);
  assert.equal(r.ok, false);
  assert.equal(s._data[EXTRA_KEY], undefined);
});

test("los extras caducan al cambiar de día (medianoche de Madrid)", () => {
  const s = memoryStorage();
  grantAccess(s, loadUses(s, NOON), "vega", "ad", NOON);
  const manana = new Date("2026-12-05T23:30:00Z"); // ya es 6 de diciembre en Madrid
  const uses = loadUses(s, manana);
  assert.equal(usesLeft(uses, "vega"), USES_PER_DAY);
});

test("recuperar un personaje abandonado exige que esté abandonado", () => {
  const state = { crew: ["nyx"], abandoned: ["iris"] };
  assert.equal(recoverCharacter(state, "iris").ok, true);
  assert.equal(recoverCharacter(state, "naia").ok, false);
});

test("recuperar con la nave llena obliga a descartar a alguien", () => {
  const crew = ["nyx", "kairo", "vega", "naia", "ignis", "nueva1"];
  assert.equal(crew.length, MAX_CREW);
  const state = { crew, abandoned: ["iris"] };
  const blocked = recoverCharacter(state, "iris");
  assert.equal(blocked.ok, false);
  assert.equal(blocked.needsDiscard, true);

  const done = recoverCharacter(state, "iris", "nueva1");
  assert.equal(done.ok, true);
  assert.ok(done.state.crew.includes("iris"));
  assert.ok(!done.state.crew.includes("nueva1"));
  assert.ok(done.state.abandoned.includes("nueva1"));
  assert.ok(!done.state.abandoned.includes("iris"));
});
