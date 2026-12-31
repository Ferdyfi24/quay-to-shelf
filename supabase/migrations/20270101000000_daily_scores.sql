-- Scores of the daily ship.
--
-- The browser can never write a score. It sends the list of actions to the Edge Function "score", which plays the
-- shift again with the game's own code and stores the result it counted itself. The table is closed to the browser;
-- what the public may see comes out of one function, without the player ids.

create table public.daily_scores (
  day        date        not null,
  player     text        not null check (player ~ '^[a-z0-9]{8,32}$'),
  name       text        not null default '' check (char_length(name) <= 16),
  score      integer     not null,
  otif       smallint    not null check (otif between 0 and 100),
  log        jsonb       not null,                      -- the whole shift, so any score can be checked again later
  tries      integer     not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (day, player)
);
create index daily_scores_rank on public.daily_scores (day, score desc, updated_at);

alter table public.daily_scores enable row level security;   -- no policies on purpose: nobody gets in directly
revoke all on public.daily_scores from anon, authenticated;

-- Keeps the best shift of the day. Only the Edge Function may call this.
create function public.save_score(p_day date, p_player text, p_name text, p_score integer, p_otif integer, p_log jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  row public.daily_scores;
begin
  insert into public.daily_scores as s (day, player, name, score, otif, log)
  values (p_day, p_player, p_name, p_score, p_otif, p_log)
  on conflict (day, player) do update set
    name       = excluded.name,
    log        = case when excluded.score > s.score then excluded.log else s.log end,
    otif       = case when excluded.score > s.score then excluded.otif else s.otif end,
    updated_at = case when excluded.score > s.score then now() else s.updated_at end,
    score      = greatest(excluded.score, s.score),
    tries      = s.tries + 1
  returning * into row;
  if row.tries > 60 then raise exception 'too many tries today' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'score', p_score, 'best', row.score, 'otif', p_otif,
    'rank', (select count(*) + 1 from public.daily_scores s where s.day = p_day and (s.score > row.score or (s.score = row.score and s.updated_at < row.updated_at))),
    'of',   (select count(*) from public.daily_scores s where s.day = p_day));
end $$;
revoke execute on function public.save_score(date, text, text, integer, integer, jsonb) from public, anon, authenticated;
grant  execute on function public.save_score(date, text, text, integer, integer, jsonb) to service_role;

-- The public table: twenty best of the day, plus the caller's own row wherever it stands.
create function public.daily_board(d date, me text default null)
returns table (rank bigint, name text, score integer, otif smallint, mine boolean)
language sql stable security definer set search_path = '' as $$
  with r as (
    select row_number() over (order by s.score desc, s.updated_at) as rank, s.name, s.score, s.otif, coalesce(s.player = daily_board.me, false) as mine
    from public.daily_scores s where s.day = d
  )
  select r.rank, r.name, r.score, r.otif, r.mine from r where r.rank <= 20 or r.mine order by r.rank;
$$;
revoke execute on function public.daily_board(date, text) from public;
grant  execute on function public.daily_board(date, text) to anon, authenticated;
