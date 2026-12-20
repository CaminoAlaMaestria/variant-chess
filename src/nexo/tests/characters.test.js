import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dayKey,
  loadUses,
  usesLeft,
  spendUse,
  validateLoadout,
  addToCrew,
  USES_KEY,
  USES_PER_DAY,
  MAX_CREW,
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

test("el día se calcula en hora de Madrid", () => {
  // 23:30 UTC del 4 de diciembre es medianoche pasada en Madrid (UTC+1)
  assert.equal(dayKey(new Date("2026-12-04T22:30:00Z")), "2026-12-04");
  assert.equal(dayKey(new Date("2026-12-04T23:30:00Z")), "2026-12-05");
});

test("los usos se reinician a medianoche de Madrid", () => {
  const s = memoryStorage();
  const before = new Date("2026-12-04T22:30:00Z");
  let uses = loadUses(s, before);
  uses = spendUse(s, uses, "nyx", before).uses;
  uses = spendUse(s, uses, "nyx", before).uses;
  assert.equal(usesLeft(uses, "nyx"), 0);

  const after = new Date("2026-12-04T23:30:00Z");
  const next = loadUses(s, after);
  assert.equal(usesLeft(next, "nyx"), USES_PER_DAY);
});

test("no se puede usar un personaje más de dos veces al día", () => {
  const s = memoryStorage();
  const now = new Date("2026-12-05T12:00:00Z");
  let uses = loadUses(s, now);
  const first = spendUse(s, uses, "vega", now);
  assert.equal(first.ok, true);
  const second = spendUse(s, uses, "vega", now); // estado viejo a propósito: el almacenamiento manda
  assert.equal(second.ok, true);
  const third = spendUse(s, uses, "vega", now);
  assert.equal(third.ok, false);
  assert.equal(usesLeft(third.uses, "vega"), 0);
  // Otros personajes no se ven afectados
  assert.equal(usesLeft(loadUses(s, now), "kairo"), USES_PER_DAY);
});

test("los usos se guardan en el almacenamiento", () => {
  const s = memoryStorage();
  const now = new Date("2026-12-05T12:00:00Z");
  spendUse(s, loadUses(s, now), "iris", now);
  const saved = JSON.parse(s._data[USES_KEY]);
  assert.deepEqual(saved, { day: "2026-12-05", counts: { iris: 1 } });
});

test("datos corruptos cuentan como día nuevo", () => {
  const s = memoryStorage({ [USES_KEY]: "{no-json" });
  const uses = loadUses(s, new Date("2026-12-05T12:00:00Z"));
  assert.deepEqual(uses.counts, {});
});

test("la partida admite 1 a 3 personajes distintos de la nave", () => {
  const crew = ["nyx", "kairo", "vega", "iris"];
  assert.equal(validateLoadout(["nyx"], crew).ok, true);
  assert.equal(validateLoadout(["nyx", "kairo", "vega"], crew).ok, true);
  assert.equal(validateLoadout(["nyx", "kairo", "vega", "iris"], crew).ok, false);
  assert.equal(validateLoadout([], crew).ok, false);
  assert.equal(validateLoadout(["nyx", "nyx"], crew).ok, false);
  assert.equal(validateLoadout(["naia"], crew).ok, false);
});

test("la nave admite hasta 6; el séptimo obliga a descartar", () => {
  let state = { crew: ["nyx", "kairo", "vega", "iris", "naia", "ignis"], abandoned: [] };
  const blocked = addToCrew(state, "nueva");
  assert.equal(blocked.ok, false);
  assert.equal(blocked.needsDiscard, true);
  assert.equal(blocked.state.crew.length, MAX_CREW);

  const done = addToCrew(state, "nueva", "naia");
  assert.equal(done.ok, true);
  assert.equal(done.state.crew.length, MAX_CREW);
  assert.ok(done.state.crew.includes("nueva"));
  assert.ok(!done.state.crew.includes("naia"));
  assert.deepEqual(done.state.abandoned, ["naia"]);
});

test("no se puede descartar un personaje que no está en la nave", () => {
  const state = { crew: ["nyx", "kairo", "vega", "iris", "naia", "ignis"], abandoned: [] };
  assert.equal(addToCrew(state, "nueva", "fantasma").ok, false);
});

test("un personaje ya en la nave no se duplica", () => {
  const state = { crew: ["nyx"], abandoned: [] };
  const r = addToCrew(state, "nyx");
  assert.equal(r.ok, true);
  assert.deepEqual(r.state.crew, ["nyx"]);
});
