-- Квіз на ДН: виконай цей файл один раз у Supabase → SQL Editor → New query → Run.

create extension if not exists pgcrypto;

create table if not exists quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Новий квіз',
  slides jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Гра = запуск квізу. slides тут — знімок із правильними відповідями (приватний).
create table if not exists games (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  quiz_id uuid references quizzes(id) on delete set null,
  slides jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists games_code_idx on games (code, created_at desc);

-- Публічний стан гри без правильних відповідей до моменту показу. Його слухають телефони.
create table if not exists game_state (
  game_id uuid primary key references games(id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
  name text not null,
  token text not null,
  joined_at timestamptz not null default now()
);
create index if not exists players_game_idx on players (game_id);

create table if not exists answers (
  id bigint generated always as identity primary key,
  game_id uuid not null references games(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  slide_index int not null,
  answer jsonb not null,
  score_fraction real not null,
  points int not null,
  answered_at timestamptz not null default now(),
  unique (game_id, player_id, slide_index)
);

-- Доступ: усе пише лише сервер (service role). Анонімам — тільки читання публічного стану.
alter table quizzes enable row level security;
alter table games enable row level security;
alter table game_state enable row level security;
alter table players enable row level security;
alter table answers enable row level security;

drop policy if exists "public read state" on game_state;
create policy "public read state" on game_state for select to anon, authenticated using (true);

-- Доступ до Data API (потрібно, коли в Supabase вимкнено «Automatically expose new tables»).
-- Сервер (service_role) бачить усе, гості (anon) лише читають публічний стан гри.
grant usage on schema public to anon, authenticated, service_role;
grant all on quizzes, games, game_state, players, answers to service_role;
grant usage, select on all sequences in schema public to service_role;
grant select on game_state to anon, authenticated;

-- Realtime для game_state
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'game_state'
  ) then
    alter publication supabase_realtime add table game_state;
  end if;
end $$;

-- Публічний бакет для картинок
insert into storage.buckets (id, name, public)
values ('images', 'images', true)
on conflict (id) do update set public = true;

notify pgrst, 'reload schema';
