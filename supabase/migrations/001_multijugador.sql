-- Evolution Chess · multijugador (Supabase / Lovable Cloud)
-- Pegar en el SQL editor de Supabase o aplicar como migración. Idempotente en lo posible.

-- ============ TABLAS ============

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nick text,
  elo integer not null default 1400,
  games integer not null default 0,
  seals text[] not null default '{}',          -- rivales ganados en la historia (nyx, kairo, vega, iris, naia, ignis)
  created_at timestamptz not null default now()
);

create table if not exists public.queue (
  user_id uuid primary key references auth.users(id) on delete cascade,
  variant text not null,
  elo integer not null,
  joined_at timestamptz not null default now()
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  variant text not null,
  white_id uuid references auth.users(id) on delete set null,   -- null = bot
  black_id uuid references auth.users(id) on delete set null,   -- null = bot
  is_bot boolean not null default false,
  bot_level integer,
  status text not null default 'active' check (status in ('active', 'finished')),
  winner text check (winner in ('w', 'b', 'draw')),
  white_elo_before integer,
  black_elo_before integer,
  white_elo_delta integer not null default 0,
  black_elo_delta integer not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create table if not exists public.moves (
  match_id uuid not null references public.matches(id) on delete cascade,
  ply integer not null,                          -- 1 = primera jugada blancas
  by_user uuid references auth.users(id),
  uci text not null,
  created_at timestamptz not null default now(),
  primary key (match_id, ply)
);

create index if not exists matches_participant_idx on public.matches (white_id, black_id) where status = 'active';
create index if not exists queue_variant_elo_idx on public.queue (variant, elo);

-- ============ SEGURIDAD (RLS) ============

alter table public.profiles enable row level security;
alter table public.queue enable row level security;
alter table public.matches enable row level security;
alter table public.moves enable row level security;

drop policy if exists "perfil propio lectura" on public.profiles;
create policy "perfil propio lectura" on public.profiles
  for select using (auth.uid() = user_id);

drop policy if exists "cola propia" on public.queue;
create policy "cola propia" on public.queue
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "partidas propias" on public.matches;
create policy "partidas propias" on public.matches
  for select using (auth.uid() = white_id or auth.uid() = black_id);

drop policy if exists "jugadas de mis partidas" on public.moves;
create policy "jugadas de mis partidas" on public.moves
  for select using (exists (
    select 1 from public.matches m
    where m.id = moves.match_id and (auth.uid() = m.white_id or auth.uid() = m.black_id)
  ));

-- Las escrituras importantes solo se hacen por funciones (security definer).
revoke insert, update, delete on public.matches from anon, authenticated;
revoke insert, update, delete on public.moves from anon, authenticated;
revoke insert, update, delete on public.profiles from anon, authenticated;

-- Realtime para jugadas y partidas (el cliente se suscribe a INSERT en moves).
alter publication supabase_realtime add table public.moves;
alter publication supabase_realtime add table public.matches;

-- ============ REGLAS DE DESBLOQUEO (espejo de campaign.js) ============

create or replace function public.can_play_variant(p_seals text[], p_variant text)
returns boolean language sql immutable as $$
  select case p_variant
    when 'comecome' then true
    when 'correlativo' then 'nyx' = any(p_seals)
    when 'azar' then 'kairo' = any(p_seals)
    when 'renacer' then 'vega' = any(p_seals)
    when 'mojado' then 'iris' = any(p_seals)
    when 'volcan' then 'naia' = any(p_seals)
    else false
  end;
$$;

-- ============ FUNCIONES ============

-- Entra en la cola. Si hay un rival en cola de la misma variante, crea la partida
-- con colores al azar. Si no, espera (el cliente llama a start_bot_match a los 20 s).
create or replace function public.join_queue(p_variant text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  my_elo integer;
  my_seals text[];
  opp public.queue%rowtype;
  m uuid;
  flip boolean;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  insert into public.profiles (user_id) values (me) on conflict (user_id) do nothing;
  select elo, seals into my_elo, my_seals from public.profiles where user_id = me;

  if not public.can_play_variant(my_seals, p_variant) then
    raise exception 'variant_locked';
  end if;

  select id into m from public.matches
    where status = 'active' and (white_id = me or black_id = me) limit 1;
  if m is not null then
    return jsonb_build_object('status', 'matched', 'match_id', m);
  end if;

  select * into opp from public.queue q
    where q.variant = p_variant and q.user_id <> me
    order by abs(q.elo - my_elo), q.joined_at
    limit 1
    for update skip locked;

  if not found then
    insert into public.queue (user_id, variant, elo) values (me, p_variant, my_elo)
      on conflict (user_id) do update set variant = excluded.variant, elo = excluded.elo, joined_at = now();
    return jsonb_build_object('status', 'waiting');
  end if;

  delete from public.queue where user_id in (me, opp.user_id);
  flip := random() < 0.5;
  insert into public.matches (variant, white_id, black_id, white_elo_before, black_elo_before)
  values (
    p_variant,
    case when flip then me else opp.user_id end,
    case when flip then opp.user_id else me end,
    case when flip then my_elo else opp.elo end,
    case when flip then opp.elo else my_elo end
  )
  returning id into m;

  return jsonb_build_object('status', 'matched', 'match_id', m);
end $$;

-- Tras 20 s sin rival, el cliente llama a esta función. Crea partida contra bot
-- con nivel cercano al ELO del jugador. No se avisa al jugador de que es un bot.
create or replace function public.start_bot_match(p_variant text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  my_elo integer;
  my_seals text[];
  lvl integer;
  m uuid;
  flip boolean;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select elo, seals into my_elo, my_seals from public.profiles where user_id = me;
  if not public.can_play_variant(my_seals, p_variant) then raise exception 'variant_locked'; end if;

  -- Si ya le ha entrado un rival real, no crear bot.
  select id into m from public.matches
    where status = 'active' and (white_id = me or black_id = me) limit 1;
  if m is not null then return m; end if;

  -- Solo si sigue en cola.
  delete from public.queue where user_id = me;
  if not found then return null; end if;

  -- Nivel del bot: banda según ELO, con ±1 aleatorio para no ser siempre el mismo.
  lvl := case when my_elo < 1200 then 1 when my_elo < 1500 then 2 when my_elo < 1800 then 3 else 4 end;
  lvl := greatest(1, least(4, lvl + (floor(random() * 3)::int - 1)));

  -- Color del jugador al azar; el bot ocupa el otro.
  flip := random() < 0.5;
  insert into public.matches (variant, white_id, black_id, is_bot, bot_level, white_elo_before, black_elo_before)
  values (
    p_variant,
    case when flip then me else null end,
    case when flip then null else me end,
    true, lvl, my_elo, null
  )
  returning id into m;
  return m;
end $$;

-- Envía una jugada. Valida turno y que la partida está activa.
create or replace function public.submit_move(p_match uuid, p_uci text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  mt public.matches%rowtype;
  n integer;
  my_color text;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into mt from public.matches where id = p_match;
  if not found or mt.status <> 'active' then raise exception 'match_not_active'; end if;
  if me = mt.white_id then my_color := 'w';
  elsif me = mt.black_id then my_color := 'b';
  else raise exception 'not_participant'; end if;

  select count(*) + 1 into n from public.moves where match_id = p_match;
  -- ply impar = juegan blancas
  if (n % 2 = 1 and my_color <> 'w') or (n % 2 = 0 and my_color <> 'b') then
    raise exception 'not_your_turn';
  end if;

  insert into public.moves (match_id, ply, by_user, uci) values (p_match, n, me, p_uci);
  return n;
end $$;

-- Cierra la partida y actualiza ELO (solo partidas contra humanos).
-- K: 40 si menos de 30 partidas, 20 si menos de 2400, 10 por encima (estilo Chess.com).
create or replace function public.finish_match(p_match uuid, p_winner text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  mt public.matches%rowtype;
  w_elo integer; b_elo integer; w_games integer; b_games integer;
  w_score numeric; exp_w numeric; k_w integer; k_b integer; d_w integer; d_b integer;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_winner not in ('w', 'b', 'draw') then raise exception 'bad_winner'; end if;
  select * into mt from public.matches where id = p_match for update;
  if not found then raise exception 'match_not_found'; end if;
  if mt.status = 'finished' then
    return jsonb_build_object('status', 'already_finished');
  end if;
  if me is distinct from mt.white_id and me is distinct from mt.black_id then
    raise exception 'not_participant';
  end if;

  update public.matches set status = 'finished', winner = p_winner, finished_at = now() where id = p_match;

  if mt.is_bot then
    return jsonb_build_object('status', 'finished', 'rated', false);
  end if;

  select elo, games into w_elo, w_games from public.profiles where user_id = mt.white_id;
  select elo, games into b_elo, b_games from public.profiles where user_id = mt.black_id;
  w_score := case p_winner when 'w' then 1 when 'draw' then 0.5 else 0 end;
  exp_w := 1 / (1 + power(10, (b_elo - w_elo) / 400.0));
  k_w := case when w_games < 30 then 40 when w_elo < 2400 then 20 else 10 end;
  k_b := case when b_games < 30 then 40 when b_elo < 2400 then 20 else 10 end;
  -- Cada jugador usa su propio K (como en Chess.com/Lichess). Puntuación de negras = 1 - puntuación de blancas.
  d_w := round(k_w * (w_score - exp_w));
  d_b := round(k_b * ((1 - w_score) - (1 - exp_w)));

  update public.profiles set elo = elo + d_w, games = games + 1 where user_id = mt.white_id;
  update public.profiles set elo = elo + d_b, games = games + 1 where user_id = mt.black_id;
  update public.matches set white_elo_delta = d_w, black_elo_delta = d_b where id = p_match;

  return jsonb_build_object('status', 'finished', 'rated', true, 'delta_white', d_w, 'delta_black', d_b);
end $$;

-- Permisos: solo usuarios autenticados llaman a las funciones.
revoke all on function public.join_queue(text) from public, anon;
revoke all on function public.start_bot_match(text) from public, anon;
revoke all on function public.submit_move(uuid, text) from public, anon;
revoke all on function public.finish_match(uuid, text) from public, anon;
grant execute on function public.join_queue(text) to authenticated;
grant execute on function public.start_bot_match(text) to authenticated;
grant execute on function public.submit_move(uuid, text) to authenticated;
grant execute on function public.finish_match(uuid, text) to authenticated;
