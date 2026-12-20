import test from "node:test";
import assert from "node:assert/strict";
import { lockFor, isBotWin, recruitCharacter, botWinCharacter, CHARACTER_ORDER } from "../campaign.js";

const none = { version: 1, seals: [], crew: [] };
const win = { prevResult: null, result: { winner: "w" }, mode: "bot", variant: "renacer", human: "w", started: true, isAnalysis: false, historyLength: 12 };

test("orden del mundo 1 es NYX, KAIRO, VEGA, IRIS, NAIA, IGNIS", () => {
  assert.deepEqual(CHARACTER_ORDER.map((e) => e.id), ["nyx", "kairo", "vega", "iris", "naia", "ignis"]);
});
test("NYX siempre está abierta", () => assert.equal(lockFor(none, "comecome"), null));
test("KAIRO pide NYX antes", () => assert.equal(lockFor(none, "correlativo").id, "nyx"));
test("KAIRO se abre tras ganar a NYX", () => assert.equal(lockFor({ ...none, seals: ["nyx"] }, "correlativo"), null));
test("NAIA no se abre sin IRIS aunque tengas las demás", () => {
  const c = { ...none, seals: ["nyx", "kairo", "vega"] };
  assert.equal(lockFor(c, "mojado").id, "iris");
});
test("NAIA se abre tras ganar a IRIS", () => assert.equal(lockFor({ ...none, seals: ["nyx", "kairo", "vega", "iris"] }, "mojado"), null));
test("ganar a IRIS no abre IGNIS", () => assert.equal(lockFor({ ...none, seals: ["iris"] }, "volcan").id, "naia"));
test("victoria contra IRIS cuenta", () => assert.equal(isBotWin(win, "renacer"), true));
test("derrota contra IRIS no cuenta", () => assert.equal(isBotWin({ ...win, result: { winner: "b" } }, "renacer"), false));
test("partida local no cuenta", () => assert.equal(isBotWin({ ...win, mode: "local" }, "renacer"), false));
test("partida cargada ya terminada no cuenta", () => assert.equal(isBotWin({ ...win, prevResult: { winner: "w" } }, "renacer"), false));
test("partida sin movimientos no cuenta", () => assert.equal(isBotWin({ ...win, historyLength: 0 }, "renacer"), false));
test("botWinCharacter identifica a IRIS", () => assert.equal(botWinCharacter(win), "iris"));
test("botWinCharacter ignora NYX y KAIRO", () => assert.equal(botWinCharacter({ ...win, variant: "comecome" }), null));
test("reclutar dos veces concede un sello", () => {
  const a = recruitCharacter(none, "iris");
  const b = recruitCharacter(a.campaign, "iris");
  assert.equal(a.granted, true); assert.equal(b.granted, false); assert.deepEqual(b.campaign.seals, ["iris"]);
});
