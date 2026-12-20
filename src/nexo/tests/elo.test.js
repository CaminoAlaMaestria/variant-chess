import { test } from "node:test";
import assert from "node:assert/strict";
import { ELO_START, kFactor, expectedScore, roundHalfAway, ratingChange } from "../elo.js";

test("todos empiezan en 1400", () => {
  assert.equal(ELO_START, 1400);
});

test("K: 40 en los primeros 30 partidos, 20 hasta 2400, 10 por encima", () => {
  assert.equal(kFactor(1400, 0), 40);
  assert.equal(kFactor(1400, 29), 40);
  assert.equal(kFactor(1400, 30), 20);
  assert.equal(kFactor(2399, 200), 20);
  assert.equal(kFactor(2400, 200), 10);
});

test("igualdad da 0,5 de puntuación esperada", () => {
  assert.equal(expectedScore(1400, 1400), 0.5);
});

test("400 puntos de ventaja dan ~0,91 de probabilidad", () => {
  assert.ok(Math.abs(expectedScore(1800, 1400) - 0.9091) < 0.001);
});

test("redondeo como PostgreSQL: medio punto alejándose de cero", () => {
  assert.equal(roundHalfAway(2.5), 3);
  assert.equal(roundHalfAway(-2.5), -3);
  assert.equal(roundHalfAway(-2.4), -2);
});

test("entre iguales (1400 vs 1400, primeras partidas) el ganador sube 20 y el perdedor baja 20", () => {
  const r = ratingChange({ whiteElo: 1400, whiteGames: 0, blackElo: 1400, blackGames: 0, winner: "w" });
  assert.deepEqual(r, { white: 20, black: -20 });
});

test("empate entre iguales no cambia el ELO", () => {
  const r = ratingChange({ whiteElo: 1400, whiteGames: 0, blackElo: 1400, blackGames: 0, winner: "draw" });
  assert.deepEqual(r, { white: 0, black: 0 });
});

test("ganar a un rival más fuerte da más puntos que ganar a uno más débil", () => {
  const fuerte = ratingChange({ whiteElo: 1400, whiteGames: 50, blackElo: 1700, blackGames: 50, winner: "w" });
  const debil = ratingChange({ whiteElo: 1400, whiteGames: 50, blackElo: 1100, blackGames: 50, winner: "w" });
  assert.ok(fuerte.white > debil.white);
});

test("cada jugador usa su propio K: un novato y un veterano no suman y restan lo mismo", () => {
  // Novato (K=40, 0 partidas) gana a veterano (K=10, 500 partidas, 2500 de ELO)
  const r = ratingChange({ whiteElo: 1400, whiteGames: 0, blackElo: 2500, blackGames: 500, winner: "w" });
  assert.notEqual(r.white, -r.black);
  assert.ok(r.white > 0 && r.black < 0);
});

test("la suma de cambios es cero solo si K coincide", () => {
  const igual = ratingChange({ whiteElo: 1500, whiteGames: 50, blackElo: 1500, blackGames: 50, winner: "b" });
  assert.equal(igual.white + igual.black, 0);
});
