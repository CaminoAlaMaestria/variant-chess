// Azar v2: count principal WHITE + BLACK turns, never individual moves.
// A forced reply to face 3 belongs to the original roller's principal turn.
export const DICE_RULES_VERSION = 2;
export function diceVersion(state) {
  const v = state.diceRulesVersion === undefined ? 1 : state.diceRulesVersion;
  if (v !== 1 && v !== 2) throw new Error("Versión de reglas de Azar desconocida.");
  return v;
}
export function diceFullmove(state) {
  if (diceVersion(state) === 1) return null;
  const n = state.diceFullmove;
  if (!Number.isSafeInteger(n) || n < 1) throw new Error("Contador de jugadas completas de Azar no válido.");
  return n;
}
export function availableDiceFaces(state) {
  const n = diceFullmove(state);
  const count = n === null || n < 25 ? 6 : n < 30 ? 5 : n < 35 ? 4 : 3;
  return Array.from({ length: count }, (_, i) => i + 1);
}
// Rejection sampling avoids modulo bias for 3, 5 and 6 faces.
export function randomDiceFace(state, draw = () => {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return a[0];
}) {
  const faces = availableDiceFaces(state);
  const limit = Math.floor(4294967296 / faces.length) * faces.length;
  let n;
  do {
    n = draw();
    if (!Number.isInteger(n) || n < 0 || n >= 4294967296) throw new Error("Fuente aleatoria no válida.");
  } while (n >= limit);
  return faces[n % faces.length];
}
export function diceProgressProblem(state) {
  try {
    const version = diceVersion(state);
    if (version === 1) return "";
    const n = diceFullmove(state), d = state.dice;
    if (!d || !["roll", "move", "remove"].includes(d.phase)) return "Fase de Azar no válida.";
    if (d.phase === "roll") {
      if (d.face !== null || d.reply !== false || d.roller !== state.turn || state.remaining !== 0) return "Tirada pendiente incoherente.";
    } else {
      if (d.fullmove !== n || d.rulesVersion !== version || !availableDiceFaces(state).includes(d.face)) return "Tirada incompatible con la fase del dado.";
      if (typeof d.reply !== "boolean" || !["w", "b"].includes(d.roller)) return "Jugador de la tirada no válido.";
      if (d.reply ? d.face !== 3 || d.roller === state.turn : d.roller !== state.turn) return "Respuesta de dado incoherente.";
      if (d.phase === "remove" && (d.face !== 6 || d.reply || state.remaining !== 1)) return "Extracción incoherente.";
      if (!Number.isInteger(state.remaining) || state.remaining < 1 || state.remaining > d.total || ![1, 2].includes(d.total)) return "Secuencia de dado no válida.";
    }
    return "";
  } catch (e) { return e.message; }
}
export function assertDiceProgress(state) {
  const problem = diceProgressProblem(state);
  if (problem) throw new Error(problem);
}
