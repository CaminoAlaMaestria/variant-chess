// Multijugador de Evolution Chess sobre Supabase (Lovable Cloud).
// Requiere el cliente de supabase-js ya creado en el proyecto y la migración 001_multijugador.sql aplicada.
// Diseño de bajo coste: una llamada RPC para entrar en cola, una suscripción Realtime para
// la partida (sin sondeos), y un único temporizador de 20 s para el bot.

export const BOT_WAIT_MS = 20000; // tiempo de espera antes de que entre un bot (sin avisar)

// Busca partida. Devuelve { matchId, bot } cuando hay rival. Llama onWaiting() si queda en cola.
// Si pasan BOT_WAIT_MS sin rival, la función start_bot_match crea la partida contra un bot.
export async function findGame(supabase, variant, { onWaiting } = {}) {
  const { data, error } = await supabase.rpc("join_queue", { p_variant: variant });
  if (error) throw error;
  if (data.status === "matched") return { matchId: data.match_id, bot: false };

  onWaiting?.();
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      supabase.removeChannel(channel);
      resolve(value);
    };

    // Rival real: aparece una partida donde somos blancas o negras.
    const channel = supabase
      .channel("matchmaking-" + Date.now())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "matches" }, (payload) => {
        finish({ matchId: payload.new.id, bot: !!payload.new.is_bot });
      })
      .subscribe();

    // Sin rival tras 20 s: bot. Si ya había rival, la función devuelve null y no hace nada.
    const timer = setTimeout(async () => {
      try {
        const { data: botId, error: botErr } = await supabase.rpc("start_bot_match", { p_variant: variant });
        if (botErr) throw botErr;
        if (botId) finish({ matchId: botId, bot: true });
      } catch (e) {
        if (!done) { done = true; supabase.removeChannel(channel); reject(e); }
      }
    }, BOT_WAIT_MS);
  });
}

// Suscripción a las jugadas de una partida (solo INSERT). Devuelve la función para cancelar.
export function subscribeMoves(supabase, matchId, onMove) {
  const channel = supabase
    .channel("moves-" + matchId)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "moves", filter: "match_id=eq." + matchId },
      (payload) => onMove({ ply: payload.new.ply, uci: payload.new.uci, byUser: payload.new.by_user }),
    )
    .subscribe();
  return () => supabase.removeChannel(channel);
}

// Envía una jugada en UCI (p. ej. "e2e4"). La validación de turno está en el servidor.
export async function sendMove(supabase, matchId, uci) {
  const { data, error } = await supabase.rpc("submit_move", { p_match: matchId, p_uci: uci });
  if (error) throw error;
  return data; // número de jugada
}

// Informa del resultado. winner: "w" | "b" | "draw". Solo la primera comunicación cuenta.
export async function reportResult(supabase, matchId, winner) {
  const { data, error } = await supabase.rpc("finish_match", { p_match: matchId, p_winner: winner });
  if (error) throw error;
  return data; // { status, rated, delta_white? }
}

// Sale de la cola (por ejemplo, al cerrar la pantalla de búsqueda).
export async function leaveQueue(supabase) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("queue").delete().eq("user_id", user.id);
}
