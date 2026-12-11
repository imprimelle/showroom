// ─────────────────────────────────────────────────────────────────────────────
// Résolution des URLs d'images produit.
//
// Contexte (11 Dec 2026) : l'endpoint de transformation d'images Supabase
// (`/storage/v1/render/image/...`) renvoie
//   403 {"error":"FeatureNotEnabled","message":"feature not enabled for this tenant"}
// sur le projet yqioyfuxviiximembver. Toutes les vignettes cassaient.
//
// Solution retenue : variantes webp pré-générées dans le bucket `images-derived`
// (voir `src/lib/images/variants.ts` + script de batch), servies en URLs directes.
// Repli automatique sur l'original (`object/public`) si la variante n'existe pas.
//
// Si les transformations d'images Supabase reviennent, il suffit de repasser
// PROXY_ENABLED à true : le code de génération du proxy est conservé.
// ─────────────────────────────────────────────────────────────────────────────

const SUPABASE_URL = 'https://yqioyfuxviiximembver.supabase.co';
const RENDER_URL = `${SUPABASE_URL}/storage/v1/render/image/public`;
const OBJECT_PUBLIC = `${SUPABASE_URL}/storage/v1/object/public`;
const DERIVED_BUCKET = 'images-derived';

/** Mettre à true quand Supabase image transformations sera de nouveau disponible. */
const PROXY_ENABLED = false;

/** Largeurs pour lesquelles des variantes webp sont générées (cf. variants.ts). */
const VARIANT_WIDTHS = [160, 400, 600, 900, 1200];

function isSupabaseStorage(url: string): boolean {
  return url.includes('supabase.co/storage/v1/object/public/');
}

/** Rapproche la largeur demandée de la variante disponible la plus proche (>=). */
function snapWidth(width: number): number {
  const sorted = [...VARIANT_WIDTHS].sort((a, b) => a - b);
  return sorted.find((w) => w >= width) ?? sorted[sorted.length - 1];
}

/**
 * Certaines sources sont plus petites que 900/1200 px. Pour que le front puisse
 * toujours construire une URL valide sans requête préalable, le batch génère
 * TOUTES les largeurs de VARIANT_WIDTHS, y compris au-delà de la largeur source
 * (léger upscale plafonné). Le rendu reste net à l'écran car ces images ne sont
 * affichées qu'en vignette ; cela évite tout 404 et tout clignotement.
 */
function derivedUrlFor(url: string, width: number): string | null {
  const path = url.split('/storage/v1/object/public/')[1];
  if (!path) return null;
  const [bucket, ...rest] = path.split('/');
  if (bucket !== 'images') return null;
  const filePath = rest.join('/');
  if (!filePath) return null;
  const base = filePath.replace(/\.[a-zA-Z0-9]+$/, '');
  return `${OBJECT_PUBLIC}/${DERIVED_BUCKET}/${base}-${snapWidth(width)}.webp`;
}

export function imgProxyUrl(url: string | null, width: number, height?: number | null, quality = 80): string {
  if (!url) return '/placeholder.svg';

  if (!isSupabaseStorage(url)) return url;

  if (PROXY_ENABLED) {
    // Chemin proxy (webp redimensionné) — conservé pour réactivation future.
    const path = url.split('/storage/v1/object/public/')[1];
    // ⚠️ `height` + `resize=cover` est requis : l'endpoint render/image conserve la
    // hauteur d'origine quand seul `width` est fourni → image écrasée horizontalement.
    const dims = height ? `&height=${Math.round(height)}&resize=cover` : '';
    return `${RENDER_URL}/${path}?width=${width}${dims}&quality=${quality}&format=webp`;
  }

  // Variante webp pré-générée ; repli sur l'original si absente.
  return derivedUrlFor(url, width) ?? url;
}

export function srcSet(url: string | null, widths: number[]): string {
  if (!url) return '';
  if (!isSupabaseStorage(url)) return '';
  return widths.map(w => `${imgProxyUrl(url, w)} ${w}w`).join(', ');
}

export function sizes(mobile: string, tablet: string, desktop: string): string {
  return `(max-width: 640px) ${mobile}, (max-width: 1024px) ${tablet}, ${desktop}`;
}

export { PROXY_ENABLED, SUPABASE_URL, OBJECT_PUBLIC, DERIVED_BUCKET, VARIANT_WIDTHS };
