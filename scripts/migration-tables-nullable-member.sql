-- ============================================================
-- Tables connectées — D1 : « identité = la table » (possession = autorisation)
-- Une table provisionnée en usine n'a PAS de compte membre au départ :
-- member_id devient NULLABLE (renseigné APRÈS, via Google OAuth post-scan).
-- ============================================================

alter table public.showroom_tables alter column member_id drop not null;
