-- ============================================================================
-- XDeals MX - Esquema Multiplataforma para Supabase (PostgreSQL)
-- Pega y ejecuta este archivo completo en el SQL Editor de tu proyecto Supabase.
-- Preparado para Xbox México (MXN) y listo para escalar a Nintendo y PlayStation.
-- ============================================================================

-- Extensión para generación de UUIDs (normalmente ya viene activa en Supabase)
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Tabla maestra de juegos (independiente de la tienda o plataforma)
-- ----------------------------------------------------------------------------
create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  cover_url text,
  publisher text,
  release_date date,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. Tabla de listados por tienda/plataforma/mercado
-- ----------------------------------------------------------------------------
create table if not exists public.store_listings (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  platform text not null check (platform in ('xbox', 'nintendo', 'playstation')),
  store_product_id text not null,
  market text not null default 'MX',
  currency text not null default 'MXN',
  is_play_anywhere boolean not null default false,
  is_game_pass boolean not null default false,
  requires_game_pass_for_deal boolean not null default false,
  availability_status text not null default 'available'
    check (availability_status in ('available', 'free', 'coming_soon', 'bundle_only')),
  handheld_compatibility text not null default 'unknown'
    check (handheld_compatibility in ('verified', 'playable', 'unsupported', 'unknown')),
  base_price numeric(10, 2) not null check (base_price >= 0),
  current_price numeric(10, 2) not null check (current_price >= 0),
  lowest_price numeric(10, 2) not null check (lowest_price >= 0),
  game_pass_price numeric(10, 2) check (game_pass_price is null or game_pass_price >= 0),
  lowest_game_pass_price numeric(10, 2) check (lowest_game_pass_price is null or lowest_game_pass_price >= 0),
  discount_percent integer generated always as (
    case
      when base_price > 0 and current_price < base_price
        then least(100, greatest(0, round(((base_price - current_price) / base_price) * 100)::integer))
      else 0
    end
  ) stored,
  deal_ends_at timestamptz,
  game_pass_deal_ends_at timestamptz,
  store_url text,
  updated_at timestamptz not null default now(),
  constraint store_listings_platform_product_market_unique
    unique (platform, store_product_id, market)
);

-- Migraciones idempotentes para bases ya creadas anteriormente
alter table public.store_listings
  add column if not exists requires_game_pass_for_deal boolean not null default false,
  add column if not exists availability_status text not null default 'available',
  add column if not exists handheld_compatibility text not null default 'unknown',
  add column if not exists game_pass_price numeric(10, 2),
  add column if not exists lowest_game_pass_price numeric(10, 2),
  add column if not exists game_pass_deal_ends_at timestamptz;

-- ----------------------------------------------------------------------------
-- 3. Tabla de historial de precios (solo se inserta cuando el precio cambia)
-- ----------------------------------------------------------------------------
create table if not exists public.price_history (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.store_listings(id) on delete cascade,
  base_price numeric(10, 2) not null check (base_price >= 0),
  sale_price numeric(10, 2) not null check (sale_price >= 0),
  game_pass_price numeric(10, 2) check (game_pass_price is null or game_pass_price >= 0),
  recorded_at timestamptz not null default now()
);

alter table public.price_history
  add column if not exists game_pass_price numeric(10, 2);

-- ----------------------------------------------------------------------------
-- 4. Trigger automático para mantener actualizado updated_at en store_listings
-- ----------------------------------------------------------------------------
create or replace function public.set_store_listings_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_store_listings_updated_at on public.store_listings;
create trigger trg_store_listings_updated_at
  before update on public.store_listings
  for each row
  execute function public.set_store_listings_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Índices para consultas rápidas por plataforma, Play Anywhere y descuento
-- ----------------------------------------------------------------------------
create index if not exists idx_games_title
  on public.games (title);

create index if not exists idx_store_listings_platform_market
  on public.store_listings (platform, market);

create index if not exists idx_store_listings_play_anywhere
  on public.store_listings (is_play_anywhere)
  where is_play_anywhere = true;

create index if not exists idx_store_listings_handheld_compatibility
  on public.store_listings (handheld_compatibility);

create index if not exists idx_store_listings_discount_percent
  on public.store_listings (discount_percent desc, current_price asc);

create index if not exists idx_store_listings_game_id
  on public.store_listings (game_id);

create index if not exists idx_price_history_listing_recorded
  on public.price_history (listing_id, recorded_at desc);

-- ----------------------------------------------------------------------------
-- 6. Row Level Security (RLS)
--    - Lectura pública (SELECT) para el frontend con anon key
--    - Escritura restringida exclusivamente a service_role (GitHub Actions)
-- ----------------------------------------------------------------------------
alter table public.games enable row level security;
alter table public.store_listings enable row level security;
alter table public.price_history enable row level security;

-- Permisos explícitos de PostgreSQL (necesarios junto con RLS en proyectos nuevos)
grant usage on schema public to anon, authenticated, service_role;
grant select on table public.games, public.store_listings, public.price_history to anon, authenticated;
grant all privileges on table public.games, public.store_listings, public.price_history to service_role;

-- Políticas de lectura pública
drop policy if exists "Lectura publica de games" on public.games;
create policy "Lectura publica de games"
  on public.games
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Lectura publica de store_listings" on public.store_listings;
create policy "Lectura publica de store_listings"
  on public.store_listings
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Lectura publica de price_history" on public.price_history;
create policy "Lectura publica de price_history"
  on public.price_history
  for select
  to anon, authenticated
  using (true);

-- Políticas de escritura exclusivas para service_role
drop policy if exists "Escritura service_role en games" on public.games;
create policy "Escritura service_role en games"
  on public.games
  for all
  to service_role
  using (true)
  with check (true);

drop policy if exists "Escritura service_role en store_listings" on public.store_listings;
create policy "Escritura service_role en store_listings"
  on public.store_listings
  for all
  to service_role
  using (true)
  with check (true);

drop policy if exists "Escritura service_role en price_history" on public.price_history;
create policy "Escritura service_role en price_history"
  on public.price_history
  for all
  to service_role
  using (true)
  with check (true);
