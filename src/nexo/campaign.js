// Campaign progress (seals / crew), versioned and separate from the saved game (SESSION_KEY).
export const CAMPAIGN_KEY = "evolution-campaign-v1";
const fresh = () => ({ version: 1, seals: [], crew: [] });

export function loadCampaign(storage) {
  try {
    const raw = storage?.getItem(CAMPAIGN_KEY);
    if (!raw) return fresh();
    const d = JSON.parse(raw);
    if (!d || d.version !== 1) return fresh();
    const list = (x) => (Array.isArray(x) ? [...new Set(x.filter((s) => typeof s === "string"))] : []);
    return { version: 1, seals: list(d.seals), crew: list(d.crew) };
  } catch {
    return fresh();
  }
}

export function saveCampaign(storage, c) {
  try {
    storage.setItem(CAMPAIGN_KEY, JSON.stringify(c));
    return storage.getItem(CAMPAIGN_KEY) === JSON.stringify(c);
  } catch {
    return false;
  }
}

// A real, fresh human win against NYX: bot mode, Come-come, winner === human color,
// and only on the transition from "no result" to "result" during this session.
export function isNyxWin({ prevResult, result, mode, variant, human }) {
  return !prevResult && !!result && mode === "bot" && variant === "comecome" && !!result.winner && result.winner === human;
}

// Idempotent: returns { campaign, granted } — granted false when NYX was already recruited.
export function recruitNyx(c) {
  if (c.seals.includes("nyx")) return { campaign: c, granted: false };
  return {
    campaign: { ...c, seals: [...c.seals, "nyx"], crew: [...new Set([...c.crew, "nyx"])] },
    granted: true,
  };
}

// Canonical narrative order of the first world. Ids are stable storage keys.
export const WORLD_1_ORDER = [
  { character: "NYX", variant: "comecome" },
  { character: "KAIRO", variant: "correlativo" },
  { character: "VEGA", variant: "azar" },
  { character: "IRIS", variant: "renacer" },
  { character: "NAIA", variant: "mojado" },
  { character: "IGNIS", variant: "volcan" },
];

// Same campaign key as NYX, with strict guards for a live KAIRO victory.
export function isKairoWin({ prevResult, result, mode, variant, human, started, isAnalysis, historyLength, imported = false }) {
  return !prevResult && !!result && started === true && !isAnalysis && !imported &&
    Number.isInteger(historyLength) && historyLength > 0 &&
    mode === "bot" && variant === "correlativo" && ["w", "b"].includes(human) && result.winner === human;
}
export function recruitKairo(c) {
  if (c.seals.includes("kairo")) return { campaign: c, granted: false };
  return { campaign: { ...c, seals: [...c.seals, "kairo"], crew: [...new Set([...c.crew, "kairo"])] }, granted: true };
}

// ---- Desbloqueo por progreso (mundo 1) ----
// Cada rival solo se puede desafiar si ya has ganado al anterior del orden.
// La primera (NYX) siempre está abierta. Ganar a un rival = su sello.
export const CHARACTER_ORDER = WORLD_1_ORDER.map((e) => ({
  id: e.character.toLowerCase(),
  name: e.character,
  variant: e.variant,
}));

// Devuelve el rival que hay que ganar antes, o null si la variante está abierta.
export function lockFor(c, variant) {
  const i = CHARACTER_ORDER.findIndex((e) => e.variant === variant);
  if (i <= 0) return null;
  const prev = CHARACTER_ORDER[i - 1];
  return c.seals.includes(prev.id) ? null : prev;
}

// Victoria humana fresca contra el bot de una variante concreta (misma guarda que KAIRO).
export function isBotWin(
  { prevResult, result, mode, variant, human, started, isAnalysis, historyLength, imported = false },
  expectedVariant,
) {
  return (
    !prevResult && !!result && started === true && !isAnalysis && !imported &&
    Number.isInteger(historyLength) && historyLength > 0 &&
    mode === "bot" && variant === expectedVariant && ["w", "b"].includes(human) &&
    result.winner === human
  );
}

// Sello + tripulación para cualquier rival del mundo 1. Idempotente.
export function recruitCharacter(c, id) {
  if (c.seals.includes(id)) return { campaign: c, granted: false };
  return {
    campaign: { ...c, seals: [...c.seals, id], crew: [...new Set([...c.crew, id])] },
    granted: true,
  };
}

// Qué rival del mundo 1 acabas de ganar (o null). NYX y KAIRO tienen su propia ruta.
export function botWinCharacter(args) {
  const hit = CHARACTER_ORDER.find((e) => e.id !== "nyx" && e.id !== "kairo" && isBotWin(args, e.variant));
  return hit ? hit.id : null;
}
