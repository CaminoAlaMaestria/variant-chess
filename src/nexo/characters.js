// Personajes: límites de uso diario, equipo por partida y capacidad de la nave.
// Sin lógica de motor aquí: solo estado y reglas de inventario, probadas en tests/characters.test.js.

export const USES_PER_DAY = 2; // usos por personaje y día
export const MAX_LOADOUT = 3; // personajes por partida
export const MAX_CREW = 6; // personajes en la nave a la vez
export const USES_KEY = "evolution-char-uses-v1";
export const EXTRA_KEY = "evolution-char-extra-v1"; // usos extra del día (anuncio) y compra
export const DAY_TZ = "Europe/Madrid"; // el día se reinicia a medianoche en Madrid

// Fecha local de Madrid como "YYYY-MM-DD".
export function dayKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DAY_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

// Contadores del día actual. Si el día guardado no es hoy, se empieza de cero.
export function loadUses(storage, now = new Date()) {
  const today = dayKey(now);
  const counts = {};
  try {
    const raw = storage?.getItem(USES_KEY);
    const d = raw ? JSON.parse(raw) : null;
    if (d && d.day === today && d.counts && typeof d.counts === "object") {
      for (const [id, n] of Object.entries(d.counts)) {
        if (Number.isInteger(n) && n >= 0) counts[id] = n;
      }
    }
  } catch {
    // Dato corrupto: se trata como día nuevo.
  }
  return { day: today, counts, extra: loadExtra(storage, now) };
}

// Usos extra de hoy: { day, grants: { id: n }, unlimited: bool }.
function loadExtra(storage, now = new Date()) {
  const today = dayKey(now);
  const empty = { day: today, grants: {}, unlimited: false };
  try {
    const raw = storage?.getItem(EXTRA_KEY);
    const d = raw ? JSON.parse(raw) : null;
    if (!d || d.day !== today) return empty;
    const grants = {};
    for (const [id, n] of Object.entries(d.grants || {})) {
      if (Number.isInteger(n) && n >= 0) grants[id] = n;
    }
    return { day: today, grants, unlimited: d.unlimited === true };
  } catch {
    return empty;
  }
}

export function usesLeft(uses, id) {
  if (uses.extra?.unlimited) return Infinity;
  const extra = uses.extra?.grants?.[id] || 0;
  return Math.max(0, USES_PER_DAY + extra - (uses.counts[id] || 0));
}

// Gasta un uso. Devuelve { ok, uses } y guarda si hay storage.
export function spendUse(storage, uses, id, now = new Date()) {
  // El almacenamiento manda: así un estado desactualizado no permite usos extra.
  const current = storage ? loadUses(storage, now) : uses.day === dayKey(now) ? uses : loadUses(null, now);
  if (usesLeft(current, id) <= 0) return { ok: false, uses: current };
  const next = {
    day: current.day,
    counts: { ...current.counts, [id]: (current.counts[id] || 0) + 1 },
    extra: current.extra,
  };
  try {
    storage?.setItem(USES_KEY, JSON.stringify({ day: next.day, counts: next.counts }));
  } catch {
    // Sin almacenamiento el uso vale solo para esta sesión.
  }
  return { ok: true, uses: next };
}

// Vuelve a usar el mismo personaje ese día tras ver un anuncio en vídeo (+1 uso)
// o tras comprar la app (sin límite). Cualquier otro origen se rechaza.
export function grantAccess(storage, uses, id, source, now = new Date()) {
  if (source !== "ad" && source !== "purchase") {
    return { ok: false, reason: "Origen no válido." };
  }
  const current = storage ? loadUses(storage, now) : uses;
  const extra = current.extra?.day === dayKey(now) ? current.extra : { day: dayKey(now), grants: {}, unlimited: false };
  const next = source === "purchase"
    ? { ...extra, unlimited: true }
    : { ...extra, grants: { ...extra.grants, [id]: (extra.grants[id] || 0) + 1 } };
  try {
    storage?.setItem(EXTRA_KEY, JSON.stringify({ day: next.day, grants: next.grants, unlimited: next.unlimited }));
  } catch {
    // Sin almacenamiento el acceso vale solo para esta sesión.
  }
  return { ok: true, uses: { ...current, extra: next } };
}

// Equipo de la partida: 1 a 3 personajes distintos, todos de la nave.
export function validateLoadout(ids, crew) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return { ok: false, reason: "Elige al menos un personaje." };
  }
  if (ids.length > MAX_LOADOUT) {
    return { ok: false, reason: `Máximo ${MAX_LOADOUT} personajes por partida.` };
  }
  if (new Set(ids).size !== ids.length) {
    return { ok: false, reason: "Un personaje no puede repetirse." };
  }
  if (ids.some((id) => !crew.includes(id))) {
    return { ok: false, reason: "Solo puedes llevar personajes de tu nave." };
  }
  return { ok: true };
}

// Añade un personaje a la nave. Si está llena, hay que indicar cuál descartar.
// El descartado pasa a "abandonados", desde donde se puede recuperar al viajar.
export function addToCrew(state, id, discard = null) {
  const { crew, abandoned = [] } = state;
  if (crew.includes(id)) return { ok: true, state };
  if (crew.length < MAX_CREW) {
    return { ok: true, state: { crew: [...crew, id], abandoned: abandoned.filter((x) => x !== id) } };
  }
  if (!discard || !crew.includes(discard)) {
    return { ok: false, needsDiscard: true, state };
  }
  return {
    ok: true,
    state: {
      crew: [...crew.filter((x) => x !== discard), id],
      abandoned: [...abandoned.filter((x) => x !== id), discard],
    },
  };
}

// Recupera a un personaje abandonado (al viajar a un mundo explorado).
// Solo vale si está en "abandonados"; la nave llena aplica la misma regla de descarte.
export function recoverCharacter(state, id, discard = null) {
  const abandoned = state.abandoned || [];
  if (!abandoned.includes(id)) {
    return { ok: false, reason: "Ese personaje no está abandonado." };
  }
  return addToCrew(state, id, discard);
}
