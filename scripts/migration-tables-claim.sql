-- ============================================================
-- Tables connectées — claim par QR (v2)
-- Le QR encode l'URL de claim : /t/claim?table={id}&c={jeton}
-- Le jeton (128 bits) n'est JAMAIS stocké en clair : seul son hash
-- sha256 l'est. Il est consommé (mis à null + claimed_at) au premier
-- scan réussi. member_id est renseigné APRÈS, lors de la connexion
-- Google (cf. plan v2, D2).
-- ============================================================

alter table public.showroom_tables
  add column if not exists claim_token_hash text,
  add column if not exists claim_token_expires_at timestamptz,
  add column if not exists claimed_at timestamptz,
  add column if not exists owner_label text;

-- Index sur le hash de claim (lookup du claim au scan).
create index if not exists idx_tables_claim on public.showroom_tables (claim_token_hash);
