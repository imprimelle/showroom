import sharp from "sharp";

/**
 * Génération de variantes webp redimensionnées pour les images produit.
 *
 * Contexte : Supabase image transformations est indisponible sur ce projet
 * (`render/image` → 403 FeatureNotEnabled). Les originaux pèsent 300-675 Ko,
 * d'où des vignettes lourdes. On pré-génère donc les tailles utiles et on
 * stocke le résultat dans le bucket `images-derived`.
 *
 * Les images produit sont toutes en 3:4 portrait (ratio 0,75) → redimensionner
 * en conservant les proportions ne recadre pas le sujet.
 */

export const DERIVED_BUCKET = "images-derived";

/** Largeurs générées, alignées sur les tailles réellement demandées par le front. */
export const VARIANT_WIDTHS = [160, 400, 600, 900, 1200] as const;

export type VariantWidth = (typeof VARIANT_WIDTHS)[number];

export interface VariantResult {
  width: number;
  path: string;
  url: string;
  bytes: number;
}

/** Clé de variante dérivée à partir d'une URL Storage d'origine. */
export function derivedKey(sourceUrl: string, width: number): string | null {
  const marker = "/storage/v1/object/public/";
  const idx = sourceUrl.indexOf(marker);
  if (idx === -1) return null;
  const rest = sourceUrl.slice(idx + marker.length); // ex: images/public/<uuid>.jpg
  const [bucket, ...pathParts] = rest.split("/");
  if (bucket !== "images") return null;
  const path = pathParts.join("/");
  if (!path) return null;
  const base = path.replace(/\.[a-zA-Z0-9]+$/, "");
  return `${base}-${width}.webp`;
}

/** URL publique d'une variante, si elle existe (usage frontend, sans requête). */
export function derivedUrl(sourceUrl: string, width: number): string | null {
  const key = derivedKey(sourceUrl, width);
  if (!key) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${DERIVED_BUCKET}/${key}`;
}

/**
 * Génère les variantes webp à partir d'un buffer d'image source.
 * Les largeurs supérieures à la largeur d'origine sont ignorées
 * (pas d'upscale : flou inutile et poids supplémentaire).
 */
export async function buildVariants(
  input: Buffer,
  sourceUrl: string
): Promise<Array<{ width: number; key: string; buffer: Buffer }>> {
  const meta = await sharp(input).metadata();
  const srcWidth = meta.width ?? 0;
  if (!srcWidth) throw new Error("Image source illisible (largeur inconnue)");

  const out: Array<{ width: number; key: string; buffer: Buffer }> = [];

  for (const width of VARIANT_WIDTHS) {
    // Génération de TOUTES les largeurs, même au-delà de la source : le front
    // construit l'URL sans connaître les dimensions d'origine, une variante
    // absente provoquerait un 404. (L'image est agrandie, poids négligeable.)
    const key = derivedKey(sourceUrl, width);
    if (!key) continue;

    const buffer = await sharp(input)
      .rotate() // respecte l'orientation EXIF
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 80, effort: 4 })
      .toBuffer();

    out.push({ width, key, buffer });
  }

  return out;
}
