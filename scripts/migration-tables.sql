-- ============================================================
-- Tables connectées (assistant vocal) — v1
-- showroom_tables : objet connecté appartenant à un membre.
--   V1 : type 'test'  -> table virtuelle simulée dans le navigateur.
--   V2 : type 'physique' -> ESP32 + esp32_id + appairage QR.
-- ============================================================

create table if not exists public.showroom_tables (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.showroom_members(id) on delete cascade,
  name text not null default 'Ma table',
  type text not null default 'test',          -- 'test' | 'physique'
  esp32_id text,                               -- null en V1 (virtuelle)
  status text not null default 'active',       -- 'active' | 'inactive' | 'pending_pairing'
  paired_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_tables_member on public.showroom_tables (member_id);

-- RLS : service-role uniquement (bypass), aucune politique anon — même pattern
-- que l'espace membre (JWT jose + middleware Next.js côté app).
alter table public.showroom_tables enable row level security;
