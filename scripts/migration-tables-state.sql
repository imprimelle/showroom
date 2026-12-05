-- ============================================================
-- Tables connectées — état du cockpit (réglages)
-- Ajoute une colonne `state` (jsonb) pour le cockpit de réglage :
--   { power: bool, brightness: 0-100, scene: string, volume: 0-100 }
-- V1 (table virtuelle) : l'état est stocké en base et lu/écrit par la PWA.
-- V2 (table physique) : ce même état sera relayé vers l'ESP32 (MQTT/WS),
--   la base restant la source de vérité projetée.
-- ============================================================

alter table public.showroom_tables
  add column if not exists state jsonb not null default
    '{"power":true,"brightness":70,"scene":"DEFAULT","volume":70}'::jsonb;
