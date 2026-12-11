// ─────────────────────────────────────────────────────────────────────────────
// Résolution des URLs d'images produit.
//
// ⚠️ 11 Dec 2026 — RÉGRESSION MAJEURE : l'endpoint de transformation d'images
// Supabase (`/storage/v1/render/image/...`) renvoie désormais
//   403 {"error":"FeatureNotEnabled","message":"feature not enabled for this tenant"}
// sur le projet yqioyfuxviiximembver. La transformation d'image n'est plus
// incluse dans l'offre du projet → TOUTES les vignettes produit cassaient
// (home, /collection, fiches produit, panier, wishlist, admin).
//
// Les fichiers originaux restent parfaitement servis (HTTP 200) via
// `/storage/v1/object/public/...`. On sert donc les originaux directement.
//
// Si l'offre Supabase est réactivée (image transformations), repasser
// PROXY_ENABLED à true : le code de génération du proxy est conservé ci-dessous.
// ─────────────────────────────────────────────────────────────────────────────

const SUPABASE_URL = 'https://yqioyfuxviiximembver.supabase.co';
const RENDER_URL = `${SUPABASE_URL}/storage/v1/render/image/public`;
const OBJECT_PUBLIC = `${SUPABASE_URL}/storage/v1/object/public`;

/** Mettre à true quand Supabase image transformations sera de nouveau disponible. */
const PROXY_ENABLED = false;

function isSupabaseStorage(url: string): boolean {
  return url.includes('supabase.co/storage/v1/object/public/');
}

export function imgProxyUrl(url: string | null, width: number, height?: number | null, quality = 80): string {
  if (!url) return '/placeholder.svg';

  if (!isSupabaseStorage(url)) return url;

  if (!PROXY_ENABLED) return url;

  // Chemin proxy (webp redimensionné) — conservé pour réactivation future.
  const path = url.split('/storage/v1/object/public/')[1];
  // ⚠️ `height` + `resize=cover` est requis : l'endpoint render/image conserve la
  // hauteur d'origine quand seul `width` est fourni → image écrasée horizontalement.
  const dims = height ? `&height=${Math.round(height)}&resize=cover` : '';
  return `${RENDER_URL}/${path}?width=${width}${dims}&quality=${quality}&format=webp`;
}

export function srcSet(url: string | null, widths: number[]): string {
  if (!url) return '';
  // Sans proxy de redimensionnement, un srcSet multi-largeurs est inutile
  // (toutes les entrées pointeraient sur le même fichier original).
  if (!PROXY_ENABLED) return '';
  return widths.map(w => `${imgProxyUrl(url, w)} ${w}w`).join(', ');
}

export function sizes(mobile: string, tablet: string, desktop: string): string {
  return `(max-width: 640px) ${mobile}, (max-width: 1024px) ${tablet}, ${desktop}`;
}

export { PROXY_ENABLED, SUPABASE_URL, OBJECT_PUBLIC };
