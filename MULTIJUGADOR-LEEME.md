# Multijugador «Jugar en la nube» · paquete para Lovable

Objetivo: que puedas conectar el juego con Supabase gastando el mínimo de créditos.
Todo lo de aquí está listo. Lovable solo tiene que aplicarlo e integrarlo.

## Contenido
- `supabase/migrations/001_multijugador.sql`: tablas, seguridad (RLS), reglas de desbloqueo y funciones.
- `src/nexo/online.js`: módulo de cliente (buscar partida, bot a los 20 s, jugadas en tiempo real, resultado).

## Paso 1 · Base de datos (sin créditos de IA)
En el panel de Supabase / Lovable Cloud, abre el **SQL editor**, pega todo el contenido de
`001_multijugador.sql` y ejecútalo una sola vez. Si ya existe alguna tabla, avisa antes de repetir.

## Paso 2 · Un solo prompt a Lovable
Copia este texto tal cual (un único mensaje):

> Conecta el juego al Supabase del proyecto. Añade `src/nexo/online.js` tal cual.
> En la pantalla de juego, añade el botón «Jugar en la nube» para la variante elegida. Muestra «Buscando rival…» mientras espera.
> Si llega rival, sincroniza las jugadas con `sendMove` y `subscribeMoves`, y al terminar llama a `reportResult`.
> Si no hay rival en 20 s, `findGame` ya crea una partida contra bot: no lo anuncies en la interfaz.
> Usa solo Realtime, sin sondeos ni temporizadores adicionales.
> No cambies `src/nexo/rules.js` ni las reglas de las variantes. No añadas dependencias nuevas.
> Antes de terminar, comprueba que el build pasa.

## Decisiones tomadas (cámbialas si no te cuadran)
| Tema | Decisión | Dónde |
|---|---|---|
| ELO inicial | 1400 | `profiles.elo` |
| Cambio de ELO | Estilo Chess.com: K=40 si menos de 30 partidas, K=20 hasta 2400, K=10 por encima | `finish_match` |
| Emparejamiento | El rival en cola con ELO más cercano, misma variante | `join_queue` |
| Colores | Al azar, en la partida con humano y en la del bot | `join_queue`, `start_bot_match` |
| Espera del bot | 20 s, sin aviso al jugador | `BOT_WAIT_MS` en `online.js` |
| Nivel del bot | Banda según ELO (<1200=1, <1500=2, <1800=3, resto=4) con ±1 aleatorio | `start_bot_match` |
| Partidas contra bot | **No cambian el ELO** (decisión mía: evita farmear ELO contra bots) | `finish_match` |
| Desbloqueo | Igual que en el juego: no puedes desafiar a un rival sin haber ganado al anterior | `can_play_variant` |

## Lo que NO está resuelto (fase 2)
1. **Validación de jugadas.** El servidor solo comprueba turno y participación. La legalidad la decide el cliente.
   Una persona podría enviar jugadas ilegales. Para una versión pública hay que validar en el servidor.
2. **Resultado.** `finish_match` acepta el primer resultado que llegue. Falta confirmación del rival y resolución de disputas.
3. **Variantes con azar** (Azar, El suelo es lava): el dado y las erupciones necesitan una semilla compartida y generada en el servidor. Mientras, conviene empezar por Come-come, Correlativo y Suelo mojado.
4. **Reconexión, abandono y tiempo** por partida: no incluidos.
5. **Sellos en el servidor.** `profiles.seals` existe, pero hay que mantenerlo al día cuando ganas a un rival (una función de sello aparte).

## Prueba mínima antes de publicar
- Dos cuentas en navegadores distintos: se emparejan en menos de 20 s y las jugadas aparecen en el otro lado.
- Sin segunda cuenta: a los 20 s entra un bot y la partida funciona.
- Una cuenta intenta mover en el turno del rival: el servidor lo rechaza.
- Tras una partida con humanos, el ELO de ambos cambia en sentido contrario; tras una contra bot, no cambia.
