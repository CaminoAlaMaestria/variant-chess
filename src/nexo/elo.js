// Rating «ELO Evolution»: 1400 al empezar, estilo Chess.com/Lichess.
// Espejo de la función finish_match de supabase/migrations/001_multijugador.sql.
// Las partidas contra bot NO cambian el ELO (decisión de diseño).

export const ELO_START = 1400;

// K por jugador: 40 en los primeros 30 partidos, 20 hasta 2400, 10 por encima.
export function kFactor(elo, games) {
  if (games < 30) return 40;
  if (elo < 2400) return 20;
  return 10;
}

// Probabilidad esperada de ganar para un jugador con `elo` frente a `oppElo`.
export function expectedScore(elo, oppElo) {
  return 1 / (1 + Math.pow(10, (oppElo - elo) / 400));
}

// Redondeo como round() de PostgreSQL: medio punto alejándose del cero.
export function roundHalfAway(x) {
  return x < 0 ? -Math.round(-x) : Math.round(x);
}

// winner: "w" | "b" | "draw". Devuelve el cambio de cada jugador; la suma es cero solo si ambos K coinciden.
export function ratingChange({ whiteElo, whiteGames, blackElo, blackGames, winner }) {
  const sw = winner === "w" ? 1 : winner === "draw" ? 0.5 : 0;
  const ew = expectedScore(whiteElo, blackElo);
  const eb = expectedScore(blackElo, whiteElo);
  const dw = roundHalfAway(kFactor(whiteElo, whiteGames) * (sw - ew));
  const db = roundHalfAway(kFactor(blackElo, blackGames) * ((1 - sw) - eb));
  return { white: dw, black: db };
}
